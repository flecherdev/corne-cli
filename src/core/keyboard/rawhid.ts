// Request/response channel over the Raw HID interface of an already-flashed keyboard
// (not in bootloader mode). Both the live layer switch and the VIA client use it.

import type { Device, HID } from 'node-hid';
import { isCorneKeyboard } from '../bootloader/constants';

const RAW_USAGE_PAGE = 0xff60;
const RAW_USAGE = 0x61;
const RAW_EPSIZE = 32;

let hidModule: typeof import('node-hid') | null = null;
function getHid(): typeof import('node-hid') {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  if (!hidModule) hidModule = require('node-hid') as typeof import('node-hid');
  return hidModule;
}

export interface RawHidDevice {
  path: string;
  product?: string;
  manufacturer?: string;
}

/**
 * Find the Corne's Raw HID interface among all connected HID devices. A single
 * physical keyboard exposes multiple HID interfaces (the regular keyboard one plus
 * this one when RAW_ENABLE=yes); usagePage/usage is what tells them apart.
 */
export function findRawHidDevice(): RawHidDevice | null {
  const match = getHid()
    .devices()
    .find(
      (device: Device) =>
        device.usagePage === RAW_USAGE_PAGE &&
        device.usage === RAW_USAGE &&
        isCorneKeyboard(device.vendorId, device.productId)
    );
  if (!match?.path) return null;
  return {
    path: match.path,
    ...(match.product ? { product: match.product } : {}),
    ...(match.manufacturer ? { manufacturer: match.manufacturer } : {}),
  };
}

export class RawHidChannel {
  private readonly hid: HID;

  constructor(path: string, private readonly timeoutMs = 1000) {
    this.hid = new (getHid().HID)(path);
  }

  /** Send one command and return the 32-byte reply, or null if the keyboard never answers. */
  request(command: readonly number[]): number[] | null {
    // write() needs the Report Id first (0x00: this device has no numbered reports),
    // followed by the full RAW_EPSIZE-byte report.
    const report = new Array(1 + RAW_EPSIZE).fill(0);
    command.forEach((byte, i) => {
      report[i + 1] = byte;
    });
    this.hid.write(report);

    const response = this.hid.readTimeout(this.timeoutMs);
    if (!response || response.length === 0) return null;
    // Some platforms/drivers include the leading report-id byte on reads, some don't.
    return Array.from(response.length > RAW_EPSIZE ? response.slice(1) : response);
  }

  close(): void {
    this.hid.close();
  }
}
