// Keymap validator

import { Keymap, MacroDefinition, ComboDefinition, ValidationResult } from '../../types';

// QMK key codes reference (subset - most common ones)
const VALID_KEYCODES = new Set([
  // Letters
  'KC_A', 'KC_B', 'KC_C', 'KC_D', 'KC_E', 'KC_F', 'KC_G', 'KC_H',
  'KC_I', 'KC_J', 'KC_K', 'KC_L', 'KC_M', 'KC_N', 'KC_O', 'KC_P',
  'KC_Q', 'KC_R', 'KC_S', 'KC_T', 'KC_U', 'KC_V', 'KC_W', 'KC_X',
  'KC_Y', 'KC_Z',

  // Numbers
  'KC_1', 'KC_2', 'KC_3', 'KC_4', 'KC_5', 'KC_6', 'KC_7', 'KC_8',
  'KC_9', 'KC_0',

  // Modifiers
  'KC_LCTL', 'KC_LSFT', 'KC_LALT', 'KC_LGUI',
  'KC_RCTL', 'KC_RSFT', 'KC_RALT', 'KC_RGUI',

  // Special keys
  'KC_ESC', 'KC_TAB', 'KC_ENT', 'KC_BSPC', 'KC_DEL', 'KC_SPC',
  'KC_MINS', 'KC_EQL', 'KC_LBRC', 'KC_RBRC', 'KC_BSLS',
  'KC_SCLN', 'KC_QUOT', 'KC_GRV', 'KC_COMM', 'KC_DOT', 'KC_SLSH',
  'KC_TILD', 'KC_EXLM', 'KC_AT', 'KC_HASH', 'KC_DLR', 'KC_PERC',
  'KC_CIRC', 'KC_AMPR', 'KC_ASTR', 'KC_LPRN', 'KC_RPRN',
  'KC_LCBR', 'KC_RCBR', 'KC_PIPE', 'KC_UNDS', 'KC_PLUS',
  'KC_COLN', 'KC_QUES',

  // Function keys
  'KC_F1', 'KC_F2', 'KC_F3', 'KC_F4', 'KC_F5', 'KC_F6',
  'KC_F7', 'KC_F8', 'KC_F9', 'KC_F10', 'KC_F11', 'KC_F12',

  // Navigation
  'KC_UP', 'KC_DOWN', 'KC_LEFT', 'KC_RIGHT', 'KC_RGHT',
  'KC_HOME', 'KC_END', 'KC_PGUP', 'KC_PGDN',
  'KC_PSCR', 'KC_SLCK', 'KC_PAUS', 'KC_INS',

  // Special
  'KC_CAPS', 'KC_NLCK',
  'KC_TRNS', // Transparent
  'KC_NO',   // No operation

  // Numpad
  'KC_PENT', 'KC_PMNS', 'KC_PPLS', 'KC_PAST', 'KC_PSLS',
  'KC_P1', 'KC_P2', 'KC_P3', 'KC_P4', 'KC_P5',
  'KC_P6', 'KC_P7', 'KC_P8', 'KC_P9', 'KC_P0', 'KC_PDOT',

  // Media
  'KC_MUTE', 'KC_VOLU', 'KC_VOLD',
  'KC_MPLY', 'KC_MSTP', 'KC_MPRV', 'KC_MNXT',

  // Special QMK
  'KC_LCAG', 'RESET', 'EEP_RST',
  '_______', 'XXXXXXX',
]);

/**
 * Check if a key code is valid QMK syntax. Standalone so it can be reused
 * outside the validator (e.g. the interactive key editor) without duplicating
 * the keycode table.
 */
export function isValidKeycode(code: string): boolean {
  if (VALID_KEYCODES.has(code)) {
    return true;
  }

  // Layer tap: LT(layer, key)
  if (/^LT\(\d+,\s*KC_[A-Z0-9_]+\)$/.test(code)) {
    return true;
  }

  // Mod-tap: MT(mod, key) or shortcuts like LCTL_T(KC_ESC)
  if (/^(MT|LCTL_T|LSFT_T|LALT_T|LGUI_T|RCTL_T|RSFT_T|RALT_T|RGUI_T)\([^)]+\)$/.test(code)) {
    return true;
  }

  // Momentary layer: MO(layer)
  if (/^MO\(\d+\)$/.test(code)) {
    return true;
  }

  // Toggle layer: TG(layer) or TO(layer), or one-shot layer: OSL(layer)
  if (/^T[GO]\(\d+\)$/.test(code) || /^OSL\(\d+\)$/.test(code)) {
    return true;
  }

  // Tap toggle: TT(layer)
  if (/^TT\(\d+\)$/.test(code)) {
    return true;
  }

  // Macro reference: MACRO(id) - id validity against defined macros is checked separately
  if (/^MACRO\([A-Za-z0-9_]+\)$/.test(code)) {
    return true;
  }

  // QMK modifier-wrapped keycode, e.g. LCTL(KC_S) for Ctrl+S, or one level of
  // nesting for two-modifier combos like LSFT(LCTL(KC_Z)) for Ctrl+Shift+Z
  if (/^(?:LCTL|LSFT|LALT|LGUI|RCTL|RSFT|RALT|RGUI)\((?:(?:LCTL|LSFT|LALT|LGUI|RCTL|RSFT|RALT|RGUI)\(KC_[A-Za-z0-9_]+\)|KC_[A-Za-z0-9_]+)\)$/i.test(code)) {
    return true;
  }

  // Allow custom key codes
  if (code.startsWith('CUSTOM_')) {
    return true;
  }

  return false;
}

export class KeymapValidator {
  /**
   * Validate a complete keymap
   */
  validate(keymap: Keymap): ValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Check basic structure
    if (!keymap.name || keymap.name.trim() === '') {
      errors.push('Keymap must have a name');
    }

    if (!keymap.layers || keymap.layers.length === 0) {
      errors.push('Keymap must have at least one layer');
    }

    // Validate each layer
    if (keymap.layers) {
      for (let i = 0; i < keymap.layers.length; i++) {
        const layer = keymap.layers[i];
        
        if (!layer.name || layer.name.trim() === '') {
          errors.push(`Layer ${i} must have a name`);
        }

        if (!layer.keys || !Array.isArray(layer.keys)) {
          errors.push(`Layer "${layer.name}" has invalid keys array`);
          continue;
        }

        const keyCount = layer.keys.flat().length;
        if (keyCount !== 42) {
          errors.push(`Layer "${layer.name}" has ${keyCount} keys, expected 42`);
        }

        // Validate individual key codes
        const flatKeys = layer.keys.flat();
        for (const key of flatKeys) {
          if (!this.isValidKeyCode(key)) {
            warnings.push(`Unknown key code in layer "${layer.name}": ${key}`);
          }
        }
      }
    }

    // Validate OLED config if present
    if (keymap.config?.oledConfig) {
      const oledWarnings = this.validateOLEDConfig(keymap.config.oledConfig);
      warnings.push(...oledWarnings);
    }

    // Validate macros and cross-check MACRO(id) references from layer keys
    const macroIds = new Set<string>();
    if (keymap.macros) {
      errors.push(...this.validateMacros(keymap.macros, macroIds));
    }

    if (keymap.layers) {
      for (const layer of keymap.layers) {
        if (!layer.keys || !Array.isArray(layer.keys)) continue;
        for (const key of layer.keys.flat()) {
          const match = /^MACRO\(([A-Za-z0-9_]+)\)$/.exec(key);
          if (match && !macroIds.has(match[1])) {
            errors.push(`Layer "${layer.name}" references undefined macro "${match[1]}"`);
          }
        }
      }
    }

    // Validate combos
    if (keymap.combos) {
      errors.push(...this.validateCombos(keymap.combos));
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Check if a key code is valid
   */
  private isValidKeyCode(code: string): boolean {
    return isValidKeycode(code);
  }

  /**
   * Validate macro definitions. Collects valid ids into `macroIds` for cross-referencing.
   */
  private validateMacros(macros: MacroDefinition[], macroIds: Set<string>): string[] {
    const errors: string[] = [];
    const seen = new Set<string>();

    for (const macro of macros) {
      if (!macro.id || macro.id.trim() === '') {
        errors.push('Macro must have a non-empty id');
        continue;
      }

      if (seen.has(macro.id)) {
        errors.push(`Duplicate macro id "${macro.id}"`);
        continue;
      }
      seen.add(macro.id);
      macroIds.add(macro.id);

      if (!macro.name || macro.name.trim() === '') {
        errors.push(`Macro "${macro.id}" must have a name`);
      }

      if (macro.type === 'text') {
        if (!macro.text || macro.text.length === 0) {
          errors.push(`Macro "${macro.id}" has type "text" but no text`);
        }
      } else if (macro.type === 'tap-sequence') {
        if (!macro.sequence || macro.sequence.length === 0) {
          errors.push(`Macro "${macro.id}" has type "tap-sequence" but no sequence`);
        } else {
          for (const code of macro.sequence) {
            if (!isValidKeycode(code)) {
              errors.push(`Macro "${macro.id}" has invalid keycode in sequence: ${code}`);
            }
          }
        }
      } else {
        errors.push(`Macro "${macro.id}" has unknown type "${macro.type}"`);
      }
    }

    return errors;
  }

  /**
   * Validate combo definitions.
   */
  private validateCombos(combos: ComboDefinition[]): string[] {
    const errors: string[] = [];

    combos.forEach((combo, index) => {
      const label = combo.name || `#${index}`;

      if (!combo.keys || combo.keys.length < 2) {
        errors.push(`Combo "${label}" must have at least 2 keys`);
      } else {
        for (const key of combo.keys) {
          if (!isValidKeycode(key)) {
            errors.push(`Combo "${label}" has invalid keycode: ${key}`);
          }
        }
      }

      if (!combo.output || !isValidKeycode(combo.output)) {
        errors.push(`Combo "${label}" has invalid output keycode: ${combo.output}`);
      }
    });

    return errors;
  }

  /**
   * Validate OLED configuration
   */
  private validateOLEDConfig(config: any): string[] {
    const warnings: string[] = [];

    if (config.leftDisplay?.type === 'custom' && !config.leftDisplay.content && !config.leftDisplay.text) {
      warnings.push('Left OLED display type is "custom" but no content or text provided');
    }

    if (config.rightDisplay?.type === 'custom' && !config.rightDisplay.content && !config.rightDisplay.text) {
      warnings.push('Right OLED display type is "custom" but no content or text provided');
    }

    if (config.rotation && ![0, 90, 180, 270].includes(config.rotation)) {
      warnings.push(`Invalid OLED rotation: ${config.rotation}. Must be 0, 90, 180, or 270`);
    }

    return warnings;
  }
}

// Export singleton instance
export const keymapValidator = new KeymapValidator();
