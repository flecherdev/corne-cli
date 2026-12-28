import {
  KEYCODE_CATALOG,
  decodeKeycode,
  encodeKeycode,
  isValidKeycode,
  toQmkSource,
} from '../../../src/core/keymap/keycodes';

describe('keycodes', () => {
  it('has no repeated names or values', () => {
    const names = KEYCODE_CATALOG.flatMap((k) => [k.code, ...k.aliases, ...k.legacy]);
    const values = KEYCODE_CATALOG.map((k) => k.value);
    expect(new Set(names).size).toBe(names.length);
    expect(new Set(values).size).toBe(values.length);
  });

  it.each([
    // Values taken from compiling the same expressions against qmk_firmware's headers.
    ['KC_A', 0x0004],
    ['KC_EXLM', 0x021e],
    ['LCTL(KC_S)', 0x0116],
    ['LSFT(LCTL(KC_Z))', 0x031d],
    ['LGUI_T(KC_A)', 0x2804],
    ['RSFT_T(KC_J)', 0x320d],
    ['MT(MOD_LCTL|MOD_LSFT,KC_ESC)', 0x2329],
    ['LT(3,KC_SPC)', 0x432c],
    ['MO(1)', 0x5221],
    ['TO(2)', 0x5202],
    ['TG(3)', 0x5263],
    ['TT(4)', 0x52c4],
    ['OSL(5)', 0x5285],
    ['QK_BOOT', 0x7c00],
  ])('encodes and decodes %s', (code, value) => {
    expect(encodeKeycode(code)).toBe(value);
    expect(decodeKeycode(value)).toBe(code);
  });

  it('decodes every 16-bit value to something that encodes back to it', () => {
    for (let value = 0; value <= 0xffff; value++) {
      if (encodeKeycode(decodeKeycode(value)) !== value) throw new Error(`0x${value.toString(16)} does not round-trip`);
    }
  });

  it.each([
    ['RESET', 'QK_BOOT'],
    ['EEP_RST', 'EE_CLR'],
    ['KC_SLCK', 'KC_SCRL'],
    ['KC_NLCK', 'KC_NUM'],
    ['KC_WH_U', 'MS_WHLU'],
    ['KC_BTN1', 'MS_BTN1'],
    ['LT(1, RESET)', null],
    ['LCTL(KC_WH_U)', 'LCTL(MS_WHLU)'],
  ])('rewrites the removed name %s as %s', (legacy, current) => {
    expect(toQmkSource(legacy)).toBe(current);
  });

  it.each(['KC_FOO', 'LT(16,KC_A)', 'MO(32)', 'LSFT_T(KC_EXLM)', 'LCTL(MO(1))', 'MT(LCTL,KC_A)', '0x12345', ''])(
    'rejects %p',
    (code) => {
      expect(isValidKeycode(code)).toBe(false);
    }
  );

  it('numbers macros by their order in the profile', () => {
    expect(encodeKeycode('MACRO(B)', ['A', 'B'])).toBe(0x7e41);
    expect(decodeKeycode(0x7e41, ['A', 'B'])).toBe('MACRO(B)');
    expect(encodeKeycode('MACRO(C)', ['A', 'B'])).toBeNull();
  });
});
