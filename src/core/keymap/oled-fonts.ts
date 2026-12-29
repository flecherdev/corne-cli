// Characters and bitmap fonts for the OLED screens, shared by the C generator and the
// preview so that both draw the same pixels.

import { EXTRA_CHARS, FONT_DATA, FontData, SMALLEST_FONT } from './oled-font-data';

export const OLED_FONTS = ['condensed', 'mono', 'pixel'] as const;
export type OLEDFontName = (typeof OLED_FONTS)[number];

/** Heights in pixels, from largest to smallest: text that does not fit steps down. */
export const OLED_FONT_SIZES = [48, 32, 24, 16, 8] as const;
export type OLEDFontSize = (typeof OLED_FONT_SIZES)[number];

export interface GlyphSet {
  size: OLEDFontSize;
  widths: Uint8Array;
  /** Where the bitmap of each character starts in `data`. */
  offsets: number[];
  data: Uint8Array;
}

const FIRST_ASCII = 0x20;
const ASCII_COUNT = 95;
const ARROWS = '↑↓→←';

/**
 * One byte per character in the firmware: ASCII, then Windows-1252 as spanish.ts sends it,
 * and the arrows where the IBM PC had them (0x18 to 0x1B).
 */
function codeOfChar(char: string): number | null {
  const code = char.charCodeAt(0);
  if (code >= FIRST_ASCII && code < FIRST_ASCII + ASCII_COUNT) return code;
  if (ARROWS.includes(char)) return 0x18 + ARROWS.indexOf(char);
  if (!EXTRA_CHARS.includes(char)) return null;
  return char === '€' ? 0x80 : code;
}

/** Codes of the characters that follow ASCII in every font, in bitmap order. */
export const EXTRA_CODES: readonly number[] = [...EXTRA_CHARS].map((char) => codeOfChar(char) ?? 0);

/** Characters without a bitmap lose their accent, or become a question mark. */
export function encodeText(text: string): number[] {
  return [...text.normalize('NFC')].map(
    (char) => codeOfChar(char) ?? codeOfChar(char.normalize('NFD').charAt(0)) ?? '?'.charCodeAt(0)
  );
}

export function glyphIndex(code: number): number {
  return code >= FIRST_ASCII && code < FIRST_ASCII + ASCII_COUNT
    ? code - FIRST_ASCII
    : ASCII_COUNT + EXTRA_CODES.indexOf(code);
}

/** Blank columns between characters. */
export function letterSpacing(size: OLEDFontSize): number {
  return Math.max(1, Math.floor(size / 14));
}

const decoded = new Map<FontData, GlyphSet>();

export function getGlyphs(font: OLEDFontName, size: OLEDFontSize): GlyphSet {
  const source: FontData = size === 8 ? SMALLEST_FONT : FONT_DATA[font][size];
  const known = decoded.get(source);
  if (known) return known;

  const widths = new Uint8Array(Buffer.from(source.widths, 'base64'));
  let next = 0;
  const offsets = [...widths].map((width) => {
    const offset = next;
    next += (width * size) / 8;
    return offset;
  });
  const glyphs = {
    size,
    widths,
    offsets,
    data: new Uint8Array(Buffer.from(source.data, 'base64')),
  };
  decoded.set(source, glyphs);
  return glyphs;
}

export function textWidth(codes: readonly number[], { widths, size }: GlyphSet): number {
  if (codes.length === 0) return 0;
  return codes.reduce(
    (total, code) => total + widths[glyphIndex(code)] + letterSpacing(size),
    -letterSpacing(size)
  );
}
