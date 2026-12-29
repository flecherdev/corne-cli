#!/usr/bin/env node

import { Command, CommanderError } from 'commander';
import chalk from 'chalk';
import { readFileSync } from 'fs';
import { join } from 'path';
import { deviceInfoCommand, waitForBootloaderCommand } from './commands/device';
import { registerKeymapCommands } from './commands/keymap';
import { registerLauncherCommand } from './commands/launcher';
import { registerOLEDCommands } from './commands/oled';
import { registerServeCommand } from './commands/serve';
import { registerSetupCommand } from './commands/setup';
import { registerTemplateCommands } from './commands/templates';
import macosSetupCommand from './commands/macos';

const packageJson = JSON.parse(
  readFileSync(join(__dirname, '..', 'package.json'), 'utf-8')
);

const program = new Command();

program
  .name('corne-cli')
  .description('CLI tool for customizing Corne keyboards with QMK firmware')
  .version(packageJson.version);

program.addHelpText('after', `
Quick start:
  corne keymap install miclayout --rp2040 --via
  corne oled gif animation.gif --profile miclayout
`);

// Device commands
program
  .command('device:info')
  .alias('devices')
  .description('Show connected device information')
  .action(deviceInfoCommand);

program
  .command('device:wait')
  .description('Wait for bootloader to appear')
  .action(waitForBootloaderCommand);

// Module commands
registerKeymapCommands(program);
registerOLEDCommands(program);
registerSetupCommand(program);
registerTemplateCommands(program);
registerServeCommand(program, packageJson.version);
registerLauncherCommand(program, packageJson.version);

// macOS helper
program
  .command('system:macos-setup')
  .description('Check Homebrew and show macOS QMK setup instructions')
  .option('-y, --yes', 'Auto-confirm prompts')
  .action(async (opts) => {
    await macosSetupCommand(Boolean(opts.yes));
  });

// Error handling
program.exitOverride();

try {
  program.parse();
} catch (error) {
  // Commander already printed the message; --help and --version end up here with 0.
  if (error instanceof CommanderError) process.exit(error.exitCode);
  console.error(chalk.red(`\n✗ ${(error as Error).message}\n`));
  process.exit(1);
}
