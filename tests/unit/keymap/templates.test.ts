// Bundled template helper tests

import fs from 'fs';
import path from 'path';
import { keymapGenerator } from '../../../src/core/keymap/generator';
import { encodeKeycode, macroIdOf } from '../../../src/core/keymap/keycodes';
import { parseKeymap } from '../../../src/server/schema';
import type { Keymap } from '../../../src/types';
import { listBundledTemplates, loadBundledTemplate, getTemplatesDir } from '../../../src/core/keymap/templates';

describe('bundled templates', () => {
  it('resolves the templates dir independent of process.cwd()', () => {
    const dir = getTemplatesDir();
    expect(dir.replace(/\\/g, '/')).toMatch(/\/templates$/);
  });

  it('lists bundled templates with name, description and layer names', async () => {
    const templates = await listBundledTemplates();

    expect(templates.length).toBeGreaterThan(0);
    const qwerty = templates.find((t) => t.name === 'qwerty');
    expect(qwerty).toBeDefined();
    expect(qwerty?.layerNames.length).toBeGreaterThan(0);

    const names = templates.map((t) => t.name);
    expect(names).toEqual([...names].sort());
  });

  it('loads a bundled template by name', async () => {
    const keymap = await loadBundledTemplate('qwerty');
    expect(keymap.layers.length).toBeGreaterThan(0);
  });

  it('rejects when the template does not exist', async () => {
    await expect(loadBundledTemplate('does-not-exist')).rejects.toThrow();
  });
});

const TEMPLATE_NAMES = fs
  .readdirSync(getTemplatesDir())
  .filter((file) => file.endsWith('.json'))
  .map((file) => path.basename(file, '.json'));

const HELD_LAYER = /^(?:MO|TT)\((\d+)\)$/;
const ANY_LAYER = /^(?:MO|TT|TG|TO|OSL)\((\d+)\)$/;
const SHIFT = 0x0200;

/** What pressing `pos` on `layer` does, falling through transparent keys to Base. */
function resolve(keymap: Keymap, layer: number, pos: number): string {
  const code = keymap.layers[layer].keys.flat()[pos];
  return code === 'KC_TRNS' && layer > 0 ? keymap.layers[0].keys.flat()[pos] : code;
}

/** Layers that can be opened from Base, following the layer keys of each one. */
function reachableLayers(keymap: Keymap): Set<number> {
  const found = new Set([0]);
  for (const layer of found) {
    for (const code of keymap.layers[layer].keys.flat()) {
      const target = ANY_LAYER.exec(code);
      if (target) found.add(Number(target[1]));
    }
  }
  return found;
}

/** Values that can be typed, counting Shift + key and both halves of a mod-tap. */
function typeable(keymap: Keymap): Set<number> {
  const values = new Set<number>();
  for (const layer of reachableLayers(keymap)) {
    for (const code of keymap.layers[layer].keys.flat()) {
      const value = encodeKeycode(code);
      if (value === null) continue;
      const isModTap = value >= 0x2000 && value < 0x4000;
      const tap = isModTap ? value & 0xff : value;
      values.add(tap);
      if (tap < 0x100) values.add(tap | SHIFT);
    }
  }
  return values;
}

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `KC_${c}`);
const DIGITS = [...'1234567890'].map((c) => `KC_${c}`);
const SYMBOLS = 'EXLM AT HASH DLR PERC CIRC AMPR ASTR LPRN RPRN MINS UNDS EQL PLUS LBRC RBRC LCBR RCBR BSLS PIPE SCLN COLN QUOT DQUO GRV TILD COMM LABK DOT RABK SLSH QUES'
  .split(' ')
  .map((c) => `KC_${c}`);
const EDITING = 'BSPC DEL ENT SPC TAB ESC LEFT DOWN UP RGHT HOME END PGUP PGDN'.split(' ').map((c) => `KC_${c}`);
// RALT is AltGr, which writes ñ and accents when the profile sets spanishAltGr.
const MODIFIERS = ['KC_LSFT', 'KC_LCTL', 'KC_LALT', 'KC_LGUI', 'KC_RALT'];

describe.each(TEMPLATE_NAMES)('template %s', (name) => {
  let keymap: Keymap;
  beforeAll(async () => {
    keymap = await loadBundledTemplate(name);
  });

  it('is a well-formed keymap with a description', () => {
    expect(parseKeymap(keymap)).toEqual({ value: keymap });
    expect(keymap.name).toBe(name);
    expect(keymap.description).toBeTruthy();
  });

  it('only uses keycodes and macros that exist', () => {
    expect(keymapGenerator.findUntranslatableKeycodes(keymap)).toEqual([]);
    const defined = (keymap.macros ?? []).map(({ id }) => id).sort();
    const used = keymap.layers.flatMap((layer) => layer.keys.flat()).map(macroIdOf);
    expect([...new Set(used.filter((id) => id !== null))].sort()).toEqual(defined);
  });

  it('can type every letter, digit and symbol, and edit text', () => {
    const values = typeable(keymap);
    const missing = [...LETTERS, ...DIGITS, ...SYMBOLS, ...EDITING, ...MODIFIERS].filter(
      (code) => !values.has(encodeKeycode(code) as number)
    );
    expect(missing).toEqual([]);
  });

  it('has the everyday keys on Base', () => {
    const base = keymap.layers[0].keys.flat();
    expect(base).toEqual(expect.arrayContaining(['KC_BSPC', 'KC_ENT', 'KC_SPC', 'KC_TAB', 'KC_ESC', 'KC_LSFT']));
  });

  it('writes ñ and accents with AltGr', () => {
    expect(keymap.config?.spanishAltGr).toBe(true);
    expect(keymap.layers[0].keys.flat()).toContain('KC_RALT');
  });

  it('has no layer that cannot be reached', () => {
    expect([...reachableLayers(keymap)].sort()).toEqual(keymap.layers.map((_, i) => i));
  });

  it('leaves the held key transparent on the layer it opens', () => {
    keymap.layers.forEach((layer) =>
      layer.keys.flat().forEach((code, pos) => {
        const held = HELD_LAYER.exec(code);
        if (held) expect([layer.name, pos, keymap.layers[Number(held[1])].keys.flat()[pos]]).toEqual([layer.name, pos, 'KC_TRNS']);
      })
    );
  });

  it('can turn off every layer it toggles, with the same key', () => {
    keymap.layers.forEach((layer, from) =>
      layer.keys.flat().forEach((code, pos) => {
        const toggled = /^TG\((\d+)\)$/.exec(code);
        if (!toggled) return;
        const opener = keymap.layers[0].keys.flat().indexOf(`MO(${from})`);
        expect(resolve(keymap, Number(toggled[1]), opener)).toBe(`MO(${from})`);
        expect(resolve(keymap, from, pos)).toBe(code);
      })
    );
  });

  it('does not run anything irreversible from a single key', () => {
    const runsOnItsOwn = (keymap.macros ?? []).filter(({ text }) => text?.includes('\n')).map(({ id }) => id);
    expect(runsOnItsOwn.filter((id) => id !== 'GITSTATUS')).toEqual([]);
  });
});
