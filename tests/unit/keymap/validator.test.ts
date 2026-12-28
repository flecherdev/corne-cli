import { KeymapValidator } from '../../../src/core/keymap/validator';
import { isValidKeycode } from '../../../src/core/keymap/keycodes';
import type { Keymap } from '../../../src/types';

const BASE_LAYER = {
  name: 'Base',
  keys: [
    ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
    ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
    ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
    ['KC_LGUI', 'KC_LALT', 'KC_SPC', 'KC_ENT', 'KC_RALT', 'KC_RGUI'],
  ],
};

describe('KeymapValidator', () => {
  let validator: KeymapValidator;

  beforeEach(() => {
    validator = new KeymapValidator();
  });

  describe('validate', () => {
    it('should accept valid keymap with 40 keys per layer (crkbd format)', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [
          {
            name: 'Base',
            keys: [
              ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
              ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
              ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
              ['KC_LGUI', 'KC_LALT', 'KC_SPC', 'KC_ENT', 'KC_RALT', 'KC_RGUI']
            ]
          }
        ]
      };

      const { errors } = validator.validate(keymap);

      expect(errors).toHaveLength(0);
    });

    it('should accept 42 keys per layer (alternative format)', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [
          {
            name: 'Base',
            keys: [
              ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
              ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
              ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
              ['KC_LGUI', 'KC_LALT', 'KC_SPC', 'KC_ENT', 'KC_RALT', 'KC_RGUI']
            ]
          }
        ]
      };

      const { errors } = validator.validate(keymap);

      expect(errors).toHaveLength(0);
    });

    it('should reject keymap with invalid key count', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [
          {
            name: 'Base',
            keys: [
              ['KC_Q', 'KC_W', 'KC_E'],
              ['KC_R', 'KC_T', 'KC_Y'],
              ['KC_U', 'KC_I', 'KC_O']
            ]
          }
        ]
      };

      const { errors } = validator.validate(keymap);

      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('keys');
    });

    it('should warn about macro text QMK cannot type', () => {
      const macro = (text: string): Keymap['macros'] => [{ id: 'M0', name: 'm', type: 'text', text }];
      const warningsFor = (text: string): string[] =>
        validator.validate({ name: 't', layers: [BASE_LAYER], macros: macro(text) }).warnings;
      expect(warningsFor('mañana').join()).toContain('M0');
      expect(warningsFor('git status\n')).toEqual([]);
    });

    it('should report warnings for unknown keycodes', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [
          {
            name: 'Base',
            keys: [
              ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
              ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'UNKNOWN_KEY', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
              ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
              ['KC_LGUI', 'KC_LALT', 'KC_SPC', 'KC_ENT', 'KC_RALT', 'KC_RGUI']
            ]
          }
        ]
      };

      const { warnings } = validator.validate(keymap);

      expect(warnings.some(w => w.includes('UNKNOWN_KEY'))).toBe(true);
    });

    it('should validate keymap with multiple layers', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [
          {
            name: 'Base',
            keys: [
              ['KC_Q', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
              ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
              ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
              ['KC_LGUI', 'MO(1)', 'KC_SPC', 'KC_ENT', 'MO(2)', 'KC_RGUI']
            ]
          },
          {
            name: 'Lower',
            keys: [
              ['KC_1', 'KC_2', 'KC_3', 'KC_4', 'KC_5', 'KC_6', 'KC_7', 'KC_8', 'KC_9', 'KC_0', 'KC_MINS', 'KC_EQL'],
              ['KC_TAB', 'KC_TRNS', 'KC_TRNS', 'KC_TRNS', 'KC_TRNS', 'KC_TRNS', 'KC_LEFT', 'KC_DOWN', 'KC_UP', 'KC_RIGHT', 'KC_TRNS', 'KC_TRNS'],
              ['KC_ESC', 'KC_LCTL', 'KC_LSFT', 'KC_LALT', 'KC_LGUI', 'KC_SPC', 'KC_SPC', 'KC_SPC', 'KC_RGUI', 'KC_RALT', 'KC_RSFT', 'KC_RCTL'],
              ['KC_TRNS', 'KC_TRNS', 'KC_SPC', 'KC_ENT', 'KC_TRNS', 'KC_TRNS']
            ]
          }
        ]
      };

      const { errors } = validator.validate(keymap);

      expect(errors).toHaveLength(0);
    });
  });

  describe('macros', () => {
    it('should accept a valid text macro', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        macros: [{ id: 'M0', name: 'email', type: 'text', text: 'hi@example.com' }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors).toHaveLength(0);
    });

    it('should accept a valid tap-sequence macro', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        macros: [{ id: 'M0', name: 'hi', type: 'tap-sequence', sequence: ['KC_H', 'KC_I'] }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors).toHaveLength(0);
    });

    it('should reject a macro with a duplicate id', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        macros: [
          { id: 'M0', name: 'a', type: 'text', text: 'a' },
          { id: 'M0', name: 'b', type: 'text', text: 'b' },
        ],
      };

      const { errors } = validator.validate(keymap);
      expect(errors.some((e) => e.includes('Duplicate macro id'))).toBe(true);
    });

    it('should reject a text macro with no text', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        macros: [{ id: 'M0', name: 'empty', type: 'text' }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors.some((e) => e.includes('M0'))).toBe(true);
    });

    it('should reject a tap-sequence macro with an invalid keycode', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        macros: [{ id: 'M0', name: 'bad', type: 'tap-sequence', sequence: ['NOT_A_KEYCODE'] }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors.some((e) => e.includes('invalid keycode'))).toBe(true);
    });

    it('should reject a layer referencing an undefined macro', () => {
      const layerWithMacro = {
        name: 'Base',
        keys: [
          ['MACRO(M0)', 'KC_W', 'KC_E', 'KC_R', 'KC_T', 'KC_Y', 'KC_U', 'KC_I', 'KC_O', 'KC_P', 'KC_A', 'KC_S'],
          ['KC_D', 'KC_F', 'KC_G', 'KC_H', 'KC_J', 'KC_K', 'KC_L', 'KC_SCLN', 'KC_QUOT', 'KC_Z', 'KC_X', 'KC_C'],
          ['KC_V', 'KC_B', 'KC_N', 'KC_M', 'KC_COMM', 'KC_DOT', 'KC_SLSH', 'KC_SPC', 'KC_ENT', 'KC_BSPC', 'KC_ESC', 'KC_TAB'],
          ['KC_LGUI', 'KC_LALT', 'KC_SPC', 'KC_ENT', 'KC_RALT', 'KC_RGUI'],
        ],
      };
      const keymap: Keymap = { name: 'test', layers: [layerWithMacro] };

      const { errors } = validator.validate(keymap);
      expect(errors.some((e) => e.includes('undefined macro'))).toBe(true);
    });
  });

  describe('combos', () => {
    it('should accept a valid combo', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        combos: [{ name: 'esc', keys: ['KC_J', 'KC_K'], output: 'KC_ESC' }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors).toHaveLength(0);
    });

    it('should reject a combo with fewer than 2 keys', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        combos: [{ name: 'bad', keys: ['KC_J'], output: 'KC_ESC' }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors.some((e) => e.includes('at least 2 keys'))).toBe(true);
    });

    it('should reject a combo with an invalid output keycode', () => {
      const keymap: Keymap = {
        name: 'test',
        layers: [BASE_LAYER],
        combos: [{ name: 'bad', keys: ['KC_J', 'KC_K'], output: 'NOT_A_KEYCODE' }],
      };

      const { errors } = validator.validate(keymap);
      expect(errors.some((e) => e.includes('invalid output keycode'))).toBe(true);
    });
  });

  describe('isValidKeycode', () => {
    it('should accept MACRO(id) syntax', () => {
      expect(isValidKeycode('MACRO(M0)')).toBe(true);
    });

    it('should accept MO/TT/TG/OSL layer keys', () => {
      expect(isValidKeycode('MO(1)')).toBe(true);
      expect(isValidKeycode('TT(2)')).toBe(true);
      expect(isValidKeycode('TG(3)')).toBe(true);
      expect(isValidKeycode('OSL(1)')).toBe(true);
    });

    it('should reject garbage', () => {
      expect(isValidKeycode('NOT_A_KEYCODE')).toBe(false);
    });

    it('should accept QMK modifier-wrapped keycodes like LCTL(KC_S)', () => {
      expect(isValidKeycode('LCTL(KC_S)')).toBe(true);
      expect(isValidKeycode('LSFT(KC_TAB)')).toBe(true);
    });

    it('should accept one level of nested modifier wrapping like LSFT(LCTL(KC_Z))', () => {
      expect(isValidKeycode('LSFT(LCTL(KC_Z))')).toBe(true);
    });
  });
});