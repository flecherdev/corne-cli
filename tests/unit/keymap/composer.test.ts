import { composeKeymaps } from '../../../src/core/keymap/composer';
import { getFlatKey } from '../../../src/core/keymap/layout';
import type { Keymap, Layer } from '../../../src/types';

function makeLayer(name: string, fill: string, overrides: Record<number, string> = {}): Layer {
  const flat = new Array(42).fill(fill);
  for (const [i, code] of Object.entries(overrides)) flat[Number(i)] = code;
  return {
    name,
    keys: [flat.slice(0, 12), flat.slice(12, 24), flat.slice(24, 36), flat.slice(36, 42)],
  };
}

const modeA: Keymap = {
  name: 'a',
  layers: [
    makeLayer('Base', 'KC_A', { 0: 'MO(1)', 36: 'KC_LCTL' }),
    makeLayer('Sym', 'KC_TRNS', { 0: 'TO(0)' }),
  ],
  macros: [{ id: 'M0', name: 'greet', type: 'text', text: 'hi' }],
};

const modeB: Keymap = {
  name: 'b',
  layers: [
    makeLayer('Base', 'KC_B', { 0: 'MO(1)', 1: 'MACRO(M0)', 36: 'KC_ESC' }),
    makeLayer('Nav', 'KC_TRNS', { 0: 'TG(0)' }),
  ],
  macros: [{ id: 'M0', name: 'shrug', type: 'text', text: 'shrug' }],
};

describe('composeKeymaps', () => {
  it('throws when given no sources', () => {
    expect(() => composeKeymaps('x', [])).toThrow();
  });

  it('concatenates layers in order and reports mode start offsets', () => {
    const { keymap, modeStarts, selectorLayerIndex } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);

    expect(modeStarts).toEqual([0, 2]);
    expect(selectorLayerIndex).toBe(4);
    expect(keymap.layers).toHaveLength(5);
    expect(keymap.layers.map((l) => l.name)).toEqual([
      'a:Base', 'a:Sym', 'b:Base', 'b:Nav', 'ModeSelect',
    ]);
  });

  it('offsets layer-switching keycodes by each mode\'s start layer', () => {
    const { keymap } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);

    // mode a starts at layer 0: MO(1) in its Base stays MO(1)
    expect(getFlatKey(keymap.layers[0], 0)).toBe('MO(1)');
    // mode a's Sym layer TO(0) stays TO(0) (a's own layer 0)
    expect(getFlatKey(keymap.layers[1], 0)).toBe('TO(0)');

    // mode b starts at layer 2: MO(1) -> MO(3), TG(0) -> TG(2)
    expect(getFlatKey(keymap.layers[2], 0)).toBe('MO(3)');
    expect(getFlatKey(keymap.layers[3], 0)).toBe('TG(2)');
  });

  it('prefixes macro ids per mode and rewrites MACRO(id) references', () => {
    const { keymap } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);

    expect(keymap.macros).toEqual([
      { id: 'A_M0', name: 'greet', type: 'text', text: 'hi' },
      { id: 'B_M0', name: 'shrug', type: 'text', text: 'shrug' },
    ]);
    // mode b's Base referenced its own M0 -> must become B_M0, not A_M0
    expect(getFlatKey(keymap.layers[2], 1)).toBe('MACRO(B_M0)');
  });

  it('builds a selector layer with TO() per mode in row 0', () => {
    const { keymap, selectorLayerIndex } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);

    const selector = keymap.layers[selectorLayerIndex];
    expect(getFlatKey(selector, 0)).toBe('TO(0)');
    expect(getFlatKey(selector, 1)).toBe('TO(2)');
    expect(getFlatKey(selector, 2)).toBe('KC_TRNS');
    expect(selector.keys.flat()).toHaveLength(42);
  });

  it('overwrites the selector key position on each mode\'s first layer only', () => {
    const { keymap, selectorLayerIndex, overwrittenKeys } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);

    expect(getFlatKey(keymap.layers[0], 36)).toBe(`MO(${selectorLayerIndex})`);
    expect(getFlatKey(keymap.layers[2], 36)).toBe(`MO(${selectorLayerIndex})`);
    // secondary layers untouched
    expect(getFlatKey(keymap.layers[1], 36)).toBe('KC_TRNS');

    expect(overwrittenKeys).toEqual([
      { label: 'a', layerIndex: 0, pos: 36, previousCode: 'KC_LCTL' },
      { label: 'b', layerIndex: 2, pos: 36, previousCode: 'KC_ESC' },
    ]);
  });

  it('respects a custom selectorKeyPos', () => {
    const { keymap } = composeKeymaps('combo', [{ label: 'a', keymap: modeA }], { selectorKeyPos: 0 });
    expect(getFlatKey(keymap.layers[0], 0)).toBe('MO(2)');
  });

  it('every resulting layer still has exactly 42 keys', () => {
    const { keymap } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);
    keymap.layers.forEach((l) => expect(l.keys.flat()).toHaveLength(42));
  });

  it('carries the first mode\'s config through', () => {
    const withConfig: Keymap = { ...modeA, config: { tappingTerm: 123 } };
    const { keymap } = composeKeymaps('combo', [
      { label: 'a', keymap: withConfig },
      { label: 'b', keymap: modeB },
    ]);
    expect(keymap.config?.tappingTerm).toBe(123);
  });

  it('enables liveSwitch by default and records composedModes', () => {
    const { keymap, modeStarts } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'b', keymap: modeB },
    ]);

    expect(keymap.config?.liveSwitch).toEqual({ enabled: true });
    expect(keymap.config?.composedModes).toEqual([
      { label: 'a', layer: modeStarts[0] },
      { label: 'b', layer: modeStarts[1] },
    ]);
  });

  it('does not put the selector over a key that opens one of a mode\'s layers', () => {
    const modeC: Keymap = { name: 'c', layers: [makeLayer('Base', 'KC_C', { 36: 'MO(1)' }), makeLayer('Role', 'KC_TRNS')] };
    const { keymap, selectorLayerIndex } = composeKeymaps('combo', [
      { label: 'a', keymap: modeA },
      { label: 'c', keymap: modeC },
    ]);

    expect(getFlatKey(keymap.layers[2], 36)).toBe('MO(3)');
    expect(getFlatKey(keymap.layers[0], 41)).toBe(`MO(${selectorLayerIndex})`);
    expect(getFlatKey(keymap.layers[2], 41)).toBe(`MO(${selectorLayerIndex})`);
  });

  it('respects liveSwitch: false', () => {
    const { keymap } = composeKeymaps('combo', [{ label: 'a', keymap: modeA }], { liveSwitch: false });
    expect(keymap.config?.liveSwitch).toEqual({ enabled: false });
  });
});
