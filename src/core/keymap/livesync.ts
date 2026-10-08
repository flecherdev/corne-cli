// Talks to an already-flashed keyboard (not in bootloader mode) over its Raw HID
// interface, so `keymap switch-mode` can jump between composed modes without
// reflashing. See docs/tecnica/ARQUITECTURA_KEYMAP.md for the wire protocol and
// docs/funcional/MODOS_COMPUESTOS.md for the CLI usage.
//
// This is the first part of the CLI that *writes* to an already-connected keyboard,
// so the actual USB round-trip can only be verified on real hardware - the tests
// here cover buffer framing and response parsing against a mocked node-hid.

import { isCorneKeyboard } from '../bootloader/constants';

const RAW_USAGE_PAGE = 0xff60;
const RAW_USAGE = 0x61;
const RAW_EPSIZE = 32;
const CMD_SWITCH_LAYER = 0x01;

export interface RawHidDevice {
  path: string;
}

export interface SwitchLayerResult {
  ok: boolean;
  message: string;
}

/**
 * Find the Corne's Raw HID interface among all connected HID devices. A single
 * physical keyboard exposes multiple HID interfaces (the regular keyboard one plus
 * this Raw HID one when RAW_ENABLE=yes); usagePage/usage is what tells them apart.
 */
export function findRawHidDevice(): RawHidDevice | null {
  const { devices } = require('node-hid');
  const list = devices();

  const match = list.find(
    (d: { vendorId: number; productId: number; usagePage?: number; usage?: number; path?: string }) =>
      d.path &&
      d.usagePage === RAW_USAGE_PAGE &&
      d.usage === RAW_USAGE &&
      isCorneKeyboard(d.vendorId, d.productId)
  );

  return match ? { path: match.path } : null;
}

/**
 * Send a "switch to layer N" command over Raw HID and wait for the firmware's ack.
 * Requires the installed firmware to have been generated with `liveSwitch` enabled
 * (default when composing modes) - see KeymapGenerator.generateRawHid().
 */
export function switchLayer(layer: number, timeoutMs = 1000): SwitchLayerResult {
  const device = findRawHidDevice();
  if (!device) {
    return {
      ok: false,
      message:
        'No se encontró la interfaz Raw HID del teclado. Verificá que esté conectado (no en modo bootloader) ' +
        'y que el firmware instalado tenga RAW_ENABLE (por defecto lo tiene si se instaló con `keymap compose`).',
    };
  }

  const { HID } = require('node-hid');
  let hid;
  try {
    hid = new HID(device.path);
  } catch (error) {
    return { ok: false, message: `No se pudo abrir el dispositivo Raw HID: ${(error as Error).message}` };
  }

  try {
    // device.write() needs the Report Id as the first byte (0x00 - this device
    // doesn't use numbered reports), followed by the full RAW_EPSIZE-byte report.
    const report = new Array(1 + RAW_EPSIZE).fill(0);
    report[1] = CMD_SWITCH_LAYER;
    report[2] = layer;
    hid.write(report);

    const response = hid.readTimeout(timeoutMs);
    if (!response || response.length === 0) {
      return { ok: false, message: 'El teclado no respondió (timeout). Puede que el firmware no tenga RAW_ENABLE.' };
    }

    // Some platforms/drivers include the leading report-id byte on reads, some don't.
    const data = response.length >= 1 + RAW_EPSIZE ? response.slice(1) : response;
    if (data[0] === CMD_SWITCH_LAYER && data[1] === layer) {
      return { ok: true, message: `Capa ${layer} activada` };
    }

    return { ok: false, message: `Respuesta inesperada del teclado: [${data.slice(0, 4).join(', ')}]` };
  } catch (error) {
    return { ok: false, message: (error as Error).message };
  } finally {
    hid.close();
  }
}
