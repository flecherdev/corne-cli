import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import sharp from 'sharp';
import {
  KeymapGenerator,
  KeymapValidator,
  displayFromImage,
  drawScreen,
  encodeText,
  loadBundledTemplate,
  packFrame,
  previewScreen,
  screenOf,
} from '../../../src/core/keymap';
import type { Keymap, OLEDConfig, OLEDDisplayConfig } from '../../../src/types';

const STATE = { key: 'A', trail: '', layer: 'Base', wpm: 60, caps: false };
const FRAME = Buffer.alloc(512, 0xa5).toString('base64');

/** Rows and columns with something lit. */
function inkOf(
  frame: Uint8Array,
  width: number
): { top: number; bottom: number; left: number; right: number } {
  const lit: [number, number][] = [];
  frame.forEach((byte, i) => {
    for (let bit = 0; bit < 8; bit++) {
      if ((byte >> bit) & 1) lit.push([i % width, Math.floor(i / width) * 8 + bit]);
    }
  });
  const xs = lit.map(([x]) => x);
  const ys = lit.map(([, y]) => y);
  return {
    top: Math.min(...ys),
    bottom: Math.max(...ys),
    left: Math.min(...xs),
    right: Math.max(...xs),
  };
}

const draw = (display: OLEDDisplayConfig, state = {}): ReturnType<typeof inkOf> => {
  const screen = screenOf(display);
  return inkOf(drawScreen(screen, { ...STATE, ...state }), screen.width);
};

describe('OLED screens', () => {
  it('draws the last key big and centered', () => {
    const { top, bottom, left, right } = draw({ type: 'keys' });
    expect(bottom - top + 1).toBeGreaterThanOrEqual(24);
    expect(Math.abs(left - (127 - right))).toBeLessThanOrEqual(1);
  });

  it('uses the whole height of a vertical screen', () => {
    const { top, bottom } = draw({ type: 'keys', orientation: 'vertical' });
    expect(bottom - top + 1).toBeGreaterThanOrEqual(36);
  });

  it('shrinks what does not fit', () => {
    const { left, right, top, bottom } = draw(
      { type: 'keys', font: 'mono' },
      { key: 'Ctrl+Shift+Z' }
    );
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThan(128);
    expect(bottom - top).toBeLessThan(24);
  });

  it('keeps the end of what is being typed', () => {
    const screen = screenOf({ type: 'keys', trail: true });
    const long = drawScreen(screen, { ...STATE, trail: 'aaaaaaaaaaaaaaaaaaaaz' });
    expect(long).toEqual(drawScreen(screen, { ...STATE, trail: 'bbbbbaaaaaaaaaaaaaaaz' }));
    expect(long).not.toEqual(drawScreen(screen, { ...STATE, trail: 'aaaaaaaaaaaaaaaaaaaaa' }));
  });

  it('knows the Spanish characters and arrows, and falls back for the rest', () => {
    expect(encodeText('añ€→')).toEqual([0x61, 0xf1, 0x80, 0x1a]);
    expect(encodeText('ê漢')).toEqual(encodeText('e?'));
  });

  it('reads the orientation of older profiles from their rotation', () => {
    expect(screenOf({ type: 'keys' }, 270)).toMatchObject({ width: 32, height: 128, flip: false });
    expect(screenOf({ type: 'keys' }, 180)).toMatchObject({ width: 128, height: 32, flip: true });
  });

  it('previews pictures as they are and text with sample keys', () => {
    expect(
      previewScreen({ type: 'animation', frames: [FRAME, FRAME], frameDelay: 80 }, [])
    ).toEqual({
      width: 128,
      height: 32,
      frameDelay: 80,
      frames: [FRAME, FRAME],
    });
    expect(previewScreen({ type: 'keys' }, ['Base']).frames.length).toBeGreaterThan(5);
    expect(previewScreen({ type: 'layer' }, ['Base', 'Nav']).frames).toHaveLength(2);
  });

  it('packs pixels in vertical bytes', () => {
    const pixels = new Uint8Array(128 * 32);
    pixels[0] = 255;
    pixels[9 * 128 + 3] = 255;
    const bytes = Buffer.from(packFrame(pixels, 128, 32), 'base64');
    expect(bytes).toHaveLength(512);
    expect([bytes[0], bytes[128 + 3]]).toEqual([0b1, 0b10]);
  });

  it('converts an image file', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'corne-oled-'));
    const file = path.join(dir, 'half.png');
    const white = await sharp({
      create: { width: 64, height: 32, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    await sharp({ create: { width: 128, height: 32, channels: 3, background: '#000' } })
      .composite([{ input: white, left: 0, top: 0 }])
      .png()
      .toFile(file);
    const { type, frames = [] } = await displayFromImage(file, false);
    const bytes = Buffer.from(frames[0], 'base64');
    expect([type, frames.length, bytes[0], bytes[63], bytes[64]]).toEqual([
      'image',
      1,
      0xff,
      0xff,
      0,
    ]);
    await fs.rm(dir, { recursive: true, force: true });
  });
});

describe('OLED firmware', () => {
  const generator = new KeymapGenerator();
  let template: Keymap;
  beforeAll(async () => {
    template = await loadBundledTemplate('qwerty');
  });
  const withOled = (oled: Partial<OLEDConfig>): Keymap => ({
    ...template,
    config: {
      ...template.config,
      oledConfig: {
        enabled: true,
        leftDisplay: { type: 'none' },
        rightDisplay: { type: 'none' },
        ...oled,
      },
    },
  });
  const generate = (oled: Partial<OLEDConfig>): string =>
    generator.generate(withOled(oled), { keyboard: 'crkbd' });

  it('sends the keys to the other half', () => {
    const source = generate({ rightDisplay: { type: 'keys' } });
    expect(source).toContain('corne_record_key(keycode, record);');
    expect(source).toContain('transaction_rpc_send(CORNE_OLED_SYNC');
    expect(generator.getConfigH(withOled({}))).toContain(
      '#define SPLIT_TRANSACTION_IDS_USER CORNE_OLED_SYNC'
    );
  });

  it('records the key before Spanish AltGr swallows it', () => {
    const source = generate({ leftDisplay: { type: 'keys' } });
    const body = source.slice(source.indexOf('bool process_record_user'));
    expect(body.indexOf('corne_record_key')).toBeLessThan(body.indexOf('process_spanish_altgr'));
  });

  it('does not record keys when no screen shows them', () => {
    expect(
      generate({ leftDisplay: { type: 'layer' }, rightDisplay: { type: 'wpm' } })
    ).not.toContain('corne_record_key');
  });

  it('gives each half its own content', () => {
    const source = generate({
      leftDisplay: { type: 'custom', text: ['Uno'] },
      rightDisplay: { type: 'animation', frames: [FRAME, FRAME], frameDelay: 90 },
    });
    expect(source).toContain('CORNE_LINE_TEXT, 16, 8, 0, "Uno"');
    expect(source).toContain('corne_right_frames[timer_read32() / 90 % 2 * 512]');
  });

  it('leaves a screen that is off blank, whatever the other shows', () => {
    const source = generate({ leftDisplay: { type: 'layer' } });
    expect(source).toContain('} else {\n        oled_clear();');
  });

  it('only includes the fonts and sizes in use', () => {
    const source = generate({ leftDisplay: { type: 'layer', font: 'pixel', size: 24 } });
    expect(source).toContain('corne_pixel_24_data');
    expect(source).not.toContain('corne_pixel_32_data');
    expect(source).not.toContain('corne_condensed');
  });

  it('turns the screens off after the timeout, or never', () => {
    expect(generate({ timeout: 30 })).toContain('last_input_activity_elapsed() > 30000');
    expect(generate({ timeout: 0 })).not.toContain('last_input_activity_elapsed');
  });

  it('erases the keys when asked to', () => {
    const leftDisplay: OLEDDisplayConfig = { type: 'keys' };
    expect(generate({ leftDisplay, clearKeysAfter: 5 })).toContain(
      'timer_elapsed32(corne_key_at) > 5000'
    );
    expect(generate({ leftDisplay })).not.toContain('timer_elapsed32(corne_key_at)');
  });

  it('warns about screens that would stay blank', () => {
    const { warnings } = new KeymapValidator().validate(
      withOled({ leftDisplay: { type: 'custom', text: [' '] }, rightDisplay: { type: 'image' } })
    );
    expect(warnings).toEqual([
      expect.stringContaining('Left OLED'),
      expect.stringContaining('Right OLED'),
    ]);
  });
});
