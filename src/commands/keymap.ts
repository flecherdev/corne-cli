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
import { ProfileManager, KeymapValidator, keymapGenerator, getDefaultLayoutMacro } from '../core/keymap';
import type { Keymap, OLEDConfig, ConverterType } from '../types';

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

    // Load template
    const template = options.template || 'qwerty';
    const templatePath = path.join(process.cwd(), 'templates', `${template}.json`);

    try {
      const templateData = await fs.readFile(templatePath, 'utf-8');
      const keymap: Keymap = JSON.parse(templateData);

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
      const templates = await fs.readdir(path.join(process.cwd(), 'templates'));
      templates
        .filter((t) => t.endsWith('.json'))
        .forEach((t) => console.log(chalk.cyan(`  • ${t.replace('.json', '')}`)));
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
            { name: '🖥️  OLED Displays', value: 'oled' },
            { name: '📝  Description', value: 'description' },
            { name: '⚙️  Advanced Settings', value: 'settings' },
            { name: '💾  Save & Exit', value: 'save' },
            { name: '🚫  Cancel', value: 'cancel' },
          ],
        },
      ]);

      switch (action) {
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
 * Show keymap information
 */
export async function showKeymapCommand(name: string): Promise<void> {
  try {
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

    const rows = layer.keys;

    const keyWidth = 8;
    const gap = 2;

    console.log(chalk.gray('    ┌' + '─'.repeat(12) + '┬'.repeat(5) + '┐'.padStart(38) + '┌' + '─'.repeat(12) + '┬'.repeat(5) + '┐'));

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      let leftRow = '';
      let rightRow = '';

      if (r < 3) {
        const left = row.slice(0, 6);
        const right = row.slice(6, 12);

        leftRow = left.map(k => {
          const short = k.replace('KC_', '').substring(0, 6);
          return short.padEnd(keyWidth);
        }).join(' '.repeat(gap));

        rightRow = right.map(k => {
          const short = k.replace('KC_', '').substring(0, 6);
          return short.padEnd(keyWidth);
        }).join(' '.repeat(gap));
      } else {
        const thumbs = row;
        const left = thumbs.slice(0, 3);
        const right = thumbs.slice(3, 6);

        leftRow = left.map(k => {
          const short = k.replace('KC_', '').replace(/\(.*\)/, '').substring(0, 6);
          return short.padEnd(keyWidth);
        }).join(' '.repeat(gap));

        rightRow = right.map(k => {
          const short = k.replace('KC_', '').replace(/\(.*\)/, '').substring(0, 6);
          return short.padEnd(keyWidth);
        }).join(' '.repeat(gap));
      }

      const rowNum = (r + 1).toString().padStart(2);
      console.log(`  ${chalk.gray(rowNum)} │ ${chalk.white(leftRow)} │ ${chalk.gray('').padStart(10)} │ ${chalk.white(rightRow)} │`);
    }

    console.log(chalk.gray('    └' + '─'.repeat(12) + '┴'.repeat(5) + '┘'.padStart(38) + '└' + '─'.repeat(12) + '┴'.repeat(5) + '┘'));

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
    if (viaEnabled) {
      const rulesMk = [
        'VIA_ENABLE = yes',
        'LTO_ENABLE = yes',
        'VIA_INSECURE = yes',
        '',
      ].join('\n');
      const rulesPath = path.join(keymapDir, 'rules.mk');
      await fs.writeFile(rulesPath, rulesMk);

      console.log(chalk.green(`✓ VIA enabled (caniusevia.com): rules.mk`));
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
  const volumes = ['/Volumes/RPI-RP2', '/Volumes/RPI-RP2 (1)', '/Volumes/UF2', '/Volumes/dpi-rp2'];

  for (const vol of volumes) {
    try { await fs.access(vol); return vol; }
    catch { /* continue */ }
  }

  console.log(chalk.yellow('\n⚠ Put keyboard in bootloader mode (double-tap RESET) and press Enter...'));
  await inquirer.prompt([{ type: 'input', name: 'wait', message: 'Press Enter when ready...' }]);

  for (const vol of volumes) {
    try { await fs.access(vol); return vol; }
    catch { /* continue */ }
  }

  return null;
}

async function findQmkHome(): Promise<string | null> {
  const candidates = [
    process.env.QMK_HOME,
    path.join(process.env.HOME || '', 'qmk_firmware'),
    path.join(process.env.HOME || '', '.qmk'),
    path.join(process.env.HOME || '', 'qmk'),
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
