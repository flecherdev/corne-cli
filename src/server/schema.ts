// Shape check for keymaps arriving over HTTP. KeymapValidator assumes a well-formed
// object and checks its meaning (keycodes, macro references); this runs before it.

import type { ValidateFunction } from 'ajv';
import type { Keymap, OLEDDisplayConfig } from '../types';
import { MAX_OLED_FRAMES, OLED_FONTS, OLED_FONT_SIZES } from '../core/keymap';

const text = { type: 'string', maxLength: 500 };
const keyRow = (length: number): object => ({
  type: 'array',
  minItems: length,
  maxItems: length,
  items: { type: 'string', minLength: 1, maxLength: 64 },
});
const display = {
  type: 'object',
  required: ['type'],
  properties: {
    type: {
      enum: ['keys', 'layer', 'wpm', 'status', 'keylog', 'custom', 'logo', 'image', 'animation', 'none'],
    },
    text: { type: 'array', maxItems: 16, items: text },
    font: { enum: [...OLED_FONTS] },
    size: { enum: [...OLED_FONT_SIZES] },
    trail: { type: 'boolean' },
    orientation: { enum: ['horizontal', 'vertical'] },
    flip: { type: 'boolean' },
    // 512 bytes in base64.
    frames: { type: 'array', maxItems: MAX_OLED_FRAMES, items: { type: 'string', pattern: '^[A-Za-z0-9+/]{683}=$' } },
    frameDelay: { type: 'integer', minimum: 20, maximum: 60000 },
  },
};
const enabledFlag = { type: 'object', required: ['enabled'], properties: { enabled: { type: 'boolean' } } };

const keymapSchema = {
  type: 'object',
  required: ['name', 'layers'],
  properties: {
    name: { type: 'string', minLength: 1, maxLength: 64 },
    description: text,
    author: text,
    layers: {
      type: 'array',
      minItems: 1,
      maxItems: 32,
      items: {
        type: 'object',
        required: ['name', 'keys'],
        properties: {
          name: { type: 'string', minLength: 1, maxLength: 64 },
          keys: {
            type: 'array',
            minItems: 4,
            maxItems: 4,
            items: [keyRow(12), keyRow(12), keyRow(12), keyRow(6)],
          },
        },
      },
    },
    macros: {
      type: 'array',
      maxItems: 64,
      items: {
        type: 'object',
        required: ['id', 'name', 'type'],
        properties: {
          id: { type: 'string', pattern: '^[A-Za-z0-9_]{1,32}$' },
          name: text,
          type: { enum: ['text', 'tap-sequence'] },
          text: { type: 'string', maxLength: 2000 },
          sequence: { type: 'array', maxItems: 100, items: text },
        },
      },
    },
    combos: {
      type: 'array',
      maxItems: 64,
      items: {
        type: 'object',
        required: ['name', 'keys', 'output'],
        properties: {
          name: text,
          keys: { type: 'array', maxItems: 8, items: text },
          output: { type: 'string', maxLength: 64 },
          term: { type: 'integer', minimum: 1, maximum: 5000 },
        },
      },
    },
    config: {
      type: 'object',
      properties: {
        tappingTerm: { type: 'integer', minimum: 0, maximum: 5000 },
        permissiveHold: { type: 'boolean' },
        chordalHold: { type: 'boolean' },
        flowTapTerm: { type: 'integer', minimum: 0, maximum: 5000 },
        spanishAltGr: { type: 'boolean' },
        // Copied verbatim into C source, so only a macro name is allowed.
        layoutMacro: { type: 'string', pattern: '^LAYOUT\\w*$' },
        via: enabledFlag,
        liveSwitch: enabledFlag,
        oledConfig: {
          type: 'object',
          required: ['enabled', 'leftDisplay', 'rightDisplay'],
          properties: {
            enabled: { type: 'boolean' },
            leftDisplay: display,
            rightDisplay: display,
            rotation: { enum: [0, 90, 180, 270] },
            timeout: { type: 'integer', minimum: 0, maximum: 86400 },
            clearKeysAfter: { type: 'integer', minimum: 0, maximum: 3600 },
          },
        },
      },
    },
  },
};

export interface PreviewRequest {
  display: OLEDDisplayConfig;
  layerNames?: string[];
}

const previewSchema = {
  type: 'object',
  required: ['display'],
  properties: { display, layerNames: { type: 'array', maxItems: 32, items: text } },
};

type Parser<T> = (value: unknown) => { value: T } | { errors: string[] };

/** Ajv is slow to load, so it waits until there is something to check. */
function parserFor<T>(schema: object): Parser<T> {
  let validate: ValidateFunction<T> | null = null;
  return (value) => {
    if (!validate) {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const { default: Ajv } = require('ajv') as typeof import('ajv');
      validate = new Ajv({ allErrors: true, strict: false }).compile<T>(schema);
    }
    if (validate(value)) return { value };
    return { errors: (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'inválido'}`) };
  };
}

export const parseKeymap = parserFor<Keymap>(keymapSchema);
export const parsePreviewRequest = parserFor<PreviewRequest>(previewSchema);
