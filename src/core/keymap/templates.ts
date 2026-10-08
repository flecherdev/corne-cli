// Bundled keymap templates (templates/*.json shipped with the package) — the starting
// points offered by `keymap create --template` and the setup wizard. Not to be confused
// with user profiles (manager.ts), which live in ./profiles at runtime.

import fs from 'fs/promises';
import path from 'path';
import type { Keymap } from '../../types';

export interface TemplateSummary {
  name: string;
  description?: string;
  layerNames: string[];
}

/**
 * Directory containing the bundled templates, resolved relative to this module's
 * location — NOT the current working directory. A CLI installed globally and run
 * from an arbitrary directory must still find its own bundled templates.
 */
export function getTemplatesDir(): string {
  return path.join(__dirname, '../../../templates');
}

export async function listBundledTemplates(): Promise<TemplateSummary[]> {
  const dir = getTemplatesDir();
  const files = (await fs.readdir(dir)).filter((f) => f.endsWith('.json'));

  const summaries = await Promise.all(
    files.map(async (file) => {
      const name = file.replace(/\.json$/, '');
      try {
        const content = await fs.readFile(path.join(dir, file), 'utf-8');
        const parsed = JSON.parse(content) as Keymap;
        return {
          name,
          description: parsed.description,
          layerNames: (parsed.layers || []).map((l) => l.name),
        };
      } catch {
        return { name, layerNames: [] };
      }
    })
  );

  return summaries.sort((a, b) => a.name.localeCompare(b.name));
}

export async function loadBundledTemplate(name: string): Promise<Keymap> {
  const filePath = path.join(getTemplatesDir(), `${name}.json`);
  const content = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(content) as Keymap;
}
