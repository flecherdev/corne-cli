import fs from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';
import { FakeKeyboard, plugIn } from '../../mocks/via-keyboard.mock';

jest.mock('node-hid', () => jest.requireActual('../../mocks/via-keyboard.mock').nodeHidMock());

const mockBuild = jest.fn();
const mockFlash = jest.fn();
jest.mock('../../../src/core/firmware', () => ({
  ...jest.requireActual('../../../src/core/firmware'),
  buildFirmware: (...args: unknown[]) => mockBuild(...args),
  flashUf2: (...args: unknown[]) => mockFlash(...args),
}));

import { ProfileManager } from '../../../src/core/keymap';
import { RunningServer, startServer } from '../../../src/server';

interface Response {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: any;
}

describe('local API', () => {
  let dir: string;
  let server: RunningServer;

  /** node:http instead of fetch, which does not allow faking Host and Origin. */
  const call = (method: string, url: string, body?: unknown, headers: http.OutgoingHttpHeaders = {}): Promise<Response> =>
    new Promise((resolve, reject) => {
      const payload = body === undefined ? undefined : JSON.stringify(body);
      const request = http.request(
        `${server.url}${url}`,
        { method, headers: { ...(payload ? { 'content-type': 'application/json' } : {}), ...headers } },
        (response) => {
          let text = '';
          response.on('data', (chunk) => (text += chunk));
          response.on('end', () => {
            const isJson = response.headers['content-type']?.includes('json');
            resolve({ status: response.statusCode ?? 0, headers: response.headers, body: isJson ? JSON.parse(text) : text });
          });
        }
      );
      request.on('error', reject);
      request.end(payload);
    });

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'corne-api-'));
    await fs.mkdir(path.join(dir, 'web'));
    await fs.writeFile(path.join(dir, 'web/index.html'), '<h1>web</h1>');
    await fs.writeFile(path.join(dir, 'secret.txt'), 'secret');
    server = await startServer({
      version: 'test',
      port: 0,
      profiles: new ProfileManager(path.join(dir, 'profiles')),
      webRoot: path.join(dir, 'web'),
    });
    plugIn(null);
    mockBuild.mockReset();
    mockFlash.mockReset();
  });

  afterEach(async () => {
    await server.close();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('previews an OLED screen', async () => {
    const preview = await call('POST', '/api/oled/preview', { display: { type: 'layer' }, layerNames: ['Base', 'Nav'] });
    expect(preview).toMatchObject({ status: 200, body: { width: 128, height: 32 } });
    expect(preview.body.frames).toHaveLength(2);

    const broken = await call('POST', '/api/oled/preview', { display: { type: 'image', frames: ['AAAA'] } });
    expect(broken).toMatchObject({ status: 422, body: { error: { code: 'INVALID_DISPLAY' } } });
  });

  describe('access control', () => {
    it('lets the web UI in and rejects other sites', async () => {
      const allowed = await call('GET', '/api/health', undefined, { origin: 'http://localhost:4321' });
      const publicWeb = await call('GET', '/api/health', undefined, { origin: 'https://flecherdev.github.io' });
      expect(publicWeb.headers['access-control-allow-origin']).toBe('https://flecherdev.github.io');
      expect(allowed.status).toBe(200);
      expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:4321');

      const denied = await call('POST', '/api/firmware/builds', { profile: 'x' }, { origin: 'https://evil.example' });
      expect(denied.status).toBe(403);
      expect(denied.headers['access-control-allow-origin']).toBeUndefined();
    });

    it('rejects a Host that is not local (DNS rebinding)', async () => {
      const { status, body } = await call('GET', '/api/profiles', undefined, { host: 'evil.example' });
      expect([status, body.error.code]).toEqual([403, 'FORBIDDEN_HOST']);
    });

    it('rejects bodies that a plain HTML form could send', async () => {
      expect((await call('POST', '/api/profiles', { name: 'x' }, { 'content-type': 'text/plain' })).status).toBe(415);
    });

    it('serves the web UI but nothing outside its folder', async () => {
      expect((await call('GET', '/')).body).toBe('<h1>web</h1>');
      expect((await call('GET', '/..%2fsecret.txt')).status).toBe(404);
      expect((await call('GET', '/..%5csecret.txt')).status).toBe(404);
    });
  });

  describe('profiles', () => {
    it('creates, edits, lists and deletes a profile', async () => {
      const created = await call('POST', '/api/profiles', { name: 'mio', template: 'dev' });
      expect(created.status).toBe(201);

      created.body.layers[0].keys[0][0] = 'KC_ESC';
      expect((await call('PUT', '/api/profiles/mio', created.body)).status).toBe(200);
      expect((await call('GET', '/api/profiles/mio')).body.layers[0].keys[0][0]).toBe('KC_ESC');
      expect((await call('GET', '/api/profiles')).body).toEqual([expect.objectContaining({ name: 'mio', layers: 4 })]);

      expect((await call('DELETE', '/api/profiles/mio')).status).toBe(204);
      expect((await call('GET', '/api/profiles/mio')).status).toBe(404);
    });

    it('does not overwrite an existing profile on create', async () => {
      await call('POST', '/api/profiles', { name: 'mio', template: 'dev' });
      expect((await call('POST', '/api/profiles', { name: 'mio', template: 'qwerty' })).status).toBe(409);
    });

    it.each(['../x', 'a/b', '', 'a\\b', '.oculto'])('rejects the name %p', async (name) => {
      expect((await call('POST', '/api/profiles', { name, template: 'dev' })).body.error.code).toBe('INVALID_NAME');
    });

    it('does not read files outside the profiles folder', async () => {
      expect((await call('GET', '/api/profiles/..%2Fsecret')).status).toBe(400);
    });

    it('explains what is wrong with a malformed keymap', async () => {
      const { body: keymap } = await call('POST', '/api/profiles', { name: 'mio', template: 'dev' });
      keymap.layers[0].keys[0].pop();
      const { status, body } = await call('PUT', '/api/profiles/mio', keymap);
      expect(status).toBe(422);
      expect(body.error.details.join()).toContain('/layers/0/keys/0');
    });
  });

  describe('keyboard', () => {
    it('reports none, then pushes and reads back', async () => {
      const { body: keymap } = await call('POST', '/api/profiles', { name: 'mio', template: 'dev' });
      expect((await call('PUT', '/api/keyboard/layers', keymap)).body.error.code).toBe('KEYBOARD_NOT_FOUND');

      plugIn(new FakeKeyboard());
      expect((await call('GET', '/api/keyboard')).body).toMatchObject({ connected: true, via: true });
      expect((await call('PUT', '/api/keyboard/layers', keymap)).status).toBe(200);
      const { body } = await call('GET', '/api/keyboard/layers?profile=mio');
      expect(body.layers[0]).toEqual(keymap.layers[0].keys);
    });
  });

  describe('firmware', () => {
    it('runs a build as a job, streams its log and flashes the result', async () => {
      await call('POST', '/api/profiles', { name: 'mio', template: 'dev' });
      let finish: (value: unknown) => void = () => undefined;
      mockBuild.mockImplementation((_keymap, _target, log) => {
        log('uno');
        log('dos');
        return new Promise((resolve) => (finish = resolve));
      });

      const started = await call('POST', '/api/firmware/builds', { profile: 'mio' });
      expect(started.status).toBe(202);
      const url = `/api/firmware/builds/${started.body.id}`;

      expect((await call('POST', '/api/firmware/builds', { profile: 'mio' })).body.error.code).toBe('JOB_RUNNING');
      expect((await call('POST', `${url}/flash`)).body.error.code).toBe('JOB_NOT_READY');

      finish({ uf2Path: '/qmk/mio.uf2' });
      const done = await call('GET', `${url}?from=1`);
      expect(done.body).toMatchObject({ state: 'succeeded', log: ['dos'], nextLine: 2 });

      mockFlash.mockResolvedValue({ volume: 'E:\\' });
      expect((await call('POST', `${url}/flash`)).status).toBe(200);
      expect(mockFlash).toHaveBeenCalledWith('/qmk/mio.uf2');
    });

    it('keeps the reason of a failed build', async () => {
      await call('POST', '/api/profiles', { name: 'mio', template: 'dev' });
      mockBuild.mockRejectedValue(new Error('sin qmk'));
      const { body } = await call('POST', '/api/firmware/builds', { profile: 'mio' });
      expect((await call('GET', `/api/firmware/builds/${body.id}`)).body).toMatchObject({ state: 'failed', error: 'sin qmk' });
    });
  });
});
