// Keymap profile manager

import fs from 'fs/promises';
import path from 'path';
import { Keymap } from '../../types';

// Names become file names and QMK keymap folder names, so nothing that can leave the
// profiles directory or that Windows rejects is allowed.
const PROFILE_NAME_RE = /^[\p{L}\p{N}_][\p{L}\p{N}_. -]{0,63}$/u;

export function isValidProfileName(name: string): boolean {
  return typeof name === 'string' && PROFILE_NAME_RE.test(name) && !/[. ]$/.test(name);
}

export class ProfileManager {
  private profilesDir: string;

  constructor(profilesDir: string = './profiles') {
    this.profilesDir = profilesDir;
  }

  private pathFor(name: string): string {
    if (!isValidProfileName(name)) {
      throw new Error(`Invalid profile name "${name}"`);
    }
    return path.join(this.profilesDir, `${name}.json`);
  }

  /**
   * Initialize profiles directory
   */
  async init(): Promise<void> {
    try {
      await fs.mkdir(this.profilesDir, { recursive: true });
    } catch (error) {
      throw new Error(`Failed to initialize profiles directory: ${(error as Error).message}`);
    }
  }

  /**
   * Save a keymap profile
   */
  async save(keymap: Keymap): Promise<void> {
    await this.init();
    
    try {
      const filePath = this.pathFor(keymap.name);
      const data = JSON.stringify(keymap, null, 2);
      await fs.writeFile(filePath, data, 'utf-8');
    } catch (error) {
      throw new Error(`Failed to save profile "${keymap.name}": ${(error as Error).message}`);
    }
  }

  /**
   * Load a keymap profile
   */
  async load(name: string): Promise<Keymap> {
    try {
      const filePath = this.pathFor(name);
      const data = await fs.readFile(filePath, 'utf-8');
      // The file name wins, so saving always goes back to the file it came from.
      return { ...(JSON.parse(data) as Keymap), name };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Profile "${name}" not found`);
      }
      throw new Error(`Failed to load profile "${name}": ${(error as Error).message}`);
    }
  }

  /**
   * List all saved profiles
   */
  async list(): Promise<string[]> {
    await this.init();
    
    try {
      const files = await fs.readdir(this.profilesDir);
      return files
        .filter(f => f.endsWith('.json'))
        .map(f => f.replace(/\.json$/, ''))
        .sort();
    } catch (error) {
      throw new Error(`Failed to list profiles: ${(error as Error).message}`);
    }
  }

  /**
   * Delete a profile
   */
  async delete(name: string): Promise<void> {
    try {
      const filePath = this.pathFor(name);
      await fs.unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Profile "${name}" not found`);
      }
      throw new Error(`Failed to delete profile "${name}": ${(error as Error).message}`);
    }
  }

  /**
   * Check if a profile exists
   */
  async exists(name: string): Promise<boolean> {
    try {
      const filePath = this.pathFor(name);
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get profile info without loading full keymap
   */
  async getInfo(name: string): Promise<{ name: string; description?: string; layers: number }> {
    const keymap = await this.load(name);
    return {
      name: keymap.name,
      description: keymap.description,
      layers: keymap.layers.length,
    };
  }

  /**
   * Duplicate a profile
   */
  async duplicate(sourceName: string, targetName: string): Promise<void> {
    const keymap = await this.load(sourceName);
    keymap.name = targetName;
    keymap.description = `Copy of ${sourceName}`;
    await this.save(keymap);
  }
}

// Export singleton instance
export const profileManager = new ProfileManager();
