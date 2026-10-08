// Shared physical layout for the Corne (crkbd) split keyboard: 3 rows of 6+6 keys
// plus a 3+3 thumb cluster (42 keys total), matching the flat order of Layer.keys.flat().

import type { Layer } from '../../types';

export interface KeyPosition {
  index: number;
  row: number;
  side: 'left' | 'right';
  isThumb: boolean;
}

const ROWS = 4;
const COLS_PER_SIDE = 6;
const THUMBS_PER_SIDE = 3;

export function getCornePositions(): KeyPosition[] {
  const positions: KeyPosition[] = [];
  let index = 0;

  for (let row = 0; row < ROWS - 1; row++) {
    for (let col = 0; col < COLS_PER_SIDE * 2; col++) {
      positions.push({ index: index++, row, side: col < COLS_PER_SIDE ? 'left' : 'right', isThumb: false });
    }
  }

  for (let col = 0; col < THUMBS_PER_SIDE * 2; col++) {
    positions.push({ index: index++, row: ROWS - 1, side: col < THUMBS_PER_SIDE ? 'left' : 'right', isThumb: true });
  }

  return positions;
}

export type KeyLabelFormatter = (label: string, position: KeyPosition) => string;

const defaultFormatter: KeyLabelFormatter = (label) => label;

function shortLabel(code: string): string {
  return code.replace(/^KC_/, '').replace(/\(.*\)/, '').substring(0, 6);
}

export interface RenderLayerShapeOptions {
  highlight?: number;
  showIndex?: boolean;
  format?: KeyLabelFormatter;
}

/**
 * Render the Corne's real physical shape (3 rows split 6+6, then an indented 3+3
 * thumb cluster) for one layer, with each key's flat position index shown next to
 * it so it can be referenced when editing. Shared by `keymap preview` and the
 * interactive key editor so both always show the same thing.
 */
export function renderLayerShape(layer: Layer, options: RenderLayerShapeOptions = {}): string {
  const { highlight, showIndex = true, format = defaultFormatter } = options;
  const positions = getCornePositions();
  const flatKeys = layer.keys.flat();
  const keyWidth = 10;

  const cell = (pos: KeyPosition): string => {
    const code = flatKeys[pos.index] ?? 'KC_NO';
    const label = shortLabel(code);
    const text = (showIndex ? `${label}#${pos.index}` : label).padEnd(keyWidth);
    const formatted = format(text, pos);
    return pos.index === highlight ? `[${formatted.trim()}]`.padEnd(keyWidth + 2) : formatted;
  };

  const lines: string[] = [];

  for (let row = 0; row < ROWS - 1; row++) {
    const rowPositions = positions.filter((p) => p.row === row);
    const left = rowPositions.filter((p) => p.side === 'left').map(cell);
    const right = rowPositions.filter((p) => p.side === 'right').map(cell);
    lines.push(left.join(' ') + '    ' + right.join(' '));
  }

  const thumbPositions = positions.filter((p) => p.isThumb);
  const thumbLeft = thumbPositions.filter((p) => p.side === 'left').map(cell);
  const thumbRight = thumbPositions.filter((p) => p.side === 'right').map(cell);
  lines.push('');
  lines.push(''.padEnd(keyWidth * 3) + thumbLeft.join(' ') + '    ' + thumbRight.join(' '));

  return lines.join('\n');
}

const ROW_LENGTHS = [12, 12, 12, 6];

/**
 * Map a flat position index (0-41, same order as Layer.keys.flat()) back to the
 * [row][col] coordinates used by Layer.keys, since rows have uneven lengths
 * (12, 12, 12, then 6 for the thumb cluster).
 */
export function rowColFromIndex(index: number): { row: number; col: number } {
  let acc = 0;
  for (let row = 0; row < ROW_LENGTHS.length; row++) {
    if (index < acc + ROW_LENGTHS[row]) {
      return { row, col: index - acc };
    }
    acc += ROW_LENGTHS[row];
  }
  throw new Error(`Key index out of range: ${index} (expected 0-41)`);
}

export function getFlatKey(layer: Layer, index: number): string | undefined {
  const { row, col } = rowColFromIndex(index);
  return layer.keys[row]?.[col];
}

export function setFlatKey(layer: Layer, index: number, code: string): void {
  const { row, col } = rowColFromIndex(index);
  if (!layer.keys[row]) layer.keys[row] = [];
  layer.keys[row][col] = code;
}

/**
 * Look up which position index in `Layer.keys.flat()` a given (row, col-within-row) maps to.
 * Row 0-2 use 12 columns (0-11), the thumb row uses 6 columns (0-5).
 */
export function positionIndex(row: number, colInRow: number): number {
  if (row < 0 || row >= ROWS) return -1;
  const rowWidth = row === ROWS - 1 ? THUMBS_PER_SIDE * 2 : COLS_PER_SIDE * 2;
  if (colInRow < 0 || colInRow >= rowWidth) return -1;

  let base = 0;
  for (let r = 0; r < row; r++) {
    base += r === ROWS - 1 ? THUMBS_PER_SIDE * 2 : COLS_PER_SIDE * 2;
  }
  return base + colInRow;
}
