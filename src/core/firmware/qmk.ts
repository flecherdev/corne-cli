// Locating and running the external QMK toolchain. No terminal output and no prompts
// here: the CLI commands and the HTTP API both build on this.

import { stripVTControlCharacters } from 'util';
import { spawn } from 'child_process';
import { existsSync } from 'fs';
import fs from 'fs/promises';
import path from 'path';

export type OutputHandler = (line: string) => void;

export async function findQmkHome(): Promise<string | null> {
  const home = process.env.HOME || process.env.USERPROFILE || '';
  const candidates = [
    process.env.QMK_HOME,
    path.join(home, 'qmk_firmware'),
    path.join(home, '.qmk'),
    path.join(home, 'qmk'),
    '/usr/local/qmk_firmware',
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;
    // `keyboards/` tells a QMK checkout apart from any other folder with that name.
    const found = await fs.access(path.join(candidate, 'keyboards')).then(
      () => true,
      () => false
    );
    if (found) return candidate;
  }
  return null;
}

const MSYS_BIN = path.win32.join('mingw64', 'bin');

/**
 * Folder where QMK MSYS is installed, or null. It keeps `qmk` and the compiler off the
 * regular Windows PATH, so they are only found this way outside its own terminal.
 */
export function findQmkMsys(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
  exists: (file: string) => boolean = existsSync
): string | null {
  if (platform !== 'win32') return null;
  const folders = env.QMK_BIN
    ? [path.win32.dirname(env.QMK_BIN)]
    : [...(env.PATH ?? '').split(';'), path.win32.join(`${env.SystemDrive ?? 'C:'}\\`, 'QMK_MSYS', MSYS_BIN)];

  for (const folder of folders.map((entry) => path.win32.normalize(entry).replace(/\\$/, ''))) {
    if (!folder.toLowerCase().endsWith(`\\${MSYS_BIN}`)) continue;
    const root = path.win32.resolve(folder, '..', '..');
    // bash is what tells QMK MSYS apart from a `qmk` installed some other way.
    if ([path.win32.join(folder, 'qmk.exe'), msysShell(root)].every(exists)) return root;
  }
  return null;
}

function msysShell(root: string): string {
  return path.win32.join(root, 'usr', 'bin', 'bash.exe');
}

/** What the QMK MSYS terminal sets up. Without SHELL, `qmk compile` crashes. */
export function msysEnvironment(root: string, env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const folders = [path.win32.join(root, MSYS_BIN), path.win32.join(root, 'usr', 'bin')];
  return { ...env, PATH: [...folders, env.PATH ?? ''].join(';'), SHELL: msysShell(root), MSYSTEM: 'MINGW64' };
}

/** QMK_BIN points at a `qmk` that is neither on the PATH nor in QMK MSYS. */
export function qmkBinary(): string {
  const msys = findQmkMsys();
  return process.env.QMK_BIN || (msys ? path.win32.join(msys, MSYS_BIN, 'qmk.exe') : 'qmk');
}

function qmkEnvironment(): NodeJS.ProcessEnv {
  const msys = findQmkMsys();
  return msys ? msysEnvironment(msys) : process.env;
}

export function isQmkCliAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(qmkBinary(), ['--version'], { stdio: 'ignore', env: qmkEnvironment() });
    child.on('close', (code) => resolve(code === 0));
    child.on('error', () => resolve(false));
  });
}

/** Run a qmk subcommand against `qmkHome`, streaming its output line by line. */
export function runQmk(args: string[], qmkHome: string, onOutput: OutputHandler): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(qmkBinary(), args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...qmkEnvironment(), QMK_HOME: qmkHome },
    });

    // QMK colours its output even when it goes to a pipe.
    const emit = (line: string): void => onOutput(stripVTControlCharacters(line));

    for (const stream of [child.stdout, child.stderr]) {
      let pending = '';
      stream.setEncoding('utf-8');
      stream.on('data', (chunk: string) => {
        const lines = (pending + chunk).split(/\r?\n/);
        pending = lines.pop() ?? '';
        lines.forEach(emit);
      });
      stream.on('end', () => {
        if (pending) emit(pending);
      });
    }

    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`qmk ${args[0]} terminó con código ${code}`));
    });
  });
}
