import http, { IncomingMessage, ServerResponse } from 'http';
import type { AddressInfo } from 'net';
import { FirmwareError } from '../core/firmware';
import { KeyboardError } from '../core/keyboard';
import { ProfileManager } from '../core/keymap';
import { applyCors, assertLocalRequest, HttpError, readJsonBody, Reply, sendJson } from './http';
import { createApiRouter } from './routes';
import { serveStatic } from './static';

export const DEFAULT_PORT = 4242;
/** The public corne-web, and Astro's dev and preview servers. */
export const DEFAULT_ORIGINS = ['https://flecherdev.github.io', 'http://localhost:4321', 'http://127.0.0.1:4321'];

export interface ServerOptions {
  version: string;
  port?: number;
  origins?: readonly string[];
  /** Folder with a built web UI to serve next to the API. */
  webRoot?: string;
  profiles?: ProfileManager;
}

export interface RunningServer {
  url: string;
  close(): Promise<void>;
}

function toHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  // The request was fine; the keyboard or the toolchain is not in the needed state.
  if (error instanceof KeyboardError || error instanceof FirmwareError) {
    return new HttpError(409, error.code, error.message);
  }
  return new HttpError(500, 'INTERNAL', error instanceof Error ? error.message : String(error));
}

export function startServer(options: ServerOptions): Promise<RunningServer> {
  const { version, port = DEFAULT_PORT, origins = DEFAULT_ORIGINS, webRoot, profiles = new ProfileManager() } = options;
  const router = createApiRouter({ profiles, version });
  const policy = { allowedOrigins: new Set(origins) };

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    applyCors(request, response, policy);
    assertLocalRequest(request, policy);

    const method = request.method ?? 'GET';
    if (method === 'OPTIONS') return sendJson(response, 204);

    const url = new URL(request.url ?? '/', 'http://localhost');
    if (webRoot !== undefined && method === 'GET' && !url.pathname.startsWith('/api/')) {
      return serveStatic(webRoot, url.pathname, response);
    }

    const { handler, params } = router.match(method, url.pathname);
    const body = await readJsonBody(request);
    const result = await handler({ params, query: url.searchParams, body });
    if (result instanceof Reply) sendJson(response, result.status, result.body);
    else sendJson(response, 200, result);
  };

  const server = http.createServer((request, response) => {
    handle(request, response).catch((error: unknown) => {
      const { status, code, message, details } = toHttpError(error);
      sendJson(response, status, { error: { code, message, ...(details ? { details } : {}) } });
    });
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const { port: actualPort } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${actualPort}`,
        close: () =>
          new Promise((done) => {
            server.close(() => done());
            server.closeAllConnections?.();
          }),
      });
    });
  });
}
