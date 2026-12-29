import { runQmk } from '../../../src/core/firmware/qmk';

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
