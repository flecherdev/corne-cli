// Rasterizes the OLED fonts into src/core/keymap/oled-font-data.ts.
//
// Only needed to change a font or add characters; the result is checked in. It takes the
// folder with the TTF files (see FONTS) and needs Playwright, which is not a dependency:
//   npx -y -p playwright node scripts/build-oled-fonts.mjs <folder>
//
// Tiny5 and Barlow Condensed come from github.com/google/fonts, JetBrains Mono from
// github.com/JetBrains/JetBrainsMono. All are under the SIL Open Font License 1.1.

import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const EXTRA = [...'ñÑáéíóúüÁÉÍÓÚÜ¿¡€°«»←↑→↓'];
const CHARS = [...ASCII, ...EXTRA];

/** Barlow has no arrows and borrows them from `mono`. `capHeight` is a fraction of the em; `pixel` is the em size of one dot in a pixel font. */
const FONTS = {
  condensed: { file: 'BarlowCondensed-Bold.ttf', capHeight: 0.7 },
  mono: { file: 'JetBrainsMono-Bold.ttf', capHeight: 0.73 },
  pixel: { file: 'Tiny5-Regular.ttf', capHeight: 0.625, pixel: 0.125 },
};
const LARGE_SIZES = [16, 24, 32, 48];
/** Fraction of the cell a capital letter takes; the rest is for accents and descenders. */
const CAP_RATIO = 0.78;

const [folder] = process.argv.slice(2);
if (!folder)
  throw new Error('Usage: node scripts/build-oled-fonts.mjs <folder with the TTF files>');

const browser = await chromium.launch();
const page = await browser.newPage();

async function load(name, file) {
  const base64 = readFileSync(join(folder, file)).toString('base64');
  await page.evaluate(
    async ([family, data]) => {
      const face = new FontFace(family, `url(data:font/ttf;base64,${data})`);
      document.fonts.add(await face.load());
    },
    [name, base64]
  );
}

/** Vertical bytes, page by page, of every character: the layout SSD1306 screens use. */
function rasterize(name, size) {
  const { capHeight, pixel } = FONTS[name];
  const cap = size * CAP_RATIO;
  // Pixel fonts only stay sharp at whole multiples of their dot.
  const em = pixel ? Math.max(1, Math.floor(size / 6)) / pixel : cap / capHeight;
  const baseline = Math.round(
    Math.min(em * capHeight + Math.max(1, (size - em * capHeight) * 0.3), size)
  );

  return page.evaluate(
    ([family, chars, cell, fontSize, base, dot]) => {
      const SCALE = dot ? 1 : 8;
      const PAD = 16;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d', { willReadFrequently: true });
      const inkOf = (char, px) => {
        const font = `${px * SCALE}px ${family}, mono`;
        context.font = font;
        const width = Math.ceil(context.measureText(char).width / SCALE) + PAD * 2;
        const height = cell + PAD * 2;
        canvas.width = width * SCALE;
        canvas.height = height * SCALE;
        context.font = font;
        context.fillText(char, PAD * SCALE, (PAD + base) * SCALE);
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        const lit = [];
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            let ink = 0;
            for (let dy = 0; dy < SCALE; dy++) {
              for (let dx = 0; dx < SCALE; dx++) {
                ink += data[((y * SCALE + dy) * canvas.width + x * SCALE + dx) * 4 + 3];
              }
            }
            if (ink >= 127 * SCALE * SCALE) lit.push([x, y]);
          }
        }
        return lit;
      };
      // A smooth font shrinks to keep accented capitals on the baseline. A pixel font would
      // lose whole dots, so there they only have to fit and move down below.
      const overflows = (lit) => {
        const ys = lit.map(([, y]) => y);
        const top = Math.min(...ys);
        return Math.max(...ys) - top >= cell || (!dot && top < PAD);
      };
      const glyphs = chars.map((char) => {
        let lit = inkOf(char, fontSize);
        if (lit.length === 0) return { width: Math.max(1, Math.round(cell / 5)), bytes: null };
        for (let px = fontSize; overflows(lit); ) {
          px = dot ? px - dot : px * 0.98;
          lit = inkOf(char, px);
        }

        const xs = lit.map(([x]) => x);
        const ys = lit.map(([, y]) => y);
        const [left, right, top, bottom] = [
          Math.min(...xs),
          Math.max(...xs),
          Math.min(...ys),
          Math.max(...ys),
        ];
        // Accents and descenders that stick out of the cell move the whole character.
        const shift = top < PAD ? PAD - top : bottom >= PAD + cell ? PAD + cell - 1 - bottom : 0;
        const glyphWidth = right - left + 1;
        const bytes = new Array((glyphWidth * cell) / 8).fill(0);
        for (const [x, y] of lit) {
          const row = y - PAD + shift;
          bytes[(row >> 3) * glyphWidth + x - left] |= 1 << (row & 7);
        }
        return { width: glyphWidth, bytes };
      });
      return {
        widths: glyphs.map(({ width }) => width),
        data: glyphs.flatMap(({ width, bytes }) => bytes ?? new Array((width * cell) / 8).fill(0)),
      };
    },
    [name, CHARS, size, em, baseline, pixel ? 1 / pixel : 0]
  );
}

const lines = [
  '// Generated by scripts/build-oled-fonts.mjs. Do not edit.',
  '//',
  '// Bitmaps of these fonts, all under the SIL Open Font License 1.1 (https://openfontlicense.org):',
  '//   Barlow Condensed: Copyright 2017 The Barlow Project Authors (https://github.com/jpt/barlow)',
  '//   JetBrains Mono: Copyright 2020 The JetBrains Mono Project Authors (https://github.com/JetBrains/JetBrainsMono)',
  '//   Tiny5: Copyright 2022-2024 The Tiny5 Project Authors (https://github.com/Gissio/font_tiny5)',
  '',
  '/** Characters after ASCII, in the order their bitmaps follow. */',
  `export const EXTRA_CHARS = '${EXTRA.join('')}';`,
  '',
  '/** Base64 of one width per character, and of their bitmaps one after the other. */',
  'export interface FontData {',
  '  widths: string;',
  '  data: string;',
  '}',
  '',
];
const emit = async (font, size) => {
  const { widths, data } = await rasterize(font, size);
  return `{ widths: '${Buffer.from(widths).toString('base64')}', data: '${Buffer.from(data).toString('base64')}' }`;
};

for (const [name, { file }] of Object.entries(FONTS)) await load(name, file);
lines.push('/** The only one legible at 8 px, so every font uses it for that size. */');
lines.push(`export const SMALLEST_FONT: FontData = ${await emit('pixel', 8)};`, '');
lines.push('export const FONT_DATA = {');
for (const name of Object.keys(FONTS)) {
  lines.push(`  ${name}: {`);
  for (const size of LARGE_SIZES) lines.push(`    ${size}: ${await emit(name, size)},`);
  lines.push('  },');
}
lines.push('} as const;', '');
writeFileSync(new URL('../src/core/keymap/oled-font-data.ts', import.meta.url), lines.join('\n'));
await browser.close();
