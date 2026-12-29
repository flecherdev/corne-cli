import { findQmkMsys, msysEnvironment, runQmk } from '../../../src/core/firmware/qmk';

describe('runQmk', () => {
  const original = process.env.QMK_BIN;
  afterEach(() => {
    if (original === undefined) delete process.env.QMK_BIN;
    else process.env.QMK_BIN = original;
  });

  it('streams output line by line, without colour codes', async () => {
    process.env.QMK_BIN = process.execPath;
    const lines: string[] = [];
    const script = String.raw`process.stdout.write('Linking \x1b[32;01m[OK]\x1b[0m\nlast')`;

    await runQmk(['-e', script], '/qmk', (line) => lines.push(line));

    expect(lines).toEqual(['Linking [OK]', 'last']);
  });
});

describe('QMK MSYS', () => {
  const installedAt =
    (root: string) =>
    (file: string): boolean =>
      [`${root}\\mingw64\\bin\\qmk.exe`, `${root}\\usr\\bin\\bash.exe`].includes(file);

  it('is found in its default folder from any terminal', () => {
    expect(findQmkMsys({ PATH: 'C:\\Windows' }, 'win32', installedAt('C:\\QMK_MSYS'))).toBe(
      'C:\\QMK_MSYS'
    );
  });

  it('is found elsewhere through the PATH or QMK_BIN', () => {
    const exists = installedAt('D:\\qmk');
    expect(findQmkMsys({ PATH: 'C:\\Windows;D:\\qmk\\mingw64\\bin\\' }, 'win32', exists)).toBe(
      'D:\\qmk'
    );
    expect(findQmkMsys({ QMK_BIN: 'D:/qmk/mingw64/bin/qmk.exe' }, 'win32', exists)).toBe('D:\\qmk');
  });

  it('is not mistaken for another qmk, nor looked for outside Windows', () => {
    const everything = (): boolean => true;
    expect(
      findQmkMsys({ QMK_BIN: 'C:\\Python\\Scripts\\qmk.exe' }, 'win32', everything)
    ).toBeNull();
    expect(findQmkMsys({}, 'win32', () => false)).toBeNull();
    expect(findQmkMsys({}, 'linux', everything)).toBeNull();
  });

  it('gets the shell and the compiler its own terminal would have', () => {
    expect(msysEnvironment('C:\\QMK_MSYS', { PATH: 'C:\\Windows' })).toEqual({
      PATH: 'C:\\QMK_MSYS\\mingw64\\bin;C:\\QMK_MSYS\\usr\\bin;C:\\Windows',
      SHELL: 'C:\\QMK_MSYS\\usr\\bin\\bash.exe',
      MSYSTEM: 'MINGW64',
    });
  });
});
