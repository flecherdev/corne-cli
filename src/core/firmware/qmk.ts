// Locating and running the external QMK toolchain. No terminal output and no prompts
// here: the CLI commands and the HTTP API both build on this.

import { stripVTControlCharacters } from 'util';
import { spawn } from 'child_process';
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

/** Overridable because QMK MSYS keeps `qmk` off the regular Windows PATH. */
export function qmkBinary(): string {
  return process.env.QMK_BIN || 'qmk';
}

export function isQmkCliAvailable(): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(qmkBinary(), ['--version'], { stdio: 'ignore' });
    child.on('close', (code) => resolve(code === 0));
    child.on('error', () => resolve(false));
  });
}

/** Run a qmk subcommand against `qmkHome`, streaming its output line by line. */
export function runQmk(args: string[], qmkHome: string, onOutput: OutputHandler): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(qmkBinary(), args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, QMK_HOME: qmkHome },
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
