// Shape check for keymaps arriving over HTTP. KeymapValidator assumes a well-formed
// object and checks its meaning (keycodes, macro references); this runs before it.

import type { ValidateFunction } from 'ajv';
import type { Keymap } from '../types';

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
    type: { enum: ['logo', 'status', 'keylog', 'custom', 'image', 'animation', 'none'] },
    text: { type: 'array', maxItems: 16, items: text },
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
          sequence: { type: 'array', maxItems: 100, items: { type: 'string', maxLength: 64 } },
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
          keys: { type: 'array', maxItems: 8, items: { type: 'string', maxLength: 64 } },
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
            timeout: { type: 'integer', minimum: 0, maximum: 86400 },
          },
        },
      },
    },
  },
};

let compiled: ValidateFunction<Keymap> | null = null;
function getValidator(): ValidateFunction<Keymap> {
  if (!compiled) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { default: Ajv } = require('ajv') as typeof import('ajv');
    compiled = new Ajv({ allErrors: true, strict: false }).compile<Keymap>(keymapSchema);
  }
  return compiled;
}

export type KeymapParse = { keymap: Keymap } | { errors: string[] };

export function parseKeymap(value: unknown): KeymapParse {
  const validate = getValidator();
  if (validate(value)) return { keymap: value };
  return { errors: (validate.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? 'inválido'}`) };
}
