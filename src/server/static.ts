// Serves an already-built web UI from disk, so one command is enough to use it.

import { createReadStream } from 'fs';
import fs from 'fs/promises';
import type { ServerResponse } from 'http';
import path from 'path';
import { HttpError } from './http';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export async function serveStatic(root: string, pathname: string, response: ServerResponse): Promise<void> {
  const notFound = new HttpError(404, 'NOT_FOUND', `No existe ${pathname}`);
  let relative: string;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    throw notFound;
  }
  if (relative.includes('\0')) throw notFound;
  if (relative.endsWith('/')) relative += 'index.html';

  const base = path.resolve(root);
  const filePath = path.resolve(base, `.${path.posix.normalize(`/${relative.replace(/\\/g, '/')}`)}`);
  if (!filePath.startsWith(base + path.sep)) throw notFound;

  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat?.isFile()) throw notFound;

  response.setHeader('Content-Type', CONTENT_TYPES[path.extname(filePath)] ?? 'application/octet-stream');
  response.setHeader('Content-Length', stat.size);
  createReadStream(filePath).on('error', () => response.destroy()).pipe(response);
}
