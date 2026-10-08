import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import Table from 'cli-table3';
import boxen from 'boxen';
import fs from 'fs/promises';
import fsp from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { ProfileManager, KeymapValidator, keymapGenerator, getDefaultLayoutMacro, renderLayerShape, getFlatKey, setFlatKey, isValidKeycode, composeKeymaps, switchLayer, listBundledTemplates, loadBundledTemplate } from '../core/keymap';
import { findBootloaderVolume } from '../core/bootloader/volume';
import type { Keymap, OLEDConfig, ConverterType, MacroDefinition, ComboDefinition } from '../types';

const profileManager = new ProfileManager();
const validator = new KeymapValidator();

/**
 * Create a new keymap from template
 */
export async function createKeymapCommand(name: string, options: { template?: string }): Promise<void> {
  try {
    const spinner = ora('Creating keymap...').start();

    // Check if profile already exists
    if (await profileManager.exists(name)) {
      spinner.fail(chalk.red(`Profile "${name}" already exists`));
      const { overwrite } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'overwrite',
          message: 'Do you want to overwrite it?',
          default: false,
        },
      ]);

      if (!overwrite) {
        console.log(chalk.yellow('Operation cancelled.'));
        return;
      }
    }

    // Pick a template: explicit --template wins (scripts/agents rely on this staying
    // non-interactive); otherwise ask, showing each template's description so the
    // choice isn't a guess from a bare filename.
    let template: string = options.template || '';
    if (!template) {
      spinner.stop();
      const available = await listBundledTemplates();
      const { chosen } = await inquirer.prompt([
        {
          type: 'list',
          name: 'chosen',
          message: 'Choose a template to start from:',
          choices: available.map((t) => ({
            name: t.description ? `${t.name} — ${t.description}` : t.name,
            value: t.name,
          })),
        },
      ]);
      template = chosen;

      const preview = await loadBundledTemplate(template);
      if (preview.layers[0]) {
        console.log(chalk.gray(`\nPreview — ${preview.layers[0].name}:\n`));
        console.log(renderLayerShape(preview.layers[0], { format: (label) => chalk.white(label) }));
        const { confirmed } = await inquirer.prompt([
          { type: 'confirm', name: 'confirmed', message: `Use "${template}"?`, default: true },
        ]);
        if (!confirmed) {
          console.log(chalk.yellow('Operation cancelled.'));
          return;
        }
      }
      spinner.start('Creating keymap...');
    }

    try {
      const keymap: Keymap = await loadBundledTemplate(template);

      // Update name
      keymap.name = name;

      // Ensure config exists
      if (!keymap.config) {
        keymap.config = {
          tappingTerm: 200,
          permissiveHold: true,
        };
      }

      // Ask for OLED customization
      const { customizeOled } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'customizeOled',
          message: 'Do you want to customize OLED displays?',
          default: false,
        },
      ]);

      if (customizeOled) {
        keymap.config.oledConfig = await promptOLEDConfig(keymap.config.oledConfig);
      }

      // Validate keymap
      const validation = validator.validate(keymap);
      if (!validation.valid) {
        spinner.fail(chalk.red('Invalid keymap'));
        console.log(chalk.red('\nValidation errors:'));
        validation.errors.forEach((error) => console.log(chalk.red(`  • ${error}`)));
        return;
      }

      // Save profile
      await profileManager.save(keymap);
      spinner.succeed(chalk.green(`Created keymap "${name}"`));

      // Show summary
      showKeymapSummary(keymap);
    } catch (error) {
      spinner.fail(chalk.red(`Template "${template}" not found`));
      console.log(chalk.yellow('\nAvailable templates:'));
      const available = await listBundledTemplates();
      available.forEach((t) => console.log(chalk.cyan(`  • ${t.name}`) + (t.description ? chalk.gray(` — ${t.description}`) : '')));
    }
  } catch (error) {
    console.error(chalk.red('Error creating keymap:'), error);
  }
}

/**
 * List all saved keymaps
 */
export async function listKeymapsCommand(): Promise<void> {
  try {
    const spinner = ora('Loading keymaps...').start();
    const profiles = await profileManager.list();
    spinner.stop();

    if (profiles.length === 0) {
      console.log(boxen(chalk.yellow('No keymaps found.\nCreate one with: corne-cli keymap:create <name>'), {
        padding: 1,
        margin: 1,
        borderStyle: 'round',
      }));
      return;
    }

    const table = new Table({
      head: [
        chalk.cyan('Name'),
        chalk.cyan('Layers'),
        chalk.cyan('OLED'),
        chalk.cyan('Description'),
      ],
      colWidths: [20, 10, 15, 40],
    });

    for (const profile of profiles) {
      const keymap = await profileManager.load(profile);
      const oledStatus = keymap.config?.oledConfig?.enabled
        ? chalk.green('✓ Enabled')
        : chalk.gray('✗ Disabled');

      table.push([
        chalk.white(keymap.name),
        chalk.yellow(keymap.layers.length.toString()),
        oledStatus,
        chalk.gray(keymap.description || ''),
      ]);
    }

    console.log('\n' + table.toString());
  } catch (error) {
    console.error(chalk.red('Error listing keymaps:'), error);
  }
}

/**
 * Edit an existing keymap
 */
export async function editKeymapCommand(name: string): Promise<void> {
  try {
    const spinner = ora('Loading keymap...').start();

    if (!(await profileManager.exists(name))) {
      spinner.fail(chalk.red(`Keymap "${name}" not found`));
      return;
    }

    const keymap = await profileManager.load(name);
    spinner.succeed(chalk.green(`Loaded keymap "${name}"`));

    // Show current configuration
    showKeymapSummary(keymap);

    // Main edit menu
    let editing = true;
    while (editing) {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'What would you like to edit?',
          choices: [
            { name: '🎹  Keys', value: 'keys' },
            { name: '⌨️  Macros', value: 'macros' },
            { name: '🔀  Combos', value: 'combos' },
            { name: '🖥️  OLED Displays', value: 'oled' },
            { name: '📝  Description', value: 'description' },
            { name: '⚙️  Advanced Settings', value: 'settings' },
            { name: '💾  Save & Exit', value: 'save' },
            { name: '🚫  Cancel', value: 'cancel' },
          ],
        },
      ]);

      switch (action) {
        case 'keys':
          await editKeysMenu(keymap);
          break;

        case 'macros':
          await editMacrosMenu(keymap);
          break;

        case 'combos':
          await editCombosMenu(keymap);
          break;

        case 'oled':
          if (!keymap.config) {
            keymap.config = { tappingTerm: 200, permissiveHold: true };
          }
          keymap.config.oledConfig = await promptOLEDConfig(keymap.config.oledConfig);
          break;

        case 'description': {
          const { description } = await inquirer.prompt([
            {
              type: 'input',
              name: 'description',
              message: 'Enter description:',
              default: keymap.description,
            },
          ]);
          keymap.description = description;
          break;
        }

        case 'settings': {
          if (!keymap.config) {
            keymap.config = { tappingTerm: 200, permissiveHold: true };
          }
          const settings = await inquirer.prompt([
            {
              type: 'number',
              name: 'tappingTerm',
              message: 'Tapping term (ms):',
              default: keymap.config.tappingTerm || 200,
            },
            {
              type: 'confirm',
              name: 'permissiveHold',
              message: 'Permissive hold:',
              default: keymap.config.permissiveHold ?? true,
            },
          ]);
          keymap.config.tappingTerm = settings.tappingTerm;
          keymap.config.permissiveHold = settings.permissiveHold;
          break;
        }

        case 'save': {
          const validation = validator.validate(keymap);
          if (!validation.valid) {
            console.log(chalk.red('\nCannot save, keymap is invalid:'));
            validation.errors.forEach((error) => console.log(chalk.red(`  • ${error}`)));
            break;
          }

          const saveSpinner = ora('Saving keymap...').start();
          await profileManager.save(keymap);
          saveSpinner.succeed(chalk.green('Keymap saved successfully'));
          editing = false;
          break;
        }

        case 'cancel':
          console.log(chalk.yellow('Changes discarded.'));
          editing = false;
          break;
      }
    }
  } catch (error) {
    console.error(chalk.red('Error editing keymap:'), error);
  }
}

/**
 * Delete a keymap
 */
export async function deleteKeymapCommand(name: string): Promise<void> {
  try {
    if (!(await profileManager.exists(name))) {
      console.log(chalk.red(`Keymap "${name}" not found`));
      return;
    }

    const { confirm } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: chalk.yellow(`Are you sure you want to delete "${name}"?`),
        default: false,
      },
    ]);

    if (confirm) {
      const spinner = ora('Deleting keymap...').start();
      await profileManager.delete(name);
      spinner.succeed(chalk.green(`Deleted keymap "${name}"`));
    } else {
      console.log(chalk.yellow('Operation cancelled.'));
    }
  } catch (error) {
    console.error(chalk.red('Error deleting keymap:'), error);
  }
}

/**
 * Show keymap information. `--json` prints the raw keymap object (no ANSI/spinners)
 * so an agent or script can read the exact current state.
 */
export async function showKeymapCommand(name: string, options: { json?: boolean } = {}): Promise<void> {
  try {
    if (options.json) {
      if (!(await profileManager.exists(name))) {
        console.error(JSON.stringify({ error: `Keymap "${name}" not found` }));
        process.exitCode = 1;
        return;
      }
      const keymap = await profileManager.load(name);
      console.log(JSON.stringify(keymap, null, 2));
      return;
    }

    const spinner = ora('Loading keymap...').start();

    if (!(await profileManager.exists(name))) {
      spinner.fail(chalk.red(`Keymap "${name}" not found`));
      return;
    }

    const keymap = await profileManager.load(name);
    spinner.stop();

    showKeymapSummary(keymap);

    // Show layer details
    console.log(chalk?.cyan('\n📚 Layers:\n'));
    keymap.layers.forEach((layer, index) => {
      console.log(chalk.white(`  ${index + 1}. ${chalk.bold(layer.name)} (${layer.keys.flat().length} keys)`));
    });

    // Show OLED config if enabled
    if (keymap.config?.oledConfig?.enabled) {
      console.log(chalk.cyan('\n🖥️  OLED Configuration:\n'));
      const oled = keymap.config.oledConfig;

      console.log(chalk.white('  Left Display:'));
      console.log(chalk.gray(`    Type: ${oled.leftDisplay.type}`));
      if (oled.leftDisplay.text) {
        console.log(chalk.gray(`    Text: ${oled.leftDisplay.text.join(' / ')}`));
      }

      console.log(chalk.white('\n  Right Display:'));
      console.log(chalk.gray(`    Type: ${oled.rightDisplay.type}`));
      if (oled.rightDisplay.logo) {
        console.log(chalk.gray(`    Logo: ${oled.rightDisplay.logo}`));
      }
      if (oled.rightDisplay.text) {
        console.log(chalk.gray(`    Text: ${oled.rightDisplay.text.join(' / ')}`));
      }

      console.log(chalk.white(`\n  Timeout: ${oled.timeout}s`));
      console.log(chalk.white(`  Rotation: ${oled.rotation}°`));
    }
  } catch (error) {
    console.error(chalk.red('Error showing keymap:'), error);
  }
}

/**
 * Prompt for OLED configuration
 */
async function promptOLEDConfig(existingConfig?: OLEDConfig): Promise<OLEDConfig> {
  const { enabled } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'enabled',
      message: 'Enable OLED displays?',
      default: existingConfig?.enabled ?? true,
    },
  ]);

  if (!enabled) {
    return { enabled: false, leftDisplay: { type: 'none' }, rightDisplay: { type: 'none' } };
  }

  // Left display configuration
  const { leftType } = await inquirer.prompt([
    {
      type: 'list',
      name: 'leftType',
      message: 'Left display type:',
      choices: [
        { name: '⌨️  Key Logger (shows last pressed key)', value: 'keylog' },
        { name: '📊  Status (layer, WPM, caps)', value: 'status' },
        { name: '📝  Custom Text', value: 'custom' },
        { name: '🖼️  Custom Image (requires image file)', value: 'image' },
        { name: '🚫  Disabled', value: 'none' },
      ],
      default: existingConfig?.leftDisplay.type || 'keylog',
    },
  ]);

  const leftDisplay: OLEDConfig['leftDisplay'] = { type: leftType };

  if (leftType === 'custom') {
    const { text } = await inquirer.prompt([
      {
        type: 'input',
        name: 'text',
        message: 'Enter text lines (comma-separated, max 4 lines):',
        default: existingConfig?.leftDisplay.text?.join(', ') || 'Line 1, Line 2',
      },
    ]);
    leftDisplay.text = text.split(',').map((t: string) => t.trim()).slice(0, 4);
  } else if (leftType === 'image') {
    const { imagePath } = await inquirer.prompt([
      {
        type: 'input',
        name: 'imagePath',
        message: 'Enter image file path (PNG/JPG, will be converted to 128x32):',
      },
    ]);
    leftDisplay.image = imagePath;
  } else if (leftType === 'keylog' || leftType === 'status') {
    leftDisplay.text = leftType === 'keylog'
      ? ['Key Logger', 'Last key:']
      : ['Layer:', 'WPM:', 'Caps:'];
  }

  // Right display configuration
  const { rightType } = await inquirer.prompt([
    {
      type: 'list',
      name: 'rightType',
      message: 'Right display type:',
      choices: [
        { name: '🖼️  Corne Logo', value: 'logo' },
        { name: '📝  Custom Text', value: 'custom' },
        { name: '🖼️  Custom Image (requires image file)', value: 'image' },
        { name: '🚫  Disabled', value: 'none' },
      ],
      default: existingConfig?.rightDisplay.type || 'logo',
    },
  ]);

  const rightDisplay: OLEDConfig['rightDisplay'] = { type: rightType };

  if (rightType === 'logo') {
    rightDisplay.logo = 'corne';
  } else if (rightType === 'custom') {
    const { text } = await inquirer.prompt([
      {
        type: 'input',
        name: 'text',
        message: 'Enter text lines (comma-separated, max 4 lines):',
        default: existingConfig?.rightDisplay?.text?.join(', ') || 'My, Custom, Keyboard',
      },
    ]);
    rightDisplay.text = text.split(',').map((t: string) => t.trim()).slice(0, 4);
  } else if (rightType === 'image') {
    const { imagePath } = await inquirer.prompt([
      {
        type: 'input',
        name: 'imagePath',
        message: 'Enter image file path (PNG/JPG, will be converted to 128x32):',
      },
    ]);
    rightDisplay.image = imagePath;
  }

  // Advanced settings
  const { timeout, rotation } = await inquirer.prompt([
    {
      type: 'number',
      name: 'timeout',
      message: 'OLED timeout (seconds, 0 = never):',
      default: existingConfig?.timeout ?? 30,
    },
    {
      type: 'list',
      name: 'rotation',
      message: 'Display rotation:',
      choices: [
        { name: '0° (normal)', value: 0 },
        { name: '90° (clockwise)', value: 90 },
        { name: '180° (upside down)', value: 180 },
        { name: '270° (counter-clockwise)', value: 270 },
      ],
      default: existingConfig?.rotation ?? 0,
    },
  ]);

  return {
    enabled: true,
    leftDisplay,
    rightDisplay,
    timeout,
    rotation,
  };
}

/**
 * Prompt for which layer to operate on.
 */
async function promptLayerIndex(keymap: Keymap, message = 'Which layer?'): Promise<number> {
  const { layerIndex } = await inquirer.prompt([
    {
      type: 'list',
      name: 'layerIndex',
      message,
      choices: keymap.layers.map((l, i) => ({ name: `${i}: ${l.name}`, value: i })),
    },
  ]);
  return layerIndex;
}

/**
 * Show a layer's real shape, then prompt for a position and keycode to set there.
 * `presetCode` skips the keycode prompt (used when assigning a freshly created macro).
 */
async function setKeyAtPrompt(keymap: Keymap, presetCode?: string): Promise<void> {
  const layerIndex = await promptLayerIndex(keymap);
  const layer = keymap.layers[layerIndex];
  console.log(renderLayerShape(layer, { format: (label) => chalk.white(label) }));

  const { pos } = await inquirer.prompt([
    {
      type: 'input',
      name: 'pos',
      message: 'Position to set (0-41, see numbers above):',
      validate: (v: string): boolean | string => {
        const n = Number(v);
        return (Number.isInteger(n) && n >= 0 && n <= 41) || 'Enter a number between 0 and 41';
      },
    },
  ]);
  const posIndex = Number(pos);
  console.log(chalk.gray(`  Current: ${getFlatKey(layer, posIndex)}`));

  let code = presetCode;
  if (!code) {
    const answer = await inquirer.prompt([
      {
        type: 'input',
        name: 'code',
        message: 'New keycode (e.g. KC_A, MO(1), MACRO(M0)):',
        validate: (v: string) => isValidKeycode(v.trim()) || 'Not a recognized keycode',
      },
    ]);
    code = answer.code.trim();
  }

  setFlatKey(layer, posIndex, code!);
  console.log(chalk.green(`  ✓ Layer ${layerIndex} position ${posIndex} set to ${code}`));
}

/**
 * Interactive per-key editor: pick a layer, see its real shape, change one key at a time.
 */
async function editKeysMenu(keymap: Keymap): Promise<void> {
  let editing = true;
  while (editing) {
    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'Keys:',
        choices: [
          { name: '✏️  Set a key', value: 'set' },
          { name: '⬅️  Back', value: 'back' },
        ],
      },
    ]);

    if (action === 'back') {
      editing = false;
      break;
    }

    await setKeyAtPrompt(keymap);
  }
}

/**
 * Interactive macro editor: list/add/remove MacroDefinitions, with an option to
 * immediately assign a freshly created macro to a key.
 */
async function editMacrosMenu(keymap: Keymap): Promise<void> {
  if (!keymap.macros) keymap.macros = [];

  let editing = true;
  while (editing) {
    console.log(chalk.cyan('\n  Macros:'));
    if (keymap.macros.length === 0) {
      console.log(chalk.gray('    (none yet)'));
    } else {
      keymap.macros.forEach((m) => {
        const preview = m.type === 'text' ? m.text : (m.sequence || []).join(' ');
        console.log(chalk.white(`    ${m.id}: ${m.name} [${m.type}] → ${preview}`));
      });
    }

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'Macros:',
        choices: [
          { name: '➕ Add macro', value: 'add' },
          { name: '🗑️  Remove macro', value: 'remove' },
          { name: '⬅️  Back', value: 'back' },
        ],
      },
    ]);

    if (action === 'back') {
      editing = false;
      break;
    }

    if (action === 'add') {
      const nextId = `M${keymap.macros.length}`;
      const { id, macroName, type } = await inquirer.prompt([
        { type: 'input', name: 'id', message: 'Macro id:', default: nextId },
        { type: 'input', name: 'macroName', message: 'Macro name:' },
        {
          type: 'list',
          name: 'type',
          message: 'Type:',
          choices: [
            { name: 'Send text (SEND_STRING)', value: 'text' },
            { name: 'Tap sequence (keycodes)', value: 'tap-sequence' },
          ],
        },
      ]);

      const macro: MacroDefinition = { id, name: macroName, type };
      if (type === 'text') {
        const { text } = await inquirer.prompt([{ type: 'input', name: 'text', message: 'Text to send:' }]);
        macro.text = text;
      } else {
        const { seq } = await inquirer.prompt([
          { type: 'input', name: 'seq', message: 'Keycodes separated by spaces (e.g. KC_H KC_I):' },
        ]);
        macro.sequence = (seq as string).split(/\s+/).filter(Boolean);
      }

      keymap.macros.push(macro);
      console.log(chalk.green(`  ✓ Macro "${macro.id}" added`));

      const { assign } = await inquirer.prompt([
        { type: 'confirm', name: 'assign', message: 'Assign this macro to a key now?', default: false },
      ]);
      if (assign) {
        await setKeyAtPrompt(keymap, `MACRO(${macro.id})`);
      }
    } else if (action === 'remove') {
      if (keymap.macros.length === 0) {
        console.log(chalk.yellow('  No macros to remove.'));
        continue;
      }
      const { id }: { id: string } = await inquirer.prompt([
        {
          type: 'list',
          name: 'id',
          message: 'Remove which macro?',
          choices: keymap.macros.map((m) => ({ name: `${m.id}: ${m.name}`, value: m.id })),
        },
      ]);
      keymap.macros = keymap.macros.filter((m) => m.id !== id);
      console.log(chalk.green(`  ✓ Macro "${id}" removed`));
    }
  }
}

/**
 * Interactive combo editor: list/add/remove ComboDefinitions. When adding, the base
 * layer's real shape is shown so key positions can be referenced by number.
 */
async function editCombosMenu(keymap: Keymap): Promise<void> {
  if (!keymap.combos) keymap.combos = [];

  let editing = true;
  while (editing) {
    console.log(chalk.cyan('\n  Combos:'));
    if (keymap.combos.length === 0) {
      console.log(chalk.gray('    (none yet)'));
    } else {
      keymap.combos.forEach((c, i) => {
        console.log(chalk.white(`    ${i}: ${c.name} [${c.keys.join(' + ')}] → ${c.output}`));
      });
    }

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'Combos:',
        choices: [
          { name: '➕ Add combo', value: 'add' },
          { name: '🗑️  Remove combo', value: 'remove' },
          { name: '⬅️  Back', value: 'back' },
        ],
      },
    ]);

    if (action === 'back') {
      editing = false;
      break;
    }

    if (action === 'add') {
      const layerIndex = await promptLayerIndex(keymap, 'Pick keys from which layer?');
      const layer = keymap.layers[layerIndex];
      console.log(renderLayerShape(layer, { format: (label) => chalk.white(label) }));

      const { comboName, keysInput, output } = await inquirer.prompt([
        { type: 'input', name: 'comboName', message: 'Combo name:' },
        {
          type: 'input',
          name: 'keysInput',
          message: 'Positions or keycodes to combine, separated by spaces (e.g. "12 13" or "KC_J KC_K"):',
        },
        {
          type: 'input',
          name: 'output',
          message: 'Output keycode:',
          validate: (v: string) => isValidKeycode(v.trim()) || 'Not a recognized keycode',
        },
      ]);

      const keys = (keysInput as string)
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((token: string) => (/^\d+$/.test(token) ? getFlatKey(layer, Number(token)) || token : token));

      if (keys.length < 2) {
        console.log(chalk.red('  A combo needs at least 2 keys.'));
        continue;
      }

      keymap.combos.push({ name: comboName, keys, output: (output as string).trim() });
      console.log(chalk.green(`  ✓ Combo "${comboName}" added`));
    } else if (action === 'remove') {
      if (keymap.combos.length === 0) {
        console.log(chalk.yellow('  No combos to remove.'));
        continue;
      }
      const { index } = await inquirer.prompt([
        {
          type: 'list',
          name: 'index',
          message: 'Remove which combo?',
          choices: keymap.combos.map((c, i) => ({ name: `${i}: ${c.name}`, value: i })),
        },
      ]);
      keymap.combos!.splice(index, 1);
      console.log(chalk.green('  ✓ Combo removed'));
    }
  }
}

/**
 * Show keymap summary in a box
 */
function showKeymapSummary(keymap: Keymap): void {
  const summary = [
    chalk.bold.white(keymap.name),
    chalk.gray(keymap.description || 'No description'),
    '',
    chalk.cyan(`Layers: ${keymap.layers.length}`),
    chalk.cyan(`OLED: ${keymap.config?.oledConfig?.enabled ? chalk.green('✓ Enabled') : chalk.gray('✗ Disabled')}`),
  ].join('\n');

  console.log('\n' + boxen(summary, {
    padding: 1,
    margin: 1,
    borderStyle: 'round',
    borderColor: 'cyan',
  }));
}

/**
 * Non-interactive counterparts to the editor menus (`editKeysMenu`/`editMacrosMenu`/
 * `editCombosMenu`), so a script or an AI agent can change a keymap in one call
 * instead of driving the inquirer prompts.
 */

async function loadOrFail(name: string): Promise<Keymap | null> {
  if (!(await profileManager.exists(name))) {
    console.error(chalk.red(`Keymap "${name}" not found`));
    process.exitCode = 1;
    return null;
  }
  return profileManager.load(name);
}

async function saveOrReportErrors(keymap: Keymap): Promise<boolean> {
  const validation = validator.validate(keymap);
  if (!validation.valid) {
    console.error(chalk.red('Keymap is invalid:'));
    validation.errors.forEach((error) => console.error(chalk.red(`  • ${error}`)));
    process.exitCode = 1;
    return false;
  }
  await profileManager.save(keymap);
  return true;
}

export async function setKeyCommand(
  name: string,
  options: { layer?: string; pos?: string; code?: string }
): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const layerIndex = Number(options.layer ?? 0);
  const pos = Number(options.pos);
  const code = (options.code || '').trim();

  if (!Number.isInteger(layerIndex) || layerIndex < 0 || layerIndex >= keymap.layers.length) {
    console.error(chalk.red(`Invalid --layer (expected 0-${keymap.layers.length - 1})`));
    process.exitCode = 1;
    return;
  }
  if (!Number.isInteger(pos) || pos < 0 || pos > 41) {
    console.error(chalk.red('Invalid --pos (expected 0-41)'));
    process.exitCode = 1;
    return;
  }
  if (!isValidKeycode(code)) {
    console.error(chalk.red(`Invalid --code "${code}"`));
    process.exitCode = 1;
    return;
  }

  setFlatKey(keymap.layers[layerIndex], pos, code);
  if (await saveOrReportErrors(keymap)) {
    console.log(chalk.green(`✓ ${name}: layer ${layerIndex} position ${pos} set to ${code}`));
  }
}

export async function macroAddCommand(
  name: string,
  options: { id?: string; name?: string; text?: string; tap?: string }
): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  if (!options.id) {
    console.error(chalk.red('--id is required'));
    process.exitCode = 1;
    return;
  }
  if (!options.text && !options.tap) {
    console.error(chalk.red('Provide either --text or --tap'));
    process.exitCode = 1;
    return;
  }

  const macro: MacroDefinition = options.text
    ? { id: options.id, name: options.name || options.id, type: 'text', text: options.text }
    : {
        id: options.id,
        name: options.name || options.id,
        type: 'tap-sequence',
        sequence: (options.tap || '').split(/\s+/).filter(Boolean),
      };

  keymap.macros = [...(keymap.macros || []).filter((m) => m.id !== macro.id), macro];
  if (await saveOrReportErrors(keymap)) {
    console.log(chalk.green(`✓ ${name}: macro "${macro.id}" saved`));
  }
}

export async function macroListCommand(name: string, options: { json?: boolean }): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const macros = keymap.macros || [];
  if (options.json) {
    console.log(JSON.stringify(macros, null, 2));
    return;
  }

  if (macros.length === 0) {
    console.log(chalk.gray('No macros defined.'));
    return;
  }
  macros.forEach((m) => {
    const preview = m.type === 'text' ? m.text : (m.sequence || []).join(' ');
    console.log(chalk.white(`${m.id}: ${m.name} [${m.type}] → ${preview}`));
  });
}

export async function macroRemoveCommand(name: string, id: string): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const before = (keymap.macros || []).length;
  keymap.macros = (keymap.macros || []).filter((m) => m.id !== id);
  if (keymap.macros.length === before) {
    console.error(chalk.red(`Macro "${id}" not found`));
    process.exitCode = 1;
    return;
  }

  if (await saveOrReportErrors(keymap)) {
    console.log(chalk.green(`✓ ${name}: macro "${id}" removed`));
  }
}

export async function comboAddCommand(
  name: string,
  options: { name?: string; keys?: string; output?: string; term?: string }
): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const keys = (options.keys || '').split(',').map((k) => k.trim()).filter(Boolean);
  const output = (options.output || '').trim();

  if (keys.length < 2) {
    console.error(chalk.red('--keys must list at least 2 comma-separated keycodes'));
    process.exitCode = 1;
    return;
  }
  if (!output) {
    console.error(chalk.red('--output is required'));
    process.exitCode = 1;
    return;
  }

  const combo: ComboDefinition = {
    name: options.name || keys.join('+'),
    keys,
    output,
    ...(options.term ? { term: Number(options.term) } : {}),
  };

  keymap.combos = [...(keymap.combos || []), combo];
  if (await saveOrReportErrors(keymap)) {
    console.log(chalk.green(`✓ ${name}: combo "${combo.name}" added`));
  }
}

export async function comboListCommand(name: string, options: { json?: boolean }): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const combos = keymap.combos || [];
  if (options.json) {
    console.log(JSON.stringify(combos, null, 2));
    return;
  }

  if (combos.length === 0) {
    console.log(chalk.gray('No combos defined.'));
    return;
  }
  combos.forEach((c, i) => {
    console.log(chalk.white(`${i}: ${c.name} [${c.keys.join(' + ')}] → ${c.output}`));
  });
}

export async function comboRemoveCommand(name: string, index: string): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const i = Number(index);
  const combos = keymap.combos || [];
  if (!Number.isInteger(i) || i < 0 || i >= combos.length) {
    console.error(chalk.red(`Invalid combo index "${index}" (expected 0-${combos.length - 1})`));
    process.exitCode = 1;
    return;
  }

  const removed = combos[i];
  keymap.combos = combos.filter((_, idx) => idx !== i);
  if (await saveOrReportErrors(keymap)) {
    console.log(chalk.green(`✓ ${name}: combo "${removed.name}" removed`));
  }
}

/**
 * Resolve a "mode" name for `keymap compose`: an existing profile first, falling
 * back to a template so modes can be composed directly without a `keymap create` step.
 */
async function resolveModeSource(label: string): Promise<Keymap> {
  if (await profileManager.exists(label)) {
    return profileManager.load(label);
  }

  const templatePath = path.join(process.cwd(), 'templates', `${label}.json`);
  try {
    const data = await fs.readFile(templatePath, 'utf-8');
    return JSON.parse(data);
  } catch {
    throw new Error(`Mode "${label}" not found as a profile or a template`);
  }
}

/**
 * Combine several modes (profiles or templates) into a single keymap: all their
 * layers concatenated, plus a mode-selector layer reachable from every mode's Base
 * layer (hold the thumb key that used to be at --key-pos, tap 1/2/3... to jump).
 * No reflash needed to switch modes once this composed keymap is installed.
 */
export async function composeKeymapCommand(
  name: string,
  options: { modes?: string; keyPos?: string; liveSwitch?: boolean }
): Promise<void> {
  const labels = (options.modes || '').split(',').map((l) => l.trim()).filter(Boolean);
  if (labels.length === 0) {
    console.error(chalk.red('--modes is required, e.g. --modes fullstack,designer,pixel-art'));
    process.exitCode = 1;
    return;
  }

  const selectorKeyPos = options.keyPos !== undefined ? Number(options.keyPos) : undefined;
  if (selectorKeyPos !== undefined && (!Number.isInteger(selectorKeyPos) || selectorKeyPos < 0 || selectorKeyPos > 41)) {
    console.error(chalk.red('--key-pos must be a number between 0 and 41'));
    process.exitCode = 1;
    return;
  }

  try {
    const sources = await Promise.all(
      labels.map(async (label) => ({ label, keymap: await resolveModeSource(label) }))
    );

    const liveSwitch = options.liveSwitch !== false;
    const { keymap, modeStarts, selectorLayerIndex, overwrittenKeys } = composeKeymaps(name, sources, {
      selectorKeyPos,
      liveSwitch,
    });

    const validation = validator.validate(keymap);
    if (!validation.valid) {
      console.error(chalk.red('Composed keymap is invalid:'));
      validation.errors.forEach((error) => console.error(chalk.red(`  • ${error}`)));
      process.exitCode = 1;
      return;
    }

    await profileManager.save(keymap);

    console.log(chalk.green(`✓ ${name}: ${labels.length} modos combinados en ${keymap.layers.length} capas`));
    sources.forEach(({ label }, i) => {
      const start = modeStarts[i];
      const end = (modeStarts[i + 1] ?? selectorLayerIndex) - 1;
      const range = start === end ? `capa ${start}` : `capas ${start}-${end}`;
      console.log(chalk.gray(`  ${i + 1}. ${label} (${range}) → hold + ${i + 1} para activar`));
    });
    console.log(chalk.gray(`  Selector de modos: capa ${selectorLayerIndex}`));
    overwrittenKeys.forEach(({ label, layerIndex, pos, previousCode }) => {
      console.log(chalk.yellow(`  ⚠ ${label} (capa ${layerIndex}): posición ${pos} pasó de "${previousCode}" a activar el selector`));
    });
    if (liveSwitch) {
      console.log(chalk.gray(`  ✓ Live-switch habilitado (RAW_ENABLE): "corne keymap switch-mode ${name} <modo>" además de la tecla`));
    }
  } catch (error) {
    console.error(chalk.red((error as Error).message));
    process.exitCode = 1;
  }
}

/**
 * Switch a composed keymap's active mode from the terminal, over Raw HID, without
 * touching the keyboard or reflashing. `<mode>` is either a label from the profile's
 * `config.composedModes` (set by `keymap compose`) or a raw layer number.
 */
export async function switchModeCommand(name: string, mode: string): Promise<void> {
  const keymap = await loadOrFail(name);
  if (!keymap) return;

  const modes = keymap.config?.composedModes ?? [];
  const byLabel = modes.find((m) => m.label.toLowerCase() === mode.toLowerCase());
  const layer = byLabel ? byLabel.layer : Number(mode);

  if (!Number.isInteger(layer) || layer < 0) {
    const known = modes.map((m) => m.label).join(', ') || '(ninguno registrado)';
    console.error(chalk.red(`Modo "${mode}" no reconocido. Modos disponibles: ${known}. También se acepta un número de capa.`));
    process.exitCode = 1;
    return;
  }

  const result = switchLayer(layer);
  if (result.ok) {
    console.log(chalk.green(`✓ ${result.message}`));
  } else {
    console.error(chalk.red(`✗ ${result.message}`));
    process.exitCode = 1;
  }
}

/**
 * Register keymap commands
 */
export function registerKeymapCommands(program: Command): void {
  const keymap = program
    .command('keymap')
    .description('Manage keyboard keymaps and profiles');

  keymap
    .command('create <name>')
    .description('Create a new keymap from template')
    .option('-t, --template <template>', 'Template to use (qwerty, colemak)', 'qwerty')
    .action(createKeymapCommand);

  keymap
    .command('list')
    .alias('ls')
    .description('List all saved keymaps')
    .action(listKeymapsCommand);

  keymap
    .command('edit <name>')
    .description('Edit an existing keymap')
    .action(editKeymapCommand);

  keymap
    .command('show <name>')
    .alias('info')
    .description('Show keymap details')
    .option('--json', 'Print the raw keymap JSON (no colors/spinners) for scripts and agents')
    .action(showKeymapCommand);

  keymap
    .command('delete <name>')
    .alias('rm')
    .description('Delete a keymap')
    .action(deleteKeymapCommand);

  keymap
    .command('install <name>')
    .description('Install keymap to QMK and flash to keyboard')
    .option('-k, --keyboard <name>', 'Keyboard name (crkbd, lily58, etc.)', 'crkbd')
    .option('--no-flash', 'Only compile, do not flash')
    .option('-y, --yes', 'Auto-confirm all prompts')
    .option('--rp2040', '[DEPRECATED: use --converter] Compile for RP2040 (auto-detects converter)')
    .option('-c, --converter <name>', 'QMK converter (rp2040_ce, promicro_rp2040). Auto-detects when --rp2040 is set')
    .option('--via', 'Enable VIA support for dynamic keymap configuration')
    .action(installKeymapCommand);

  keymap
    .command('preview <name>')
    .description('Show visual preview of keymap layout')
    .option('-l, --layer <number>', 'Layer to preview (0, 1, 2...)', '0')
    .action(previewKeymapCommand);

  keymap
    .command('flash')
    .description('Copy latest UF2 to keyboard in bootloader mode')
    .option('-k, --keyboard <name>', 'Keyboard name', 'crkbd')
    .action(flashKeymapCommand);

  keymap
    .command('set-key <name>')
    .description('Set a single key non-interactively (agent/script friendly)')
    .requiredOption('-p, --pos <0-41>', 'Flat key position, see `keymap preview`')
    .requiredOption('-c, --code <keycode>', 'New keycode, e.g. KC_A, MO(1), MACRO(M0)')
    .option('-l, --layer <number>', 'Layer index', '0')
    .action(setKeyCommand);

  const macro = keymap.command('macro').description('Manage keymap macros');

  macro
    .command('add <name>')
    .description('Add or replace a macro')
    .requiredOption('--id <id>', 'Macro id, e.g. M0 (referenced as MACRO(M0) on a key)')
    .option('--name <name>', 'Human-readable macro name')
    .option('--text <text>', 'Text to send (SEND_STRING)')
    .option('--tap <keycodes>', 'Space-separated keycodes to tap in sequence')
    .action(macroAddCommand);

  macro
    .command('list <name>')
    .description('List macros defined in a keymap')
    .option('--json', 'Print raw JSON')
    .action(macroListCommand);

  macro
    .command('remove <name> <id>')
    .description('Remove a macro by id')
    .action(macroRemoveCommand);

  const combo = keymap.command('combo').description('Manage keymap combos');

  combo
    .command('add <name>')
    .description('Add a combo (N keys pressed together -> one keycode)')
    .requiredOption('--keys <keycodes>', 'Comma-separated keycodes that must be held together')
    .requiredOption('--output <keycode>', 'Resulting keycode')
    .option('--name <name>', 'Human-readable combo name')
    .option('--term <ms>', 'COMBO_TERM override in ms')
    .action(comboAddCommand);

  combo
    .command('list <name>')
    .description('List combos defined in a keymap')
    .option('--json', 'Print raw JSON')
    .action(comboListCommand);

  combo
    .command('remove <name> <index>')
    .description('Remove a combo by its list index')
    .action(comboRemoveCommand);

  keymap
    .command('compose <name>')
    .description('Combine several modes (profiles or templates) into one keymap with a mode-selector layer, no reflash needed to switch')
    .requiredOption('-m, --modes <list>', 'Comma-separated profile/template names, in order, e.g. fullstack,designer,pixel-art')
    .option('-k, --key-pos <0-41>', 'Thumb position that opens the mode selector on each mode\'s Base layer (default 36)')
    .option('--no-live-switch', 'Do not enable Raw HID (RAW_ENABLE) for `keymap switch-mode`; mode switching stays keyboard-only')
    .action(composeKeymapCommand);

  keymap
    .command('switch-mode <name> <mode>')
    .description('Switch a composed keymap\'s active mode from the terminal over Raw HID, without touching the keyboard or reflashing')
    .action(switchModeCommand);
}

async function flashKeymapCommand(options: { keyboard?: string }): Promise<void> {
  const keyboard = options.keyboard || 'crkbd';
  const spinner = ora('Searching for UF2 file...').start();

  console.log(chalk.cyan('\n🔍 Diagnostics:'));
  let bootVolume: string | null = await detectUf2Volume();

  if (bootVolume) {
    console.log(chalk.green(`  ✓ Bootloader volume detected: ${bootVolume}`));
  } else {
    console.log(chalk.yellow('  ⚠ No bootloader volume found'));
  }

  try {
    const qmkHome = await findQmkHome();
    if (!qmkHome) {
      spinner.fail(chalk.red('QMK not found'));
      return;
    }

    const uf2Path = await findUf2File(qmkHome, '', keyboard);
    if (!uf2Path) {
      spinner.fail(chalk.red('No UF2 file found. Compile a keymap first.'));
      return;
    }

    spinner.succeed(chalk.green(`Found: ${path.basename(uf2Path)}`));

    if (!bootVolume) {
      console.log(chalk.yellow('\n⚠ Keyboard not in bootloader mode.'));
      console.log(chalk.cyan('  To enter bootloader:'));
      console.log(chalk.gray('    1. Disconnect USB'));
      console.log(chalk.gray('    2. Hold BOOT button (or closest to USB)'));
      console.log(chalk.gray('    3. Connect USB while holding BOOT'));
      console.log(chalk.gray('    4. Wait for RPI-RP2 volume to appear'));
      bootVolume = await detectUf2Volume();
    }

    if (!bootVolume) {
      spinner.fail(chalk.red('Bootloader volume not found'));
      console.log(chalk.red('\n❌ Troubleshooting:'));
      console.log(chalk.gray('  - Check USB cable is connected'));
      console.log(chalk.gray('  - Try a different USB port'));
      console.log(chalk.gray('  - Check if BOOT button is working'));
      console.log(chalk.gray('  - Verify PCB has valid RP2040 firmware'));
      return;
    }

    await fs.copyFile(uf2Path, path.join(bootVolume, path.basename(uf2Path)));
    spinner.succeed(chalk.green(`✓ Flashed: ${path.basename(uf2Path)}`));
    console.log(chalk.cyan('\n🔄 Waiting for keyboard to reconnect...'));

    await new Promise(resolve => setTimeout(resolve, 3000));

    console.log(chalk.green('\n✅ Flash complete!'));
    console.log(chalk.cyan('\nIf keyboard does not work:'));
    console.log(chalk.gray('  - Check if detected in System Preferences > Keyboard'));
    console.log(chalk.gray('  - Try via.app or remap.io to detect'));

  } catch (error) {
    spinner.fail(chalk.red('Flash failed'));
    console.error(chalk.red((error as Error).message));
  }
}

async function previewKeymapCommand(name: string, options: { layer?: string }): Promise<void> {
  const layerIndex = parseInt(options.layer || '0', 10);

  try {
    const keymap = await profileManager.load(name);
    const keyboardInfo = keymap.keyboard;

    console.log(chalk.cyan.bold(`\n🎹 Keymap Preview: ${keymap.name}\n`));

    if (keyboardInfo) {
      console.log(chalk.gray(`  Keyboard: ${keyboardInfo.name} | Keys: ${keyboardInfo.keys} | Layout: ${keyboardInfo.layout}`));
    }

    if (layerIndex >= keymap.layers.length) {
      console.log(chalk.red(`  Layer ${layerIndex} not found (max: ${keymap.layers.length - 1})`));
      return;
    }

    const layer = keymap.layers[layerIndex];
    console.log(chalk.yellow(`\n  Layer ${layerIndex}: ${layer.name}\n`));

    console.log(renderLayerShape(layer, { format: (label) => chalk.white(label) }));

    if (keymap.layers.length > 1) {
      console.log(chalk.cyan('\n  Other layers:'));
      keymap.layers.forEach((l, i) => {
        if (i !== layerIndex) {
          console.log(chalk.gray(`    ${i}: ${l.name} (${l.keys.flat().length} keys)`));
        }
      });
    }

    console.log(chalk.gray('\n  Use: keymap preview <name> --layer <n> to see other layers'));

  } catch (error) {
    console.log(chalk.red(`  Error: ${(error as Error).message}`));
  }
}

const KNOWN_CONVERTERS: ConverterType[] = ['promicro_rp2040', 'rp2040_ce'];

function resolveConverters(rp2040Flag?: boolean, converterArg?: string): ConverterType[] {
  if (converterArg) return [converterArg as ConverterType];
  if (rp2040Flag) return KNOWN_CONVERTERS;
  return [];
}

async function resolveViaConfig(keymap: Keymap, flagOverridden: boolean, autoYes?: boolean): Promise<boolean> {
  if (flagOverridden) return true;
  if (keymap.config?.via?.enabled === true) return true;
  if (keymap.config?.via?.enabled === false) return false;
  if (autoYes) return false;

  const { enableVia } = await inquirer.prompt([{
    type: 'confirm',
    name: 'enableVia',
    message: chalk.cyan('Enable VIA support? (caniusevia.com - edit keys without reflashing)'),
    default: false,
  }]);

  return enableVia;
}

async function findUf2File(qmkHome: string, keymapName: string, keyboard: string): Promise<string | null> {
  const files = await fs.readdir(qmkHome);
  const uf2Files = files
    .filter(f => f.endsWith('.uf2') && f.includes(keymapName))
    .map(f => path.join(qmkHome, f));

  if (uf2Files.length === 0) return null;

  return uf2Files.sort((a, b) => fsp.statSync(b).mtime.getTime() - fsp.statSync(a).mtime.getTime())[0];
}

async function installKeymapCommand(name: string, options: {
  keyboard?: string;
  flash?: boolean;
  yes?: boolean;
  rp2040?: boolean;
  converter?: string;
  via?: boolean;
}): Promise<void> {
  const spinner = ora('Loading keymap...').start();
  const keyboard = options.keyboard || 'crkbd';
  const doFlash = options.flash !== false;
  const isVia = options.via === true;
  const converters = resolveConverters(options.rp2040, options.converter);

  try {
    const exists = await profileManager.exists(name);
    if (!exists) {
      spinner.fail(chalk.red(`Keymap "${name}" not found`));
      return;
    }

    const keymap = await profileManager.load(name);
    const layoutMacro = keymap.config?.layoutMacro || getDefaultLayoutMacro(keyboard);
    spinner.succeed(chalk.green(`Loaded keymap "${name}"`));

    console.log(chalk.gray(`  Layout: ${layoutMacro}`));

    const qmkHome = await findQmkHome();
    if (!qmkHome) {
      console.log(chalk.red('✗ QMK not found'));
      console.log(chalk.cyan('Please install QMK first:'));
      console.log(chalk.gray('  npm run start -- system:macos-setup --yes'));
      return;
    }

    const keymapDir = path.join(qmkHome, 'keyboards', keyboard, 'keymaps', name);
    await fs.mkdir(keymapDir, { recursive: true });

    const code = keymapGenerator.generate(keymap, { keyboard });
    const keymapPath = path.join(keymapDir, 'keymap.c');
    await fs.writeFile(keymapPath, code);

    console.log(chalk.green(`✓ Keymap copied to ${keymapPath}`));

    const viaEnabled = await resolveViaConfig(keymap, isVia, options.yes);
    const rulesMkLines: string[] = [];
    if (viaEnabled) {
      rulesMkLines.push('VIA_ENABLE = yes', 'LTO_ENABLE = yes', 'VIA_INSECURE = yes');
    }
    rulesMkLines.push(...keymapGenerator.getRequiredRulesMk(keymap));

    if (rulesMkLines.length > 0) {
      const rulesPath = path.join(keymapDir, 'rules.mk');
      await fs.writeFile(rulesPath, rulesMkLines.join('\n') + '\n');

      if (viaEnabled) {
        console.log(chalk.green(`✓ VIA enabled (caniusevia.com): rules.mk`));
      }
      if (keymap.combos && keymap.combos.length > 0) {
        console.log(chalk.green(`✓ Combos enabled (${keymap.combos.length}): rules.mk`));
      }
    }

    const configH = keymapGenerator.getConfigH(keymap);
    if (configH) {
      await fs.writeFile(path.join(keymapDir, 'config.h'), configH);
      console.log(chalk.green('✓ config.h written (tapping term / home row mod tuning)'));
    }

    const compileCmd = ['qmk', 'compile', '-kb', keyboard, '-km', name];
    if (converters.length > 0) {
      compileCmd.push('-e', `CONVERT_TO=${converters[0]}`);
    }

    if (!doFlash) {
      console.log(chalk.gray('\nTo compile and flash, run:'));
      console.log(chalk.cyan(compileCmd.join(' ')));
      return;
    }

    const hasQmk = await checkCommandExists('qmk');
    if (!hasQmk) {
      console.log(chalk.yellow('⚠ QMK CLI not found. Install with:'));
      console.log(chalk.cyan('  pip install qmk'));
      return;
    }

    console.log(chalk.cyan('\n📦 Compiling firmware...'));
    if (converters.length > 0) {
      console.log(chalk.gray(`  Converter: ${converters[0]}`));
    }
    if (viaEnabled) {
      console.log(chalk.gray('  VIA: enabled'));
    }
    await runCommand('qmk', compileCmd.slice(1));
    console.log(chalk.green('✓ Compilation successful!'));

    if (converters.length > 0) {
      console.log(chalk.cyan('\n🔍 Searching for UF2 firmware...'));
      let uf2Path = await findUf2File(qmkHome, name, keyboard);

      if (!uf2Path && converters.length > 1) {
        console.log(chalk.yellow(`  No UF2 found with ${converters[0]}, trying ${converters[1]}...`));
        const fallbackArgs = ['compile', '-kb', keyboard, '-km', name, '-e', `CONVERT_TO=${converters[1]}`];
        await runCommand('qmk', fallbackArgs);
        uf2Path = await findUf2File(qmkHome, name, keyboard);
      }

      if (!uf2Path) {
        console.log(chalk.red('\n✗ UF2 firmware not found in QMK directory'));
        console.log(chalk.gray('  Expected file matching: *' + name + '*.uf2'));
        return;
      }

      const vol = await detectUf2Volume();
      if (!vol) {
        console.log(chalk.red('\n✗ Bootloader volume not found. Firmware compiled at:'));
        console.log(chalk.cyan(`  ${uf2Path}`));
        console.log(chalk.gray('\nCopy manually to keyboard bootloader volume (RPI-RP2).'));
        return;
      }

      console.log(chalk.cyan(`  Volume: ${vol}`));
      await fs.copyFile(uf2Path, path.join(vol, path.basename(uf2Path)));
      console.log(chalk.green(`\n✓ Flashed: ${path.basename(uf2Path)}`));
      console.log(chalk.cyan('\n🔄 Keyboard will reconnect in 3 seconds...'));
      return;
    }

    const { waitBootloader } = await inquirer.prompt([{
      type: 'confirm',
      name: 'waitBootloader',
      message: chalk.yellow('Put your keyboard in bootloader mode and press Enter to flash'),
      default: true,
    }]);

    if (waitBootloader) {
      console.log(chalk.cyan('\n🔥 Flashing firmware...'));
      await runCommand('qmk', ['flash', '-kb', keyboard, '-km', name]);
      console.log(chalk.green('✓ Flash successful!'));
    }

  } catch (error) {
    spinner.fail(chalk.red('Installation failed'));
    console.error(chalk.red((error as Error).message));
  }
}

async function detectUf2Volume(): Promise<string | null> {
  const found = await findBootloaderVolume();
  if (found) return found;

  console.log(chalk.yellow('\n⚠ Put keyboard in bootloader mode (double-tap RESET) and press Enter...'));
  await inquirer.prompt([{ type: 'input', name: 'wait', message: 'Press Enter when ready...' }]);

  return findBootloaderVolume();
}

async function findQmkHome(): Promise<string | null> {
  const homedir = process.env.HOME || process.env.USERPROFILE || '';
  const candidates = [
    process.env.QMK_HOME,
    path.join(homedir, 'qmk_firmware'),
    path.join(homedir, '.qmk'),
    path.join(homedir, 'qmk'),
    '/usr/local/qmk_firmware',
  ].filter(Boolean);

  for (const p of candidates) {
    try {
      await fs.access(p!);
      return p!;
    } catch {}
  }
  return null;
}

async function checkCommandExists(cmd: string): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn(cmd, ['--version'], { stdio: 'ignore' });
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
}

function runCommand(cmd: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { stdio: 'inherit' });
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
    proc.on('error', reject);
  });
}
