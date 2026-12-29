// Lets a web page open `corne serve` through a corne:// link, and optionally at login.
//
// Any website can open that link, so nothing in it is used: the command registered in
// Windows is fixed, and what it runs comes from a file only this computer can write.

import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { promisify } from 'util';

const run = promisify(execFile);

const PROTOCOL_KEY = 'HKCU\\Software\\Classes\\corne';
const LOGIN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
const LOGIN_VALUE = 'corne-cli';

export interface LauncherConfig {
  /** Where `profiles/` lives. */
  directory: string;
  origins: string[];
  /** Variables that let the server find QMK outside the terminal it was installed from. */
  env: Record<string, string>;
}

export function launcherConfigPath(): string {
  return path.join(os.homedir(), '.corne', 'launcher.json');
}

/** Null when the launcher was never installed. */
export async function readLauncherConfig(): Promise<LauncherConfig | null> {
  try {
    return JSON.parse(await fs.readFile(launcherConfigPath(), 'utf-8')) as LauncherConfig;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export function assertLauncherSupported(platform: NodeJS.Platform = process.platform): void {
  if (platform !== 'win32') throw new Error('The launcher only works on Windows. Run `corne serve` instead.');
}

/** The exact command Windows runs. It has no placeholder for the link that was opened. */
export function launcherCommand(): string {
  const cli = path.resolve(__dirname, '..', '..', '..', 'bin', 'corne-cli.js');
  return `"${process.execPath}" "${cli}" launcher run`;
}

export async function installLauncher(config: LauncherConfig, atLogin: boolean): Promise<void> {
  assertLauncherSupported();
  await fs.mkdir(path.dirname(launcherConfigPath()), { recursive: true });
  await fs.writeFile(launcherConfigPath(), JSON.stringify(config, null, 2) + '\n');

  const command = launcherCommand();
  await setRegistryValue(PROTOCOL_KEY, null, 'URL:corne-cli');
  await setRegistryValue(PROTOCOL_KEY, 'URL Protocol', '');
  await setRegistryValue(`${PROTOCOL_KEY}\\shell\\open\\command`, null, command);
  if (atLogin) await setRegistryValue(LOGIN_KEY, LOGIN_VALUE, `cmd /c start "corne-cli" /min ${command}`);
  else await deleteFromRegistry([LOGIN_KEY, '/v', LOGIN_VALUE]);
}

export async function removeLauncher(): Promise<void> {
  assertLauncherSupported();
  await deleteFromRegistry([PROTOCOL_KEY]);
  await deleteFromRegistry([LOGIN_KEY, '/v', LOGIN_VALUE]);
  await fs.rm(launcherConfigPath(), { force: true });
}

async function setRegistryValue(key: string, name: string | null, data: string): Promise<void> {
  await run('reg', ['add', key, ...(name === null ? ['/ve'] : ['/v', name]), '/t', 'REG_SZ', '/d', data, '/f']);
}

/** Deleting something that is not there is fine: `reg query` fails first. */
async function deleteFromRegistry(target: string[]): Promise<void> {
  const exists = await run('reg', ['query', ...target]).then(
    () => true,
    () => false
  );
  if (exists) await run('reg', ['delete', ...target, '/f']);
}
