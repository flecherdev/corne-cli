// Minimal JSON-over-HTTP layer on top of node:http: routing, body parsing, error
// mapping, and the checks that keep other websites away from the local API.

import type { IncomingMessage, ServerResponse } from 'http';

const MAX_BODY_BYTES = 1024 * 1024;
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: string[]) {
    super(message);
    this.name = 'HttpError';
  }
}

export interface RouteContext {
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
}

/** Returned by handlers that need a status other than 200. */
export class Reply {
  constructor(readonly status: number, readonly body?: unknown) {}
}

/** Any other return value is sent as a 200 with that JSON body. */
export type RouteHandler = (context: RouteContext) => unknown;

interface Route {
  method: string;
  segments: string[];
  handler: RouteHandler;
}

export class Router {
  private readonly routes: Route[] = [];

  on(method: string, pattern: string, handler: RouteHandler): this {
    this.routes.push({ method, segments: pattern.split('/'), handler });
    return this;
  }

  match(method: string, pathname: string): { handler: RouteHandler; params: Record<string, string> } {
    const segments = pathname.split('/');
    let pathExists = false;
    for (const route of this.routes) {
      const params = matchSegments(route.segments, segments);
      if (!params) continue;
      pathExists = true;
      if (route.method === method) return { handler: route.handler, params };
    }
    throw pathExists
      ? new HttpError(405, 'METHOD_NOT_ALLOWED', `${method} no está permitido en ${pathname}`)
      : new HttpError(404, 'NOT_FOUND', `No existe ${pathname}`);
  }
}

function matchSegments(pattern: string[], actual: string[]): Record<string, string> | null {
  if (pattern.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i].startsWith(':')) {
      try {
        params[pattern[i].slice(1)] = decodeURIComponent(actual[i]);
      } catch {
        return null;
      }
    } else if (pattern[i] !== actual[i]) {
      return null;
    }
  }
  return params;
}

export interface OriginPolicy {
  allowedOrigins: ReadonlySet<string>;
}

/**
 * The API can flash firmware and binds to localhost, but any website open in the
 * user's browser can reach localhost too. Reject requests whose Origin is not ours
 * (cross-site calls) and whose Host is not local (DNS rebinding).
 */
export function assertLocalRequest(request: IncomingMessage, { allowedOrigins }: OriginPolicy): void {
  const host = request.headers.host ?? '';
  if (!LOCAL_HOSTS.has(host.replace(/:\d+$/, ''))) {
    throw new HttpError(403, 'FORBIDDEN_HOST', 'La API solo atiende pedidos a localhost.');
  }
  const { origin } = request.headers;
  if (origin !== undefined && origin !== `http://${host}` && !allowedOrigins.has(origin)) {
    throw new HttpError(403, 'FORBIDDEN_ORIGIN', `El origen ${origin} no está permitido. Agregalo con --origin.`);
  }
}

export function applyCors(request: IncomingMessage, response: ServerResponse, { allowedOrigins }: OriginPolicy): void {
  response.setHeader('Vary', 'Origin');
  const { origin } = request.headers;
  if (origin === undefined || !allowedOrigins.has(origin)) return;
  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  // Lets a page served over HTTPS call this local server in Chromium browsers.
  response.setHeader('Access-Control-Allow-Private-Network', 'true');
}

export async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'BODY_TOO_LARGE', 'El pedido supera 1 MB.');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return undefined;

  // Requiring JSON keeps HTML forms, which skip the CORS preflight, from posting here.
  if (!/^application\/json\b/i.test(request.headers['content-type'] ?? '')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'El cuerpo tiene que ser application/json.');
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf-8'));
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'El cuerpo no es JSON válido.');
  }
}

export function sendJson(response: ServerResponse, status: number, body?: unknown): void {
  response.statusCode = status;
  response.setHeader('Cache-Control', 'no-store');
  if (body === undefined) {
    response.end();
    return;
  }
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.end(JSON.stringify(body));
}
