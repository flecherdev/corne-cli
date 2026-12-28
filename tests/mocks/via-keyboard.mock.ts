// Stands in for a Corne speaking the VIA protocol, at the node-hid level.

const REPORT_SIZE = 32;

export class FakeKeyboard {
  /** "layer,row,col" -> keycode value. Anything missing reads as KC_NO. */
  readonly keys = new Map<string, number>();
  protocol = 12;
  layerCount = 4;
  /** 'live-switch' is firmware with only our raw_hid_receive handler, and no VIA. */
  firmware: 'via' | 'live-switch' | 'silent' = 'via';
  readOnly = false;
  currentLayer: number | null = null;
  writes = 0;
  openHandles = 0;

  private reply: number[] = [];

  receive(report: number[]): void {
    const data = report.slice(1, 1 + REPORT_SIZE);
    if (this.firmware === 'silent') {
      this.reply = [];
    } else if (this.firmware === 'live-switch') {
      if (data[0] === 0x01) this.currentLayer = data[1];
      this.reply = [data[0], data[1], ...new Array(REPORT_SIZE - 2).fill(0)];
    } else {
      this.reply = this.handleVia(data);
    }
  }

  takeReply(): number[] {
    return this.reply;
  }

  private handleVia(data: number[]): number[] {
    const [command, layer, row, col] = data;
    const cell = `${layer},${row},${col}`;
    switch (command) {
      case 0x01:
        data[1] = this.protocol >> 8;
        data[2] = this.protocol & 0xff;
        break;
      case 0x04: {
        const value = this.keys.get(cell) ?? 0;
        data[4] = value >> 8;
        data[5] = value & 0xff;
        break;
      }
      case 0x05:
        this.writes++;
        if (!this.readOnly) this.keys.set(cell, (data[4] << 8) | data[5]);
        break;
      case 0x11:
        data[1] = this.layerCount;
        break;
      case 0xc0:
        this.currentLayer = data[1];
        break;
      default:
        data[0] = 0xff;
    }
    return data;
  }
}

let connected: FakeKeyboard | null = null;

export function plugIn(keyboard: FakeKeyboard | null): void {
  connected = keyboard;
}

/** Use as `jest.mock('node-hid', () => require('.../via-keyboard.mock').nodeHidMock())`. */
export function nodeHidMock(): unknown {
  return {
    devices: () =>
      connected
        ? [{ vendorId: 0x4653, productId: 0x0001, product: 'Corne', path: 'fake', usagePage: 0xff60, usage: 0x61 }]
        : [],
    HID: class {
      private readonly keyboard = connected as FakeKeyboard;
      constructor() {
        this.keyboard.openHandles++;
      }
      write(report: number[]): number {
        this.keyboard.receive(report);
        return report.length;
      }
      readTimeout(): number[] {
        return this.keyboard.takeReply();
      }
      close(): void {
        this.keyboard.openHandles--;
      }
    },
  };
}
