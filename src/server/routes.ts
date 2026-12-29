// The CLI's functions as HTTP endpoints. Handlers only translate between HTTP and
// src/core; anything that decides something about keymaps belongs in core.
// Contract documented in docs/tecnica/API_LOCAL.md.

import type { Keymap } from '../types';
import { findBootloaderVolume } from '../core/bootloader/volume';
import {
  RP2040_CONVERTERS,
  BuildResult,
  buildFirmware,
  findQmkHome,
  flashUf2,
  isQmkCliAvailable,
} from '../core/firmware';
import { getKeyboardStatus, pushKeymapToKeyboard, readKeyboardLayers } from '../core/keyboard';
import {
  KEYCODE_CATALOG,
  ProfileManager,
  getCornePositions,
  isValidProfileName,
  keymapGenerator,
  keymapValidator,
  listBundledTemplates,
  loadBundledTemplate,
  previewScreen,
} from '../core/keymap';
import { HttpError, Reply, RouteContext, Router } from './http';
import { JobRunner } from './jobs';
import { parseKeymap, parsePreviewRequest } from './schema';

export interface ApiDependencies {
  profiles: ProfileManager;
  version: string;
}

export function createApiRouter({ profiles, version }: ApiDependencies): Router {
  const builds = new JobRunner<BuildResult>();

  const loadProfile = async (name: string): Promise<Keymap> => {
    if (!isValidProfileName(name)) throw new HttpError(400, 'INVALID_NAME', `Nombre de perfil inválido: "${name}"`);
    if (!(await profiles.exists(name))) throw new HttpError(404, 'PROFILE_NOT_FOUND', `No existe el perfil "${name}"`);
    return profiles.load(name);
  };

  return new Router()
    .on('GET', '/api/health', () => ({ name: 'corne-cli', version }))
    .on('GET', '/api/keycodes', () => KEYCODE_CATALOG)
    .on('GET', '/api/layout', () => getCornePositions())

    .on('GET', '/api/templates', async () => (await listBundledTemplates()).filter((t) => t.layerNames.length > 0))

    .on('GET', '/api/profiles', async () => {
      const names = await profiles.list();
      const summaries = await Promise.all(names.map((name) => profiles.getInfo(name).catch(() => null)));
      // One unreadable file must not hide the rest.
      return summaries.filter((summary) => summary !== null);
    })
    .on('POST', '/api/profiles', async ({ body }) => {
      const { name, template, keymap } = asObject(body);
      if (typeof name !== 'string' || !isValidProfileName(name)) {
        throw new HttpError(400, 'INVALID_NAME', 'Poné un nombre con letras, números, "-", "_", "." o espacios.');
      }
      if (await profiles.exists(name)) {
        throw new HttpError(409, 'PROFILE_EXISTS', `Ya existe un perfil "${name}"`);
      }
      const source = keymap === undefined ? await loadTemplate(template) : keymap;
      const created = requireValidKeymap({ ...asObject(source), name });
      await profiles.save(created);
      return new Reply(201, created);
    })
    .on('GET', '/api/profiles/:name', ({ params }) => loadProfile(params.name))
    .on('PUT', '/api/profiles/:name', async ({ params, body }) => {
      await loadProfile(params.name);
      const keymap = requireValidKeymap({ ...asObject(body), name: params.name });
      await profiles.save(keymap);
      return keymap;
    })
    .on('DELETE', '/api/profiles/:name', async ({ params }) => {
      await loadProfile(params.name);
      await profiles.delete(params.name);
      return new Reply(204);
    })

    .on('POST', '/api/keymap/validate', ({ body }) => {
      const parsed = parseKeymap(body);
      return 'errors' in parsed
        ? { valid: false, errors: parsed.errors, warnings: [] }
        : keymapValidator.validate(parsed.value);
    })
    .on('POST', '/api/keymap/source', ({ body }) => {
      const keymap = requireValidKeymap(body);
      return {
        'keymap.c': keymapGenerator.generate(keymap, { keyboard: 'crkbd' }),
        'rules.mk': keymapGenerator.getRequiredRulesMk(keymap).join('\n'),
        'config.h': keymapGenerator.getConfigH(keymap) ?? '',
      };
    })

    .on('POST', '/api/oled/preview', ({ body }) => {
      const parsed = parsePreviewRequest(body);
      if ('errors' in parsed) throw new HttpError(422, 'INVALID_DISPLAY', 'La pantalla tiene un formato inválido.', parsed.errors);
      return previewScreen(parsed.value.display, parsed.value.layerNames ?? []);
    })

    .on('GET', '/api/keyboard', () => getKeyboardStatus())
    .on('GET', '/api/keyboard/layers', async ({ query }) => {
      const profile = query.get('profile');
      const macros = profile === null ? [] : (await loadProfile(profile)).macros ?? [];
      return { layers: readKeyboardLayers(macros.map((macro) => macro.id)) };
    })
    .on('PUT', '/api/keyboard/layers', ({ body }) => pushKeymapToKeyboard(requireValidKeymap(body)))

    .on('GET', '/api/firmware', async () => {
      const [qmkHome, qmkCli] = await Promise.all([findQmkHome(), isQmkCliAvailable()]);
      return { qmkHome, qmkCli, converters: RP2040_CONVERTERS };
    })
    // Apart from /api/keyboard because clients poll that one, and on Windows this
    // starts a PowerShell process every time.
    .on('GET', '/api/firmware/bootloader', async () => ({ volume: await findBootloaderVolume() }))
    .on('POST', '/api/firmware/builds', async ({ body }) => {
      const { profile, converter } = asObject(body);
      if (typeof profile !== 'string') throw new HttpError(400, 'INVALID_NAME', 'Falta "profile".');
      if (converter !== undefined && !RP2040_CONVERTERS.includes(converter as string)) {
        throw new HttpError(400, 'INVALID_CONVERTER', `Converter inválido. Opciones: ${RP2040_CONVERTERS.join(', ')}`);
      }
      const keymap = await loadProfile(profile);
      const converters = converter === undefined ? RP2040_CONVERTERS : [converter as string];
      const id = builds.start(profile, (log) => buildFirmware(keymap, { converters }, log));
      return new Reply(202, builds.snapshot(id));
    })
    .on('GET', '/api/firmware/builds/:id', ({ params, query }) =>
      builds.snapshot(params.id, Math.max(0, Number(query.get('from')) || 0))
    )
    .on('POST', '/api/firmware/builds/:id/flash', ({ params }: RouteContext) =>
      flashUf2(builds.resultOf(params.id).uf2Path)
    );
}

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new HttpError(400, 'INVALID_BODY', 'El cuerpo tiene que ser un objeto JSON.');
  }
  return value as Record<string, unknown>;
}

function requireValidKeymap(value: unknown): Keymap {
  const parsed = parseKeymap(value);
  if ('errors' in parsed) {
    throw new HttpError(422, 'INVALID_KEYMAP', 'El keymap tiene un formato inválido.', parsed.errors);
  }
  const { valid, errors } = keymapValidator.validate(parsed.value);
  if (!valid) throw new HttpError(422, 'INVALID_KEYMAP', 'El keymap tiene errores.', errors);
  return parsed.value;
}

async function loadTemplate(template: unknown): Promise<Keymap> {
  const known = await listBundledTemplates();
  const match = known.find(({ name, layerNames }) => name === template && layerNames.length > 0);
  if (!match) throw new HttpError(400, 'UNKNOWN_TEMPLATE', 'Elegí un template válido.');
  return loadBundledTemplate(match.name);
}
