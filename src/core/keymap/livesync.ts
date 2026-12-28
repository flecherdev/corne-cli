// Lets `keymap switch-mode` jump between composed modes on an already-flashed keyboard
// without reflashing. See docs/tecnica/ARQUITECTURA_KEYMAP.md for the wire protocol and
// docs/funcional/MODOS_COMPUESTOS.md for the CLI usage.

import { findRawHidDevice, RawHidChannel } from '../keyboard/rawhid';

const CMD_SWITCH_LAYER = 0x01;
/** Used when the firmware also has VIA, which owns 0x01 (it answers its protocol version). */
const CMD_SWITCH_LAYER_VIA = 0xc0;

export interface SwitchLayerResult {
  ok: boolean;
  message: string;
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

  let channel: RawHidChannel;
  try {
    channel = new RawHidChannel(device.path, timeoutMs);
  } catch (error) {
    return { ok: false, message: `No se pudo abrir el dispositivo Raw HID: ${(error as Error).message}` };
  }

  try {
    let command = CMD_SWITCH_LAYER;
    let data = channel.request([command, layer]);

    // Our handler zeroes everything after the layer; VIA puts its version there.
    const answeredByVia = data !== null && data[0] === CMD_SWITCH_LAYER && data[2] !== 0;
    if (answeredByVia) {
      command = CMD_SWITCH_LAYER_VIA;
      data = channel.request([command, layer]);
    }

    if (!data) {
      return { ok: false, message: 'El teclado no respondió (timeout). Puede que el firmware no tenga RAW_ENABLE.' };
    }
    if (data[0] === command && data[1] === layer) {
      return { ok: true, message: `Capa ${layer} activada` };
    }
    return { ok: false, message: `Respuesta inesperada del teclado: [${data.slice(0, 4).join(', ')}]` };
  } catch (error) {
    return { ok: false, message: (error as Error).message };
  } finally {
    channel.close();
  }
}
