import type { OLEDDisplayConfig } from '../../types';
import { DEFAULT_FRAME_DELAY, MAX_OLED_FRAMES } from './oled-screen';

let sharpModule: typeof import('sharp') | null = null;
function getSharp(): typeof import('sharp') {
  if (!sharpModule) sharpModule = require('sharp');
  return sharpModule!;
}

/** One byte per pixel (0 is off) to the format of `OLEDDisplayConfig.frames`. */
export function packFrame(pixels: Uint8Array, width: number, height: number): string {
  const bytes = Buffer.alloc((width * height) / 8);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[y * width + x] > 0) bytes[(y >> 3) * width + x] |= 1 << (y & 7);
    }
  }
  return bytes.toString('base64');
}

/** The screen for an image or GIF file, whole and centered. */
export async function displayFromImage(
  file: string,
  vertical: boolean
): Promise<OLEDDisplayConfig> {
  const sharp = getSharp();
  const [width, height] = vertical ? [32, 128] : [128, 32];
  const { pages = 1, delay = [] } = await sharp(file).metadata();
  const frames: string[] = [];
  for (let page = 0; page < Math.min(pages, MAX_OLED_FRAMES); page++) {
    const pixels = await sharp(file, { page })
      .flatten({ background: '#000' })
      .resize(width, height, { fit: 'contain', background: '#000' })
      .greyscale()
      .normalise()
      .threshold(128)
      .raw()
      .toBuffer();
    frames.push(packFrame(pixels, width, height));
  }
  return {
    type: frames.length > 1 ? 'animation' : 'image',
    orientation: vertical ? 'vertical' : 'horizontal',
    frames,
    ...(frames.length > 1 ? { frameDelay: delay[0] || DEFAULT_FRAME_DELAY } : {}),
  };
}
