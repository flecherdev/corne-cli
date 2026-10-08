// Cross-platform detection of a mounted bootloader volume (UF2/mass-storage mode).
// RP2040 boards in bootloader mode enumerate as USB mass storage, not HID, so this
// cannot be detected through node-hid / BootloaderDetector — it has to look at mounted
// filesystems instead.

import { execFile } from 'child_process';
import fs from 'fs/promises';
import os from 'os';

const DEFAULT_LABELS = ['RPI-RP2', 'RP2040', 'UF2'];

function runExecFile(file: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, args, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout);
    });
  });
}

async function findOnWindows(labels: string[]): Promise<string | null> {
  const labelArray = labels.map((l) => `'${l.replace(/'/g, "''")}'`).join(',');
  const psCommand = `Get-Volume | Where-Object { $_.FileSystemLabel -in @(${labelArray}) } | Select-Object -ExpandProperty DriveLetter`;

  try {
    const stdout = await runExecFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCommand]);

    const letter = stdout.split(/\r?\n/).map((l) => l.trim()).find((l) => /^[A-Za-z]$/.test(l));
    return letter ? `${letter.toUpperCase()}:\\` : null;
  } catch {
    return null;
  }
}

async function findByScanningDir(dir: string, labels: string[]): Promise<string | null> {
  try {
    const entries = await fs.readdir(dir);
    const match = entries.find((entry) => labels.some((label) => label.toLowerCase() === entry.toLowerCase()));
    return match ? `${dir}/${match}` : null;
  } catch {
    return null;
  }
}

async function findOnMac(labels: string[]): Promise<string | null> {
  return findByScanningDir('/Volumes', labels);
}

async function findOnLinux(labels: string[]): Promise<string | null> {
  const user = os.userInfo().username;
  const candidateDirs = [`/media/${user}`, `/run/media/${user}`, '/media'];

  for (const dir of candidateDirs) {
    const found = await findByScanningDir(dir, labels);
    if (found) return found;
  }
  return null;
}

/**
 * Look for a mounted volume whose label matches one of `labels` (case-insensitive).
 * Returns the mount path/drive, or null if none is currently mounted.
 */
export async function findBootloaderVolume(labels: string[] = DEFAULT_LABELS): Promise<string | null> {
  switch (process.platform) {
    case 'win32':
      return findOnWindows(labels);
    case 'darwin':
      return findOnMac(labels);
    default:
      return findOnLinux(labels);
  }
}
