// VIA protocol client: reads and rewrites the keymap stored in a connected keyboard,
// without reflashing. Needs firmware built with VIA_ENABLE (`keymap install --via`).
// Protocol reference: quantum/via.c in qmk_firmware.
//
// Only layer keys live in VIA's dynamic keymap. Macros, combos, OLED content and
// tapping settings are compiled into the firmware and still need a flash.

import type { Keymap } from '../../types';
import { decodeKeycode, encodeKeycode } from '../keymap/keycodes';
import { getFlatKey } from '../keymap/layout';
import { findRawHidDevice, RawHidChannel, RawHidDevice } from './rawhid';

const GET_PROTOCOL_VERSION = 0x01;
const GET_KEYCODE = 0x04;
const SET_KEYCODE = 0x05;
const GET_LAYER_COUNT = 0x11;

/** Older firmware numbers quantum keycodes (MO, LT, mod-tap...) differently. */
export const MIN_VIA_PROTOCOL = 12;

const KEYS_PER_LAYER = 42;
const ROW_LENGTHS = [12, 12, 12, 6];

export type KeyboardErrorCode =
  | 'KEYBOARD_NOT_FOUND'
  | 'KEYBOARD_BUSY'
  | 'KEYBOARD_TIMEOUT'
  | 'VIA_UNAVAILABLE'
  | 'VIA_OUTDATED'
  | 'KEYMAP_NOT_WRITABLE'
  | 'WRITE_FAILED';

export class KeyboardError extends Error {
  constructor(readonly code: KeyboardErrorCode, message: string) {
    super(message);
    this.name = 'KeyboardError';
  }
}

export interface KeyboardStatus {
  connected: boolean;
  product?: string;
  manufacturer?: string;
  /** True when the keymap can be read and written live. */
  via: boolean;
  viaProtocol?: number;
  layerCount?: number;
  /** Why live editing is unavailable, when it is. */
  reason?: string;
}

export interface PushResult {
  written: number;
  unchanged: number;
}

/**
 * Electrical matrix position of a flat key index, identical in every Corne revision
 * QMK supports: rows 0-3 are the left half, 4-7 the right half with mirrored columns.
 */
export function matrixPosition(index: number): { row: number; col: number } {
  if (!Number.isInteger(index) || index < 0 || index >= KEYS_PER_LAYER) {
    throw new RangeError(`Key index out of range: ${index} (expected 0-41)`);
  }
  if (index >= 36) {
    const thumb = index - 36;
    return thumb < 3 ? { row: 3, col: 3 + thumb } : { row: 7, col: 8 - thumb };
  }
  const row = Math.floor(index / 12);
  const col = index % 12;
  return col < 6 ? { row, col } : { row: row + 4, col: 11 - col };
}

export class ViaClient {
  private constructor(private readonly channel: RawHidChannel, readonly protocol: number, readonly layerCount: number) {}

  static connect(device: RawHidDevice): ViaClient {
    let channel: RawHidChannel;
    try {
      channel = new RawHidChannel(device.path);
    } catch (error) {
      throw new KeyboardError(
        'KEYBOARD_BUSY',
        `No se pudo abrir el teclado (${(error as Error).message}). Cerrá VIA u otra app que lo esté usando.`
      );
    }

    try {
      // Asked before the protocol version on purpose: firmware with only our live-switch
      // handler reads command 0x01 as "jump to layer N", but just echoes this one.
      const layerCount = ViaClient.send(channel, [GET_LAYER_COUNT])[1];
      if (layerCount === 0) {
        throw new KeyboardError('VIA_UNAVAILABLE', 'El firmware del teclado no tiene VIA. Instalalo una vez con VIA activado.');
      }
      const reply = ViaClient.send(channel, [GET_PROTOCOL_VERSION]);
      return new ViaClient(channel, (reply[1] << 8) | reply[2], layerCount);
    } catch (error) {
      channel.close();
      throw error;
    }
  }

  private static send(channel: RawHidChannel, command: number[]): number[] {
    const reply = channel.request(command);
    if (!reply) throw new KeyboardError('KEYBOARD_TIMEOUT', 'El teclado no respondió.');
    if (reply[0] !== command[0]) {
      throw new KeyboardError('VIA_UNAVAILABLE', 'El firmware del teclado no reconoce los comandos de VIA.');
    }
    return reply;
  }

  assertSupported(): void {
    if (this.protocol < MIN_VIA_PROTOCOL) {
      throw new KeyboardError(
        'VIA_OUTDATED',
        `El firmware usa VIA ${this.protocol} y hace falta la ${MIN_VIA_PROTOCOL} o superior. Actualizá QMK y volvé a flashear.`
      );
    }
  }

  readKey(layer: number, index: number): number {
    const { row, col } = matrixPosition(index);
    const reply = ViaClient.send(this.channel, [GET_KEYCODE, layer, row, col]);
    return (reply[4] << 8) | reply[5];
  }

  writeKey(layer: number, index: number, value: number): void {
    const { row, col } = matrixPosition(index);
    ViaClient.send(this.channel, [SET_KEYCODE, layer, row, col, value >> 8, value & 0xff]);
    if (this.readKey(layer, index) !== value) {
      throw new KeyboardError('WRITE_FAILED', `El teclado no guardó la tecla ${index} de la capa ${layer}.`);
    }
  }

  close(): void {
    this.channel.close();
  }
}

function withClient<T>(action: (client: ViaClient) => T): T {
  const device = findRawHidDevice();
  if (!device) {
    throw new KeyboardError(
      'KEYBOARD_NOT_FOUND',
      'No se encontró un Corne con VIA. Revisá el cable y que no esté en modo bootloader; ' +
        'si está conectado, el firmware actual no tiene VIA.'
    );
  }
  const client = ViaClient.connect(device);
  try {
    client.assertSupported();
    return action(client);
  } finally {
    client.close();
  }
}

export function getKeyboardStatus(): KeyboardStatus {
  const device = findRawHidDevice();
  if (!device) return { connected: false, via: false };

  const identity = {
    ...(device.product ? { product: device.product } : {}),
    ...(device.manufacturer ? { manufacturer: device.manufacturer } : {}),
  };
  let client: ViaClient | null = null;
  try {
    client = ViaClient.connect(device);
    const details = { viaProtocol: client.protocol, layerCount: client.layerCount };
    client.assertSupported();
    return { connected: true, ...identity, via: true, ...details };
  } catch (error) {
    return {
      connected: true,
      ...identity,
      via: false,
      ...(client ? { viaProtocol: client.protocol, layerCount: client.layerCount } : {}),
      reason: (error as Error).message,
    };
  } finally {
    client?.close();
  }
}

/** Layers stored in the keyboard, in the same shape as `Layer.keys`. */
export function readKeyboardLayers(macroIds: readonly string[] = []): string[][][] {
  return withClient((client) =>
    Array.from({ length: client.layerCount }, (_, layer) => {
      let index = 0;
      return ROW_LENGTHS.map((length) =>
        Array.from({ length }, () => decodeKeycode(client.readKey(layer, index++), macroIds))
      );
    })
  );
}

/**
 * Write a keymap's layers to the keyboard, touching only the keys that differ. The
 * change is immediate and survives unplugging. Everything is encoded before the first
 * write, so an invalid keymap never leaves the keyboard half updated.
 */
export function pushKeymapToKeyboard(keymap: Keymap): PushResult {
  const macroIds = (keymap.macros ?? []).map((macro) => macro.id);

  const targets = keymap.layers.flatMap((layer, layerIndex) =>
    Array.from({ length: KEYS_PER_LAYER }, (_, index) => {
      const code = getFlatKey(layer, index) ?? 'KC_NO';
      const value = encodeKeycode(code, macroIds);
      if (value === null) {
        throw new KeyboardError('KEYMAP_NOT_WRITABLE', `"${code}" (capa "${layer.name}") no se puede mandar al teclado.`);
      }
      return { layerIndex, index, value };
    })
  );

  return withClient((client) => {
    if (keymap.layers.length > client.layerCount) {
      throw new KeyboardError(
        'KEYMAP_NOT_WRITABLE',
        `El perfil tiene ${keymap.layers.length} capas y el firmware admite ${client.layerCount}. Hay que flashearlo.`
      );
    }
    let written = 0;
    for (const { layerIndex, index, value } of targets) {
      if (client.readKey(layerIndex, index) === value) continue;
      client.writeKey(layerIndex, index, value);
      written++;
    }
    return { written, unchanged: targets.length - written };
  });
}
