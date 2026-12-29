import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {
  assertLauncherSupported,
  installLauncher,
  launcherCommand,
  LauncherConfig,
  launcherConfigPath,
  readLauncherConfig,
  removeLauncher,
} from '../../src/core/launcher';

jest.mock('child_process', () => ({ execFile: jest.fn() }));

const LOGIN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const CONFIG: LauncherConfig = { directory: '/corne', origins: ['https://example.com'], env: {} };

describe('launcher', () => {
  const platform = process.platform;
  let home: string;
  let missing: boolean;
  const calls = (): string[][] => (execFile as unknown as jest.Mock).mock.calls.map(([, args]) => args);

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'corne-launcher-'));
    jest.spyOn(os, 'homedir').mockReturnValue(home);
    Object.defineProperty(process, 'platform', { value: 'win32' });
    missing = false;
    (execFile as unknown as jest.Mock).mockReset().mockImplementation((_file, args: string[], done) =>
      done(missing && args[0] === 'query' ? new Error('not found') : null, '', '')
    );
  });
  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: platform });
    jest.restoreAllMocks();
    fs.rmSync(home, { recursive: true, force: true });
  });

  it('registers a command that takes nothing from the link', async () => {
    await installLauncher(CONFIG, false);

    const command = calls().find(([, key]) => key.endsWith('\\shell\\open\\command'));
    expect(command).toContain(launcherCommand());
    expect(launcherCommand()).not.toContain('%');
    expect(launcherCommand()).toMatch(/^"[^"]+" "[^"]+corne-cli\.js" launcher run$/);
    expect(await readLauncherConfig()).toEqual(CONFIG);
  });

  it('starts at login only when asked, and reinstalling without it turns it off', async () => {
    await installLauncher(CONFIG, true);
    expect(calls()).toContainEqual(expect.arrayContaining(['add', LOGIN_KEY]));

    await installLauncher(CONFIG, false);
    expect(calls()).toContainEqual(expect.arrayContaining(['delete', LOGIN_KEY]));
  });

  it('removes everything, and can be removed twice', async () => {
    await installLauncher(CONFIG, true);
    await removeLauncher();
    expect(fs.existsSync(launcherConfigPath())).toBe(false);

    missing = true;
    (execFile as unknown as jest.Mock).mockClear();
    await removeLauncher();
    expect(calls().filter(([action]) => action === 'delete')).toEqual([]);
  });

  it('has no configuration until it is installed', async () => {
    expect(await readLauncherConfig()).toBeNull();
  });

  it('is refused outside Windows', () => {
    expect(() => assertLauncherSupported('linux')).toThrow('Windows');
  });
});
