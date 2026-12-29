import { FakeKeyboard, plugIn } from '../../mocks/via-keyboard.mock';

jest.mock('node-hid', () => jest.requireActual('../../mocks/via-keyboard.mock').nodeHidMock());

import {
  getKeyboardStatus,
  matrixPosition,
  pushKeymapToKeyboard,
  readKeyboardLayers,
} from '../../../src/core/keyboard';
import { switchLayer } from '../../../src/core/keymap/livesync';
import { loadBundledTemplate } from '../../../src/core/keymap/templates';
import type { Keymap } from '../../../src/types';

describe('VIA client', () => {
  let keyboard: FakeKeyboard;
  let keymap: Keymap;

  beforeEach(async () => {
    keymap = await loadBundledTemplate('dev');
    keyboard = new FakeKeyboard();
    plugIn(keyboard);
  });

  afterEach(() => {
    expect(keyboard.openHandles).toBe(0);
  });

  it('maps positions to the matrix of LAYOUT_split_3x6_3', () => {
    const at = (i: number): number[] => [matrixPosition(i).row, matrixPosition(i).col];
    expect([0, 5, 6, 11, 12, 35].map(at)).toEqual([[0, 0], [0, 5], [4, 5], [4, 0], [1, 0], [6, 0]]);
    expect([36, 37, 38, 39, 40, 41].map(at)).toEqual([[3, 3], [3, 4], [3, 5], [7, 5], [7, 4], [7, 3]]);
    expect(new Set(Array.from({ length: 42 }, (_, i) => at(i).join())).size).toBe(42);
  });

  it('writes a keymap and reads the same one back', () => {
    expect(pushKeymapToKeyboard(keymap).written).toBeGreaterThan(0);
    expect(readKeyboardLayers().slice(0, keymap.layers.length)).toEqual(keymap.layers.map((layer) => layer.keys));
  });

  it('only writes the keys that changed', () => {
    pushKeymapToKeyboard(keymap);
    keyboard.writes = 0;
    keymap.layers[0].keys[0][1] = 'KC_1';
    expect(pushKeymapToKeyboard(keymap)).toEqual({ written: 1, unchanged: 42 * 4 - 1 });
    expect(keyboard.writes).toBe(1);
  });

  it('writes nothing when any key cannot be encoded', () => {
    keymap.layers[2].keys[3][5] = 'KC_FOO';
    expect(() => pushKeymapToKeyboard(keymap)).toThrow(/KC_FOO/);
    expect(keyboard.writes).toBe(0);
  });

  it('refuses a keymap with more layers than the firmware has', () => {
    keyboard.layerCount = 2;
    expect(() => pushKeymapToKeyboard(keymap)).toThrow(/4 capas/);
    expect(keyboard.writes).toBe(0);
  });

  it('notices when the keyboard does not keep a write', () => {
    keyboard.readOnly = true;
    expect(() => pushKeymapToKeyboard(keymap)).toThrow(/no guardó/);
  });

  it('reports a VIA keyboard as editable', () => {
    expect(getKeyboardStatus()).toEqual({ connected: true, product: 'Corne', via: true, viaProtocol: 12, layerCount: 4 });
  });

  it('refuses VIA versions with different keycode numbers', () => {
    keyboard.protocol = 11;
    expect(getKeyboardStatus()).toMatchObject({ connected: true, via: false, viaProtocol: 11 });
    expect(() => readKeyboardLayers()).toThrow(/VIA 11/);
  });

  it('never changes the active layer while probing firmware without VIA', () => {
    keyboard.firmware = 'live-switch';
    expect(getKeyboardStatus()).toMatchObject({ connected: true, via: false });
    expect(keyboard.currentLayer).toBeNull();
  });

  it('reports a keyboard that does not answer', () => {
    keyboard.firmware = 'silent';
    expect(getKeyboardStatus()).toMatchObject({ connected: true, via: false, reason: expect.stringMatching(/no respondió/) });
  });

  it('reports no keyboard', () => {
    plugIn(null);
    expect(getKeyboardStatus()).toEqual({ connected: false, via: false });
    expect(() => readKeyboardLayers()).toThrow(/No se encontró/);
  });

  it.each([0, 3])('switches to layer %i when the firmware also has VIA', (layer) => {
    expect(switchLayer(layer)).toMatchObject({ ok: true });
    expect(keyboard.currentLayer).toBe(layer);
  });
});
