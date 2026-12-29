import { Command } from 'commander';
import chalk from 'chalk';
import path from 'path';
import { isQmkCliAvailable } from '../core/firmware';
import { assertLauncherSupported, installLauncher, readLauncherConfig, removeLauncher } from '../core/launcher';
import { DEFAULT_PORT } from '../server';
import { collectOrigin, serveCommand } from './serve';

/** Read by the server or by QMK MSYS itself. */
const QMK_VARIABLES = ['PATH', 'QMK_HOME', 'QMK_BIN', 'MSYSTEM'];

interface InstallOptions {
  origin: string[];
  atLogin?: boolean;
}

function fail(error: unknown): void {
  console.error(chalk.red(`✗ ${(error as Error).message}`));
  process.exitCode = 1;
}

/** Empty when `qmk` does not work here, so a useless PATH is not kept. */
async function qmkEnvironment(): Promise<Record<string, string>> {
  if (!(await isQmkCliAvailable())) return {};
  return Object.fromEntries(QMK_VARIABLES.flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
}

async function installCommand(options: InstallOptions): Promise<void> {
  try {
    assertLauncherSupported();
    const directory = process.cwd();
    const env = await qmkEnvironment();
    await installLauncher({ directory, origins: options.origin, env }, options.atLogin === true);

    console.log(chalk.green('✓ corne-web can now open corne-cli'));
    if (options.atLogin) console.log(chalk.green('✓ It will also start when you log in to Windows'));
    console.log(chalk.gray(`  Profiles: ${path.join(directory, 'profiles')}`));
    if (!env.PATH) {
      console.log(chalk.yellow('  qmk was not found, so it will not compile firmware.'));
      console.log(chalk.yellow('  To fix it, run this again from the QMK MSYS terminal.'));
    }
  } catch (error) {
    fail(error);
  }
}

async function removeCommand(): Promise<void> {
  try {
    await removeLauncher();
    console.log(chalk.green('✓ Launcher removed'));
  } catch (error) {
    fail(error);
  }
}

async function runCommand(version: string): Promise<void> {
  try {
    const config = await readLauncherConfig();
    if (!config) throw new Error('The launcher is not installed. Run `corne launcher install`.');

    const { PATH: qmkPath, ...env } = config.env;
    Object.assign(process.env, env);
    if (qmkPath) process.env.PATH = [qmkPath, process.env.PATH].join(path.delimiter);
    process.chdir(config.directory);
    if (await isAlreadyRunning()) return console.log('corne-cli is already running');
    await serveCommand(version, { port: DEFAULT_PORT, origin: config.origins });
  } catch (error) {
    fail(error);
  }
  if (process.exitCode) await waitForEnter();
}

async function isAlreadyRunning(): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${DEFAULT_PORT}/api/health`);
    return ((await response.json()) as { name?: string }).name === 'corne-cli';
  } catch {
    return false;
  }
}

/** Windows closes the window as soon as this ends, before anyone can read the error. */
async function waitForEnter(): Promise<void> {
  if (!process.stdin.isTTY) return;
  console.log('Press Enter to close');
  await new Promise((resolve) => process.stdin.once('data', resolve));
  process.stdin.pause();
}

export function registerLauncherCommand(program: Command, version: string): void {
  const launcher = program.command('launcher').description('Let corne-web open `corne serve` by itself (Windows)');

  launcher
    .command('install')
    .description('Register corne:// links. Run it from the folder that has your profiles')
    .option('--origin <url>', 'Extra website allowed to call the API (repeatable)', collectOrigin, [])
    .option('--at-login', 'Also start the server, minimized, when you log in to Windows')
    .action(installCommand);

  launcher.command('remove').description('Undo everything `install` did').action(removeCommand);

  launcher
    .command('run', { hidden: true })
    .allowExcessArguments()
    .action(() => runCommand(version));
}
