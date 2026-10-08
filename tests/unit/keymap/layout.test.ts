import {
  getCornePositions,
  renderLayerShape,
  rowColFromIndex,
  getFlatKey,
  setFlatKey,
} from '../../../src/core/keymap/layout';
import type { Layer } from '../../../src/types';

const BASE_LAYER: Layer = {
  name: 'Base',
  keys: [
    ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
    ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
    ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
    ['KC_LGUI', 'KC_LALT', 'KC_SPC', 'KC_ENT', 'KC_RALT', 'KC_RGUI'],
  ],
};

describe('getCornePositions', () => {
  it('returns 42 positions', () => {
    expect(getCornePositions()).toHaveLength(42);
  });

  it('matches the flat order of Layer.keys.flat()', () => {
    const positions = getCornePositions();
    const flatKeys = BASE_LAYER.keys.flat();
    expect(positions).toHaveLength(flatKeys.length);
    positions.forEach((p, i) => expect(p.index).toBe(i));
  });

  it('marks the last 6 positions as thumbs, split 3 left / 3 right', () => {
    const positions = getCornePositions();
    const thumbs = positions.filter((p) => p.isThumb);
    expect(thumbs).toHaveLength(6);
    expect(thumbs.filter((p) => p.side === 'left')).toHaveLength(3);
    expect(thumbs.filter((p) => p.side === 'right')).toHaveLength(3);
  });

  it('splits each of the first 3 rows into 6 left / 6 right', () => {
    const positions = getCornePositions();
    for (let row = 0; row < 3; row++) {
      const rowPositions = positions.filter((p) => p.row === row);
      expect(rowPositions).toHaveLength(12);
      expect(rowPositions.filter((p) => p.side === 'left')).toHaveLength(6);
      expect(rowPositions.filter((p) => p.side === 'right')).toHaveLength(6);
    }
  });
});

describe('rowColFromIndex / getFlatKey / setFlatKey', () => {
  it('maps index 0 to row 0 col 0', () => {
    expect(rowColFromIndex(0)).toEqual({ row: 0, col: 0 });
  });

  it('maps index 12 to the start of row 1', () => {
    expect(rowColFromIndex(12)).toEqual({ row: 1, col: 0 });
  });

  it('maps index 36 to the start of the thumb row', () => {
    expect(rowColFromIndex(36)).toEqual({ row: 3, col: 0 });
  });

  it('throws for an out-of-range index', () => {
    expect(() => rowColFromIndex(42)).toThrow();
  });

  it('getFlatKey reads the same value as Layer.keys.flat()[index]', () => {
    const flat = BASE_LAYER.keys.flat();
    flat.forEach((code, i) => expect(getFlatKey(BASE_LAYER, i)).toBe(code));
  });

  it('setFlatKey mutates the underlying 2D array', () => {
    const layer: Layer = JSON.parse(JSON.stringify(BASE_LAYER));
    setFlatKey(layer, 0, 'KC_ESC');
    expect(layer.keys[0][0]).toBe('KC_ESC');
    expect(getFlatKey(layer, 0)).toBe('KC_ESC');
  });

  it('setFlatKey on the thumb row updates the correct thumb cell', () => {
    const layer: Layer = JSON.parse(JSON.stringify(BASE_LAYER));
    setFlatKey(layer, 39, 'KC_BSPC');
    expect(layer.keys[3][3]).toBe('KC_BSPC');
  });
});

describe('renderLayerShape', () => {
  it('includes every key on the layer', () => {
    const output = renderLayerShape(BASE_LAYER);
    expect(output).toContain('Q');
    expect(output).toContain('LGUI');
    expect(output).toContain('RGUI');
  });

  it('applies a custom formatter', () => {
    const output = renderLayerShape(BASE_LAYER, { format: (label) => `<${label.trim()}>` });
    expect(output).toContain('<Q#0>');
  });

  it('highlights the given position', () => {
    const output = renderLayerShape(BASE_LAYER, { highlight: 0 });
    expect(output).toContain('[Q#0]');
  });

  it('shows the flat position index next to each key by default', () => {
    const output = renderLayerShape(BASE_LAYER);
    expect(output).toContain('Q#0');
    expect(output).toContain('RGUI#41');
  });

  it('omits the index when showIndex is false', () => {
    const output = renderLayerShape(BASE_LAYER, { showIndex: false });
    expect(output).not.toContain('#0');
  });
});
