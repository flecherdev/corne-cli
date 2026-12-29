import { KeymapGenerator } from '../../../src/core/keymap/generator';
import { generateSpanishAltGr } from '../../../src/core/keymap/spanish';
import type { Keymap } from '../../../src/types';

const keymap = (changes: Partial<Keymap> = {}): Keymap => ({
  name: 'test',
  layers: [{ name: 'Base', keys: [['KC_N', 'KC_RALT']] }],
  config: { spanishAltGr: true },
  ...changes,
});
const generate = (source: Keymap): string =>
  new KeymapGenerator().generate(source, { keyboard: 'crkbd' });

describe('Spanish AltGr', () => {
  it('uses the Windows-1252 code of each character', () => {
    // Same as Latin-1 for everything here but the euro. Some Node versions decode it wrong.
    const decode = (code: string): string =>
      code === '128' ? '€' : Buffer.from([Number(code)]).toString('latin1');
    const rows = [
      ...generateSpanishAltGr()
        .join('\n')
        .matchAll(/\{KC_\w+, (\d+), (\d+)\}, \/\/ (\S)(?: (\S))?/g),
    ];

    expect(rows.length).toBeGreaterThan(10);
    for (const [, plain, shifted, plainChar, shiftedChar = plainChar] of rows) {
      expect(decode(plain) + decode(shifted)).toBe(plainChar + shiftedChar);
    }
  });

  it('covers ñ, every accented vowel and the opening signs', () => {
    const source = generateSpanishAltGr().join('\n');
    for (const char of 'ñÑáéíóúüÁÉÍÓÚÜ¿¡') expect(source).toContain(char);
  });

  it('is only generated when the profile asks for it', () => {
    expect(generate(keymap())).toContain('process_spanish_altgr(keycode, record)');
    expect(generate(keymap({ config: {} }))).not.toContain('process_spanish_altgr');
  });

  it('shares one process_record_user with the macros', () => {
    const source = generate(
      keymap({ macros: [{ id: 'M0', name: 'hi', type: 'text', text: 'hi' }] })
    );

    expect(source.match(/bool process_record_user/g)).toHaveLength(1);
    expect(source).toContain('SEND_STRING("hi")');
    expect(source.indexOf('static bool process_spanish_altgr')).toBeLessThan(
      source.indexOf('bool process_record_user')
    );
  });
});
