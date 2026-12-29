import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const mockRunQmk = jest.fn();
jest.mock('../../../src/core/firmware/qmk', () => ({
  ...jest.requireActual('../../../src/core/firmware/qmk'),
  isQmkCliAvailable: async () => true,
  runQmk: (...args: unknown[]) => mockRunQmk(...args),
}));

const mockFindVolume = jest.fn();
jest.mock('../../../src/core/bootloader/volume', () => ({ findBootloaderVolume: () => mockFindVolume() }));

import { buildFirmware, findLatestUf2, flashUf2, writeKeymapSources } from '../../../src/core/firmware';
import { loadBundledTemplate } from '../../../src/core/keymap/templates';
import type { Keymap } from '../../../src/types';

describe('firmware builder', () => {
  const originalQmkHome = process.env.QMK_HOME;
  let qmkHome: string;
  let keymap: Keymap;

  const keymapFile = (name: string): string => path.join(qmkHome, 'keyboards/crkbd/keymaps/dev', name);
  const touch = (name: string): Promise<void> => fs.writeFile(path.join(qmkHome, name), 'uf2');

  beforeEach(async () => {
    qmkHome = await fs.mkdtemp(path.join(os.tmpdir(), 'corne-qmk-'));
    await fs.mkdir(path.join(qmkHome, 'keyboards'));
    process.env.QMK_HOME = qmkHome;
    // Needs a config.h, and no rules.mk until something turns a feature on.
    keymap = { ...(await loadBundledTemplate('minimal')), name: 'dev', config: { tappingTerm: 170 } };
    mockRunQmk.mockReset();
    mockFindVolume.mockReset();
  });

  afterEach(async () => {
    if (originalQmkHome === undefined) delete process.env.QMK_HOME;
    else process.env.QMK_HOME = originalQmkHome;
    await fs.rm(qmkHome, { recursive: true, force: true });
  });

  it('removes a generated rules.mk once the profile needs no flags', async () => {
    keymap.config = { ...keymap.config, via: { enabled: true } };
    await writeKeymapSources(keymap, qmkHome);
    expect(await fs.readFile(keymapFile('rules.mk'), 'utf-8')).toContain('VIA_ENABLE = yes');

    keymap.config.via = { enabled: false };
    const { files } = await writeKeymapSources(keymap, qmkHome);
    expect(files).toEqual(['keymap.c', 'config.h']);
    await expect(fs.access(keymapFile('rules.mk'))).rejects.toThrow();
  });

  it('keeps hand-written files as backups, and leaves unrelated ones alone', async () => {
    await fs.mkdir(path.dirname(keymapFile('x')), { recursive: true });
    await fs.writeFile(keymapFile('config.h'), '// mine');
    await fs.writeFile(keymapFile('rules.mk'), 'SRC += mine.c');

    const { backups } = await writeKeymapSources(keymap, qmkHome);
    expect(backups).toHaveLength(1);
    expect(await fs.readFile(backups[0], 'utf-8')).toBe('// mine');
    expect(await fs.readFile(keymapFile('rules.mk'), 'utf-8')).toBe('SRC += mine.c');
  });

  it('refuses keycodes that would become dead keys', async () => {
    keymap.layers[0].keys[0][0] = 'KC_FOO';
    await expect(writeKeymapSources(keymap, qmkHome)).rejects.toMatchObject({ code: 'INVALID_KEYMAP' });
  });

  it.each(['../x', 'crkbd/../../x', '/etc'])('refuses the keyboard path %s', async (keyboard) => {
    await expect(writeKeymapSources(keymap, qmkHome, keyboard)).rejects.toMatchObject({ code: 'INVALID_TARGET' });
  });

  it('falls back to the second converter when the first fails to compile', async () => {
    mockRunQmk.mockRejectedValueOnce(new Error('boom')).mockImplementationOnce(() => touch('crkbd_rev1_dev_rp2040_ce.uf2'));
    const result = await buildFirmware(keymap, {}, () => undefined);
    expect(result.converter).toBe('rp2040_ce');
    expect(path.basename(result.uf2Path)).toBe('crkbd_rev1_dev_rp2040_ce.uf2');
  });

  it('does not mistake another keymap or converter for the one just built', async () => {
    await touch('crkbd_rev1_dev2_promicro_rp2040.uf2');
    await touch('crkbd_rev1_dev_rp2040_ce.uf2');
    mockRunQmk.mockResolvedValue(undefined);
    await expect(buildFirmware(keymap, { converters: ['promicro_rp2040'] }, () => undefined)).rejects.toMatchObject({
      code: 'UF2_NOT_FOUND',
    });
  });

  it('reports the compile error when every converter fails', async () => {
    mockRunQmk.mockRejectedValue(new Error('boom'));
    await expect(buildFirmware(keymap, {}, () => undefined)).rejects.toMatchObject({ code: 'COMPILE_FAILED' });
    expect(mockRunQmk).toHaveBeenCalledTimes(2);
  });

  it('finds the newest UF2 of the keyboard', async () => {
    await touch('crkbd_rev1_a_promicro_rp2040.uf2');
    await touch('lily58_rev1_b.uf2');
    expect(path.basename((await findLatestUf2(qmkHome)) ?? '')).toBe('crkbd_rev1_a_promicro_rp2040.uf2');
  });

  it('copies the UF2 to the bootloader volume, or says there is none', async () => {
    const uf2 = path.join(qmkHome, 'a.uf2');
    await touch('a.uf2');
    mockFindVolume.mockResolvedValueOnce(null);
    await expect(flashUf2(uf2)).rejects.toMatchObject({ code: 'BOOTLOADER_NOT_FOUND' });

    const volume = path.join(qmkHome, 'RPI-RP2');
    await fs.mkdir(volume);
    mockFindVolume.mockResolvedValueOnce(volume);
    await flashUf2(uf2);
    expect(await fs.readFile(path.join(volume, 'a.uf2'), 'utf-8')).toBe('uf2');
  });
});
