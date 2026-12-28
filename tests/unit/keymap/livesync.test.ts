import { setMockDevices, clearMockDevices, MOCK_DEVICES } from '../../mocks/usb-device.mock';

// Variables referenced inside jest.mock() factories must be prefixed with "mock"
// so Jest's hoisting allows the reference (see detector.test.ts for the same node-hid mock pattern).
const mockWrite = jest.fn();
const mockReadTimeout = jest.fn();
const mockClose = jest.fn();
const mockHidConstructor = jest.fn().mockImplementation(() => ({
  write: mockWrite,
  readTimeout: mockReadTimeout,
  close: mockClose,
}));

jest.mock('node-hid', () => ({
  devices: jest.fn(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { getMockDevices } = require('../../mocks/usb-device.mock');
    return getMockDevices();
  }),
  HID: mockHidConstructor,
}));

import { switchLayer } from '../../../src/core/keymap/livesync';
import { findRawHidDevice } from '../../../src/core/keyboard/rawhid';

const CORNE_RAW_HID = {
  ...MOCK_DEVICES.CORNE_NORMAL,
  usagePage: 0xff60,
  usage: 0x61,
};

const CORNE_KEYBOARD_HID = {
  ...MOCK_DEVICES.CORNE_NORMAL,
  usagePage: 0x01,
  usage: 0x06,
  path: 'USB\\VID_FEED&PID_0000&COL01',
};

describe('livesync', () => {
  beforeEach(() => {
    clearMockDevices();
    mockWrite.mockReset();
    mockReadTimeout.mockReset();
    mockClose.mockReset();
    mockHidConstructor.mockClear();
  });

  describe('findRawHidDevice', () => {
    it('returns null when nothing is connected', () => {
      expect(findRawHidDevice()).toBeNull();
    });

    it('ignores the regular keyboard HID interface (wrong usagePage/usage)', () => {
      setMockDevices([CORNE_KEYBOARD_HID]);
      expect(findRawHidDevice()).toBeNull();
    });

    it('ignores a non-Corne device even if it exposes the raw HID usage page', () => {
      setMockDevices([{ ...MOCK_DEVICES.GENERIC_HID, usagePage: 0xff60, usage: 0x61 }]);
      expect(findRawHidDevice()).toBeNull();
    });

    it('finds the Corne raw HID interface among several HID interfaces', () => {
      setMockDevices([CORNE_KEYBOARD_HID, CORNE_RAW_HID]);
      expect(findRawHidDevice()).toMatchObject({ path: CORNE_RAW_HID.path });
    });
  });

  describe('switchLayer', () => {
    it('fails with a clear message when no raw HID device is found', () => {
      const result = switchLayer(3);
      expect(result.ok).toBe(false);
      expect(result.message).toMatch(/Raw HID/i);
      expect(mockHidConstructor).not.toHaveBeenCalled();
    });

    it('writes a 33-byte report (report-id 0x00 + 32-byte payload) with the switch-layer command', () => {
      setMockDevices([CORNE_RAW_HID]);
      mockReadTimeout.mockReturnValue([0x01, 3, ...new Array(30).fill(0)]);

      switchLayer(3);

      expect(mockHidConstructor).toHaveBeenCalledWith(CORNE_RAW_HID.path);
      expect(mockWrite).toHaveBeenCalledTimes(1);
      const report = mockWrite.mock.calls[0][0];
      expect(report).toHaveLength(33);
      expect(report[0]).toBe(0x00); // report id
      expect(report[1]).toBe(0x01); // CMD_SWITCH_LAYER
      expect(report[2]).toBe(3);    // target layer
    });

    it('treats a 32-byte ack (no leading report-id byte) as success', () => {
      setMockDevices([CORNE_RAW_HID]);
      mockReadTimeout.mockReturnValue([0x01, 5, ...new Array(30).fill(0)]);

      const result = switchLayer(5);

      expect(result.ok).toBe(true);
      expect(mockClose).toHaveBeenCalledTimes(1);
    });

    it('treats a 33-byte ack (with leading report-id byte) as success too', () => {
      setMockDevices([CORNE_RAW_HID]);
      mockReadTimeout.mockReturnValue([0x00, 0x01, 5, ...new Array(30).fill(0)]);

      const result = switchLayer(5);

      expect(result.ok).toBe(true);
    });

    it('fails on timeout (empty response)', () => {
      setMockDevices([CORNE_RAW_HID]);
      mockReadTimeout.mockReturnValue([]);

      const result = switchLayer(2);

      expect(result.ok).toBe(false);
      expect(result.message).toMatch(/timeout/i);
      expect(mockClose).toHaveBeenCalledTimes(1);
    });

    it('fails on an unexpected/mismatched ack', () => {
      setMockDevices([CORNE_RAW_HID]);
      mockReadTimeout.mockReturnValue([0x01, 9, ...new Array(30).fill(0)]); // acked layer 9, asked for 2

      const result = switchLayer(2);

      expect(result.ok).toBe(false);
      expect(result.message).toMatch(/inesperada/i);
    });

    it('always closes the device, even if readTimeout throws', () => {
      setMockDevices([CORNE_RAW_HID]);
      mockReadTimeout.mockImplementation(() => {
        throw new Error('boom');
      });

      const result = switchLayer(1);

      expect(result.ok).toBe(false);
      expect(result.message).toContain('boom');
      expect(mockClose).toHaveBeenCalledTimes(1);
    });
  });
});
