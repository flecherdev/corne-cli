// Cross-platform bootloader volume detection tests

import fs from 'fs/promises';
import os from 'os';
import { execFile } from 'child_process';

jest.mock('fs/promises');
jest.mock('child_process');

import { findBootloaderVolume } from '../../../src/core/bootloader/volume';

function setPlatform(platform: string): void {
  Object.defineProperty(process, 'platform', { value: platform });
}

describe('findBootloaderVolume', () => {
  const originalPlatform = process.platform;

  afterEach(() => {
    setPlatform(originalPlatform);
    jest.resetAllMocks();
  });

  describe('on win32', () => {
    beforeEach(() => setPlatform('win32'));

    it('returns the drive letter when PowerShell finds a matching volume', async () => {
      (execFile as unknown as jest.Mock).mockImplementation((_file, _args, callback) => {
        callback(null, 'D\r\n', '');
      });

      const result = await findBootloaderVolume();

      expect(result).toBe('D:\\');
      expect(execFile).toHaveBeenCalledWith(
        'powershell.exe',
        expect.arrayContaining(['-NoProfile', '-NonInteractive', '-Command']),
        expect.any(Function)
      );
    });

    it('returns null when no volume matches', async () => {
      (execFile as unknown as jest.Mock).mockImplementation((_file, _args, callback) => {
        callback(null, '', '');
      });

      const result = await findBootloaderVolume();

      expect(result).toBeNull();
    });

    it('returns null when PowerShell fails', async () => {
      (execFile as unknown as jest.Mock).mockImplementation((_file, _args, callback) => {
        callback(new Error('powershell.exe not found'), '', '');
      });

      const result = await findBootloaderVolume();

      expect(result).toBeNull();
    });
  });

  describe('on darwin', () => {
    beforeEach(() => setPlatform('darwin'));

    it('matches a /Volumes entry case-insensitively', async () => {
      (fs.readdir as jest.Mock).mockResolvedValue(['Macintosh HD', 'rpi-rp2']);

      const result = await findBootloaderVolume(['RPI-RP2']);

      expect(result).toBe('/Volumes/rpi-rp2');
      expect(fs.readdir).toHaveBeenCalledWith('/Volumes');
    });

    it('returns null when nothing matches', async () => {
      (fs.readdir as jest.Mock).mockResolvedValue(['Macintosh HD']);

      const result = await findBootloaderVolume(['RPI-RP2']);

      expect(result).toBeNull();
    });
  });

  describe('on linux', () => {
    beforeEach(() => setPlatform('linux'));

    it('matches a volume under /media/<user>', async () => {
      jest.spyOn(os, 'userInfo').mockReturnValue({ username: 'eze' } as unknown as ReturnType<typeof os.userInfo>);
      (fs.readdir as jest.Mock).mockImplementation(async (dir: string) => {
        if (dir === '/media/eze') return ['RPI-RP2'];
        throw new Error('ENOENT');
      });

      const result = await findBootloaderVolume(['RPI-RP2']);

      expect(result).toBe('/media/eze/RPI-RP2');
    });

    it('returns null when no candidate directory has a match', async () => {
      jest.spyOn(os, 'userInfo').mockReturnValue({ username: 'eze' } as unknown as ReturnType<typeof os.userInfo>);
      (fs.readdir as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      const result = await findBootloaderVolume(['RPI-RP2']);

      expect(result).toBeNull();
    });
  });
});
