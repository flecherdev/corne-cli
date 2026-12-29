import { Command, InvalidArgumentError } from 'commander';
import chalk from 'chalk';
import fs from 'fs';
import path from 'path';
import { DEFAULT_ORIGINS, DEFAULT_PORT, startServer } from '../server';

const WEB_URL = 'https://flecherdev.github.io/corne-web/';
const WEB_REPO = 'https://github.com/flecherdev/corne-web';

interface ServeOptions {
  port: number;
  origin: string[];
  web?: string;
}

function parsePort(value: string): number {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new InvalidArgumentError('Expected a port between 0 and 65535.');
  }
  return port;
}

export function collectOrigin(value: string, previous: string[]): string[] {
  try {
    return [...previous, new URL(value).origin];
  } catch {
    throw new InvalidArgumentError('Expected a URL such as https://example.com.');
  }
}

export async function serveCommand(version: string, options: ServeOptions): Promise<void> {
  const webRoot = options.web && path.resolve(options.web);
  if (webRoot && !fs.existsSync(path.join(webRoot, 'index.html'))) {
    console.error(chalk.red(`✗ ${webRoot} has no index.html. Build the web UI first.`));
    process.exitCode = 1;
    return;
  }

  try {
    const { url } = await startServer({
      version,
      port: options.port,
      origins: [...DEFAULT_ORIGINS, ...options.origin],
      ...(webRoot ? { webRoot } : {}),
    });
    console.log(chalk.green(`✓ API: ${url}/api`));
    console.log(chalk.green(`✓ Web: ${webRoot ? url : WEB_URL}`));
    console.log(chalk.gray(`  Profiles: ${path.resolve('profiles')}`));
    console.log(chalk.gray('  Ctrl+C to stop'));
  } catch (error) {
    const { code, message } = error as NodeJS.ErrnoException;
    const reason = code === 'EADDRINUSE' ? `Port ${options.port} is in use. Try --port <n>.` : message;
    console.error(chalk.red(`✗ ${reason}`));
    process.exitCode = 1;
  }
}

export function registerServeCommand(program: Command, version: string): void {
  program
    .command('serve')
    .description('Expose profiles, live key editing and firmware builds as a local HTTP API (for corne-web)')
    .option('-p, --port <port>', 'Port to listen on, only reachable from this computer', parsePort, DEFAULT_PORT)
    .option('--origin <url>', 'Extra website allowed to call the API (repeatable)', collectOrigin, [])
    .option('--web <dir>', 'Also serve a built web UI from this folder, e.g. ../corne-web/dist')
    .addHelpText('after', `\nWeb UI: ${WEB_URL}\nSource: ${WEB_REPO}`)
    .action((options: ServeOptions) => serveCommand(version, options));
}
