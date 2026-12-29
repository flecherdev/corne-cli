// Keymap validator

import { Keymap, MacroDefinition, ComboDefinition, OLEDConfig, ValidationResult } from '../../types';
import { isValidKeycode, macroIdOf } from './keycodes';
import { isValidProfileName } from './manager';
import { OLED_FRAME_BYTES, decodeFrame } from './oled-screen';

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
    } else if (!isValidProfileName(keymap.name)) {
      errors.push(`Invalid keymap name "${keymap.name}": use letters, numbers, "-", "_", "." or spaces`);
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
          if (!isValidKeycode(key)) {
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
      for (const macro of keymap.macros) {
        // SEND_STRING types key by key and only knows the characters of a US keyboard.
        if (/[^\t\n\r\x20-\x7e]/.test(macro.text ?? '')) {
          warnings.push(`Macro "${macro.id}" has characters QMK cannot type (accents, ñ, emoji)`);
        }
      }
    }

    if (keymap.layers) {
      for (const layer of keymap.layers) {
        if (!layer.keys || !Array.isArray(layer.keys)) continue;
        for (const key of layer.keys.flat()) {
          const macroId = macroIdOf(key);
          if (macroId !== null && !macroIds.has(macroId)) {
            errors.push(`Layer "${layer.name}" references undefined macro "${macroId}"`);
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
  private validateOLEDConfig(config: OLEDConfig): string[] {
    const warnings: string[] = [];

    for (const [side, display] of [['Left', config.leftDisplay], ['Right', config.rightDisplay]] as const) {
      if (display?.type === 'custom' && !display.text?.some((line) => line.trim() !== '')) {
        warnings.push(`${side} OLED display type is "custom" but no text provided`);
      }
      if (display?.type !== 'image' && display?.type !== 'animation') continue;
      const frames = display.frames ?? [];
      if (frames.length === 0) {
        warnings.push(`${side} OLED display has no image: it will stay blank`);
      } else if (frames.some((frame) => decodeFrame(frame) === null)) {
        warnings.push(`${side} OLED display has frames that are not ${OLED_FRAME_BYTES} bytes: they will be skipped`);
      }
    }

    if (config.rotation && ![0, 90, 180, 270].includes(config.rotation)) {
      warnings.push(`Invalid OLED rotation: ${config.rotation}. Must be 0, 90, 180, or 270`);
    }

    return warnings;
  }
}

// Export singleton instance
export const keymapValidator = new KeymapValidator();
