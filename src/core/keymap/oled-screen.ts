// What each OLED type shows, as a stack of text lines, and how those lines are drawn.
// oled-firmware.ts emits the same drawing in C: a change here has to be made there too.

import type { OLEDConfig, OLEDDisplayConfig } from '../../types';
import {
  GlyphSet,
  OLEDFontName,
  OLEDFontSize,
  OLED_FONT_SIZES,
  encodeText,
  getGlyphs,
  glyphIndex,
  letterSpacing,
  textWidth,
} from './oled-fonts';

export const OLED_FRAME_BYTES = 512;
export const MAX_OLED_FRAMES = 120;
export const DEFAULT_FRAME_DELAY = 100;
const TRAIL_LENGTH = 16;

export type LineSource =
  | 'key'
  | 'trail'
  | 'trail-char'
  | 'layer'
  | 'wpm'
  | 'caps'
  | 'info'
  | 'text';

export interface ScreenLine {
  source: LineSource;
  size: OLEDFontSize;
  /** For `text`. */
  text?: string;
  /** For `trail-char`: 0 is the last character typed. */
  index?: number;
}

export interface Screen {
  type: OLEDDisplayConfig['type'];
  width: number;
  height: number;
  vertical: boolean;
  /** Upside down, for screens mounted the other way round. */
  flip: boolean;
  font: OLEDFontName;
  lines: ScreenLine[];
  /** Full-screen bitmaps, OLED_FRAME_BYTES each. */
  frames: Uint8Array[];
  frameDelay: number;
}

/** What the keyboard knows at a given moment. */
export interface ScreenState {
  key: string;
  trail: string;
  layer: string;
  wpm: number;
  caps: boolean;
}

const DEFAULT_SIZES: Partial<Record<OLEDDisplayConfig['type'], OLEDFontSize>> = {
  wpm: 24,
  custom: 16,
};

function largestSize(limit: number): OLEDFontSize {
  return OLED_FONT_SIZES.find((size) => size <= limit) ?? 8;
}

function linesOf(display: OLEDDisplayConfig, vertical: boolean, height: number): ScreenLine[] {
  const requested = display.size ?? DEFAULT_SIZES[display.type] ?? (vertical ? 48 : 32);
  const size = largestSize(Math.min(requested, height));

  switch (display.type) {
    case 'keys': {
      if (!display.trail) return [{ source: 'key', size }];
      if (!vertical) return [{ source: 'trail', size }];
      const rows = Math.min(Math.floor(height / size), TRAIL_LENGTH);
      return Array.from({ length: rows }, (_, i) => ({
        source: 'trail-char',
        size,
        index: rows - 1 - i,
      }));
    }
    case 'layer':
      return [{ source: 'layer', size }];
    case 'wpm':
      return size + 8 > height
        ? [{ source: 'wpm', size }]
        : [
            { source: 'wpm', size },
            { source: 'text', text: 'ppm', size: 8 },
          ];
    case 'status':
      return vertical
        ? [
            { source: 'layer', size: 16 },
            { source: 'wpm', size: 32 },
            { source: 'text', text: 'ppm', size: 8 },
            { source: 'caps', size: 8 },
          ]
        : [
            { source: 'layer', size: 16 },
            { source: 'info', size: 16 },
          ];
    case 'keylog':
      return vertical
        ? [
            { source: 'layer', size: 16 },
            { source: 'key', size: 48 },
          ]
        : [
            { source: 'layer', size: 8 },
            { source: 'key', size: 24 },
          ];
    case 'custom': {
      const text = (display.text ?? []).slice(0, height / 8);
      const lineSize = largestSize(Math.min(size, height / Math.max(1, text.length)));
      return text.map((line) => ({ source: 'text', text: line, size: lineSize }));
    }
    case 'logo':
      return [{ source: 'text', text: 'Corne', size: 32 }];
    default:
      return [];
  }
}

export function decodeFrame(frame: string): Uint8Array | null {
  const bytes = new Uint8Array(Buffer.from(frame, 'base64'));
  return bytes.length === OLED_FRAME_BYTES ? bytes : null;
}

export function screenOf(display: OLEDDisplayConfig, rotation: OLEDConfig['rotation'] = 0): Screen {
  const vertical = display.orientation
    ? display.orientation === 'vertical'
    : rotation === 90 || rotation === 270;
  const [width, height] = vertical ? [32, 128] : [128, 32];
  const isPicture = display.type === 'image' || display.type === 'animation';
  return {
    type: display.type,
    width,
    height,
    vertical,
    flip: display.flip ?? (rotation === 90 || rotation === 180),
    font: display.font ?? 'condensed',
    lines: linesOf(display, vertical, height),
    frames: isPicture
      ? (display.frames ?? [])
          .map(decodeFrame)
          .filter((frame): frame is Uint8Array => frame !== null)
      : [],
    frameDelay: display.frameDelay ?? DEFAULT_FRAME_DELAY,
  };
}

/** Top of every line: the blank rows are shared out evenly around them. */
export function lineTops(lines: readonly ScreenLine[], height: number): number[] {
  const gap = Math.floor(
    (height - lines.reduce((sum, { size }) => sum + size, 0)) / (lines.length + 1)
  );
  let next = gap;
  return lines.map(({ size }) => {
    const top = next;
    next += size + gap;
    return top;
  });
}

function textOf(line: ScreenLine, state: ScreenState): string {
  switch (line.source) {
    case 'text':
      return line.text ?? '';
    case 'key':
      return state.key;
    case 'trail':
      return state.trail.slice(-TRAIL_LENGTH);
    case 'trail-char':
      return state.trail.charAt(state.trail.length - 1 - (line.index ?? 0));
    case 'layer':
      return state.layer;
    case 'wpm':
      return String(state.wpm);
    case 'caps':
      return state.caps ? 'MAYUS' : '';
    case 'info':
      return `${state.wpm} ppm${state.caps ? '  MAYUS' : ''}`;
  }
}

function drawGlyph(
  page: Uint8Array,
  width: number,
  glyphs: GlyphSet,
  glyph: number,
  left: number,
  top: number
): void {
  const columns = glyphs.widths[glyph];
  for (let row = 0; row < glyphs.size / 8; row++) {
    for (let x = 0; x < columns; x++) {
      const bits = glyphs.data[glyphs.offsets[glyph] + row * columns + x] << (top % 8);
      const target = (Math.floor(top / 8) + row) * width + left + x;
      page[target] |= bits & 0xff;
      if (bits > 0xff) page[target + width] |= bits >> 8;
    }
  }
}

/** The text screens at one moment, in the format of the image frames. */
export function drawScreen(screen: Screen, state: ScreenState): Uint8Array {
  const page = new Uint8Array(OLED_FRAME_BYTES);
  const tops = lineTops(screen.lines, screen.height);

  screen.lines.forEach((line, i) => {
    let codes = encodeText(textOf(line, state));
    const isTrail = line.source === 'trail';
    const fits = (glyphs: GlyphSet): boolean => textWidth(codes, glyphs) <= screen.width;

    let glyphs = getGlyphs(screen.font, line.size);
    if (!isTrail) {
      for (const size of OLED_FONT_SIZES) {
        if (fits(glyphs)) break;
        if (size < glyphs.size) glyphs = getGlyphs(screen.font, size);
      }
    }
    while (!fits(glyphs)) codes = isTrail ? codes.slice(1) : codes.slice(0, -1);

    let left = isTrail ? 0 : Math.floor((screen.width - textWidth(codes, glyphs)) / 2);
    for (const code of codes) {
      const glyph = glyphIndex(code);
      drawGlyph(page, screen.width, glyphs, glyph, left, tops[i] + (line.size - glyphs.size) / 2);
      left += glyphs.widths[glyph] + letterSpacing(glyphs.size);
    }
  });
  return page;
}

export interface ScreenPreview {
  width: number;
  height: number;
  frameDelay: number;
  /** Base64, one byte for every 8 vertical pixels, row of bytes by row of bytes. */
  frames: string[];
}

const SAMPLE_KEYS = ['C', 'o', 'r', 'n', 'e', 'Space', 'ñ', '7', '{', '→', 'Enter', 'Ctrl+C'];
const SAMPLE_TEXT = 'hola, qué tal';
const SAMPLE_WPM = [58, 61, 64, 72];

/** The screen as it will look, with sample typing for the ones that react to it. */
export function previewScreen(
  display: OLEDDisplayConfig,
  layerNames: readonly string[]
): ScreenPreview {
  const screen = screenOf(display);
  const { width, height } = screen;
  const encode = (frame: Uint8Array): string => Buffer.from(frame).toString('base64');
  if (screen.lines.length === 0) {
    return { width, height, frameDelay: screen.frameDelay, frames: screen.frames.map(encode) };
  }

  const uses = (...sources: LineSource[]): boolean =>
    screen.lines.some(({ source }) => sources.includes(source));
  const layers = layerNames.length > 0 ? layerNames : ['Base'];
  let steps = 1;
  if (uses('trail', 'trail-char')) steps = SAMPLE_TEXT.length;
  else if (uses('key')) steps = SAMPLE_KEYS.length;
  else if (uses('wpm', 'info')) steps = Math.max(SAMPLE_WPM.length, layers.length);
  else if (uses('layer')) steps = layers.length;

  const frames = Array.from({ length: steps }, (_, i) =>
    encode(
      drawScreen(screen, {
        key: SAMPLE_KEYS[i % SAMPLE_KEYS.length],
        trail: SAMPLE_TEXT.slice(0, i + 1),
        layer: layers[uses('key') ? 0 : i % layers.length],
        wpm: SAMPLE_WPM[i % SAMPLE_WPM.length],
        caps: i % 4 === 3,
      })
    )
  );
  return { width, height, frameDelay: uses('trail', 'trail-char') ? 250 : 700, frames };
}
