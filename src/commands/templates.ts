import { Command } from 'commander';
import chalk from 'chalk';
import path from 'path';
import fs from 'fs/promises';
import Table from 'cli-table3';
import inquirer from 'inquirer';
import { Keymap } from '../types';
import { profileManager } from '../core/keymap/manager';
import { getTemplatesDir, listBundledTemplates } from '../core/keymap/templates';

function validateTemplate(obj: any): { valid: boolean; errors?: string[] } {
  // Validate template structure
  const errors: string[] = [];

  if (!obj.name || typeof obj.name !== 'string') {
    errors.push('Template must have a name (string)');
  }

  if (!obj.layers || !Array.isArray(obj.layers) || obj.layers.length === 0) {
    errors.push('Template must have at least one layer');
  }

  // Validate each layer
  for (let i = 0; i < obj.layers.length; i++) {
    const layer = obj.layers[i];
    if (!layer.keys || !Array.isArray(layer.keys)) {
      errors.push(`/layers/${i} must have 'keys' as array`);
    }
  }

  return { valid: errors.length === 0, errors };
}

function applyVariables(str: string, vars: Record<string, string>): string {
  return str.replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, (_m, key) => vars[key] ?? '');
}

export async function listTemplatesCommand(): Promise<void> {
  try {
    const templates = await listBundledTemplates();

    console.log('\n' + chalk.cyan.bold('Available Templates') + '\n');

    const table = new Table({
      head: [chalk.cyan('Name'), chalk.cyan('Description'), chalk.cyan('Layers')],
      wordWrap: true,
      colWidths: [16, 50, 24],
    });

    templates.forEach((t) => {
      table.push([
        chalk.white(t.name),
        t.description ? chalk.gray(t.description) : chalk.gray('—'),
        t.layerNames.join(', ') || chalk.gray('—'),
      ]);
    });

    console.log(table.toString());
    console.log(chalk.gray('\nUse: corne-cli keymap create <name> --template <template>\n'));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(chalk.red('Failed to list templates:'), message);
  }
}

export async function applyTemplateCommand(name: string, options: { target?: string }): Promise<void> {
  const templatesDir = getTemplatesDir();
  const fileName = `${name}.json`;
  try {
    const content = await fs.readFile(path.join(templatesDir, fileName), 'utf-8');
    const keymap = JSON.parse(content) as Keymap;

    // Basic validation
    const check = validateTemplate(keymap as any);
    if (!check.valid) {
      console.error(chalk.red('Template validation failed:'));
      check.errors?.forEach(e => console.error(chalk.yellow(` - ${e}`)));
      return;
    }

    // Save to profiles (overwrite confirmation)
    const exists = await profileManager.exists(keymap.name).catch(() => false);
    if (exists) {
      const { confirmOverwrite } = await inquirer.prompt([{
        type: 'confirm',
        name: 'confirmOverwrite',
        message: `Profile './profiles/${keymap.name}.json' already exists. Overwrite?`,
        default: false,
      }]);
      if (!confirmOverwrite) {
        console.log(chalk.yellow('Aborted: profile not overwritten'));
        return;
      }
    }

    await profileManager.save(keymap);
    console.log(chalk.green(`Saved template '${name}' to ./profiles/${name}.json`));

    // Optionally generate files in target
    const target = options.target || process.cwd();

    // If target looks like a qmk_firmware root, avoid accidental writes

    const dest = path.join(target, name);
    // If dest exists and non-empty, ask before overwriting
    let shouldWrite = true;
    try {
      const stat = await fs.stat(dest);
      if (stat && stat.isDirectory()) {
        const existing = await fs.readdir(dest);
        if (existing.length > 0) {
          const { confirmGen } = await inquirer.prompt([{
            type: 'confirm',
            name: 'confirmGen',
            message: `Target directory '${dest}' is not empty. Overwrite files inside?`,
            default: false,
          }]);
          shouldWrite = confirmGen;
        }
      }
    } catch {
      // not exists, ok
    }

    if (!shouldWrite) {
      console.log(chalk.yellow('Aborted: did not generate files')); 
      return;
    }

    await fs.mkdir(dest, { recursive: true });

    // If user provided a repo target (contains ':') we may be dealing with a remote; not handled here

    // Simple variable substitution and file generation from template's `files` if present
    const vars: Record<string, string> = {
      PROFILE_NAME: keymap.name,
      AUTHOR: keymap.author || process.env.USER || '',
      ...(keymap as any).variables || {},
    } as Record<string, string>;

    if (Array.isArray((keymap as any).files) && (keymap as any).files.length > 0) {
      for (const f of (keymap as any).files) {
        const content = applyVariables(f.content, vars);
        const p = path.join(dest, f.path);
        await fs.mkdir(path.dirname(p), { recursive: true });
        await fs.writeFile(p, content, 'utf-8');
      }
    } else {
      const keymapC = applyVariables(`#include QMK_KEYBOARD_H
// Example keymap generated from template {{PROFILE_NAME}}

// Profile: {{PROFILE_NAME}}
`, vars);

      await fs.writeFile(path.join(dest, 'keymap.c'), keymapC, 'utf-8');
      await fs.writeFile(path.join(dest, 'rules.mk'), applyVariables(`# rules for {{PROFILE_NAME}}\n`, vars), 'utf-8');
      await fs.writeFile(path.join(dest, 'config.h'), applyVariables(`// config placeholder for {{PROFILE_NAME}}\n`, vars), 'utf-8');
    }

    console.log(chalk.green(`Generated example files at: ${dest}`));
  } catch (err: any) {
    console.error(chalk.red('Failed to apply template:'), err.message || err);
  }
}

export function registerTemplateCommands(program: Command) {
  program
    .command('templates:list')
    .description('List available firmware/keymap templates')
    .action(listTemplatesCommand);

  program
    .command('templates:apply <name>')
    .description('Apply a template and save to ./profiles (optionally generate example files)')
    .option('-t, --target <path>', 'Target directory to generate example files')
    .action(async (name: string, opts: any) => {
      await applyTemplateCommand(name, { target: opts.target });
    });
}

export default registerTemplateCommands;
