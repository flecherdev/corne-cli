import type { Keymap, Layer, MacroDefinition, ComboDefinition, OLEDDisplayConfig } from '../../types';

export interface KeymapGeneratorOptions {
  keyboard: string;
  layout?: string;
  includeComments?: boolean;
  via?: boolean;
}

export function getDefaultLayoutMacro(keyboard: string): string {
  const name = keyboard.toLowerCase().replace(/\/rev\d+$/, '');
  const layoutMap: Record<string, string> = {
    'crkbd': 'LAYOUT_split_3x6_3',
    'corne': 'LAYOUT_split_3x6_3',
    'lily58': 'LAYOUT',
    'kyria': 'LAYOUT',
    'sofle': 'LAYOUT',
    'helix': 'LAYOUT',
    'iris': 'LAYOUT',
    'ferris': 'LAYOUT',
  };
  return layoutMap[name] || 'LAYOUT';
}

export class KeymapGenerator {
  private keycodes: Map<string, string>;

  constructor() {
    this.keycodes = new Map([
      ['KC_ESC', 'KC_ESC'],
      ['KC_TAB', 'KC_TAB'],
      ['KC_ENT', 'KC_ENT'],
      ['KC_BSPC', 'KC_BSPC'],
      ['KC_ESC', 'KC_ESC'],
      ['KC_CAPS', 'KC_CAPS'],
      ['KC_LSFT', 'KC_LSFT'],
      ['KC_RSFT', 'KC_RSFT'],
      ['KC_LCTL', 'KC_LCTL'],
      ['KC_LALT', 'KC_LALT'],
      ['KC_LGUI', 'KC_LGUI'],
      ['KC_RCTL', 'KC_RCTL'],
      ['KC_RALT', 'KC_RALT'],
      ['KC_RGUI', 'KC_RGUI'],
      ['KC_SPC', 'KC_SPC'],
      ['KC_Q', 'KC_Q'],
      ['KC_W', 'KC_W'],
      ['KC_E', 'KC_E'],
      ['KC_R', 'KC_R'],
      ['KC_T', 'KC_T'],
      ['KC_Y', 'KC_Y'],
      ['KC_U', 'KC_U'],
      ['KC_I', 'KC_I'],
      ['KC_O', 'KC_O'],
      ['KC_P', 'KC_P'],
      ['KC_A', 'KC_A'],
      ['KC_S', 'KC_S'],
      ['KC_D', 'KC_D'],
      ['KC_F', 'KC_F'],
      ['KC_G', 'KC_G'],
      ['KC_H', 'KC_H'],
      ['KC_J', 'KC_J'],
      ['KC_K', 'KC_K'],
      ['KC_L', 'KC_L'],
      ['KC_Z', 'KC_Z'],
      ['KC_X', 'KC_X'],
      ['KC_C', 'KC_C'],
      ['KC_V', 'KC_V'],
      ['KC_B', 'KC_B'],
      ['KC_N', 'KC_N'],
      ['KC_M', 'KC_M'],
      ['KC_1', 'KC_1'],
      ['KC_2', 'KC_2'],
      ['KC_3', 'KC_3'],
      ['KC_4', 'KC_4'],
      ['KC_5', 'KC_5'],
      ['KC_6', 'KC_6'],
      ['KC_7', 'KC_7'],
      ['KC_8', 'KC_8'],
      ['KC_9', 'KC_9'],
      ['KC_0', 'KC_0'],
      ['KC_MINS', 'KC_MINS'],
      ['KC_EQL', 'KC_EQL'],
      ['KC_GRV', 'KC_GRV'],
      ['KC_TILD', 'KC_TILD'],
      ['KC_EXLM', 'KC_EXLM'],
      ['KC_AT', 'KC_AT'],
      ['KC_HASH', 'KC_HASH'],
      ['KC_DLR', 'KC_DLR'],
      ['KC_PERC', 'KC_PERC'],
      ['KC_CIRC', 'KC_CIRC'],
      ['KC_AMPR', 'KC_AMPR'],
      ['KC_ASTR', 'KC_ASTR'],
      ['KC_LPRN', 'KC_LPRN'],
      ['KC_RPRN', 'KC_RPRN'],
      ['KC_SCLN', 'KC_SCLN'],
      ['KC_QUOT', 'KC_QUOT'],
      ['KC_COMM', 'KC_COMM'],
      ['KC_DOT', 'KC_DOT'],
      ['KC_SLSH', 'KC_SLSH'],
      ['KC_BSLS', 'KC_BSLS'],
      ['KC_LBRC', 'KC_LBRC'],
      ['KC_RBRC', 'KC_RBRC'],
      ['KC_LCBR', 'KC_LCBR'],
      ['KC_RCBR', 'KC_RCBR'],
      ['KC_PIPE', 'KC_PIPE'],
      ['KC_UNDS', 'KC_UNDS'],
      ['KC_PLUS', 'KC_PLUS'],
      ['KC_COLN', 'KC_COLN'],
      ['KC_QUES', 'KC_QUES'],
      ['KC_NUHS', 'KC_NUHS'],
      ['KC_NUHS', 'KC_NUHS'],
      ['KC_LEFT', 'KC_LEFT'],
      ['KC_RIGHT', 'KC_RIGHT'],
      ['KC_RGHT', 'KC_RGHT'],
      ['KC_UP', 'KC_UP'],
      ['KC_DOWN', 'KC_DOWN'],
      ['KC_PGUP', 'KC_PGUP'],
      ['KC_PGDN', 'KC_PGDN'],
      ['KC_HOME', 'KC_HOME'],
      ['KC_END', 'KC_END'],
      ['KC_INS', 'KC_INS'],
      ['KC_DEL', 'KC_DEL'],
      ['KC_F1', 'KC_F1'],
      ['KC_F2', 'KC_F2'],
      ['KC_F3', 'KC_F3'],
      ['KC_F4', 'KC_F4'],
      ['KC_F5', 'KC_F5'],
      ['KC_F6', 'KC_F6'],
      ['KC_F7', 'KC_F7'],
      ['KC_F8', 'KC_F8'],
      ['KC_F9', 'KC_F9'],
      ['KC_F10', 'KC_F10'],
      ['KC_F11', 'KC_F11'],
      ['KC_F12', 'KC_F12'],
      ['MO(1)', 'MO(1)'],
      ['MO(2)', 'MO(2)'],
      ['MO(3)', 'MO(3)'],
      ['MO(4)', 'MO(4)'],
      ['MO(5)', 'MO(5)'],
      ['TT(1)', 'TT(1)'],
      ['TT(2)', 'TT(2)'],
      ['TT(3)', 'TT(3)'],
      ['TT(4)', 'TT(4)'],
      ['TT(5)', 'TT(5)'],
      ['TG(1)', 'TG(1)'],
      ['TG(2)', 'TG(2)'],
      ['TG(3)', 'TG(3)'],
      ['TG(4)', 'TG(4)'],
      ['TG(5)', 'TG(5)'],
      ['KC_PSCR', 'KC_PSCR'],
      ['KC_SLCK', 'KC_SLCK'],
      ['KC_PAUS', 'KC_PAUS'],
      ['KC_NLCK', 'KC_NLCK'],
      ['KC_PENT', 'KC_PENT'],
      ['KC_PMNS', 'KC_PMNS'],
      ['KC_PPLS', 'KC_PPLS'],
      ['KC_PAST', 'KC_PAST'],
      ['KC_PSLS', 'KC_PSLS'],
      ['KC_P1', 'KC_P1'],
      ['KC_P2', 'KC_P2'],
      ['KC_P3', 'KC_P3'],
      ['KC_P4', 'KC_P4'],
      ['KC_P5', 'KC_P5'],
      ['KC_P6', 'KC_P6'],
      ['KC_P7', 'KC_P7'],
      ['KC_P8', 'KC_P8'],
      ['KC_P9', 'KC_P9'],
      ['KC_P0', 'KC_P0'],
      ['KC_PDOT', 'KC_PDOT'],
      ['KC_VOLD', 'KC_VOLD'],
      ['KC_VOLU', 'KC_VOLU'],
      ['KC_MUTE', 'KC_MUTE'],
      ['KC_MPRV', 'KC_MPRV'],
      ['KC_MNXT', 'KC_MNXT'],
      ['KC_MPLY', 'KC_MPLY'],
      ['KC_PSCR', 'KC_PSCR'],
      ['KC_SLCK', 'KC_SLCK'],
      ['KC_PAUS', 'KC_PAUS'],
      ['TG', 'TG'],
      ['TO', 'TO'],
      ['MO', 'MO'],
      ['OSL', 'OSL'],
      ['LT', 'LT'],
      ['TT', 'TT'],
      ['LCAG', 'KC_LCAG'],
      ['RESET', 'RESET'],
      ['EEP_RST', 'EEP_RST'],
      ['KC_TRNS', 'KC_TRNS'],
      ['KC_NO', 'KC_NO'],
      ['_______', 'KC_TRNS'],
      ['XXXXXXX', 'KC_NO'],
    ]);
  }

  generate(keymap: Keymap, options: KeymapGeneratorOptions): string {
    const lines: string[] = [];
    const { keyboard, includeComments = true } = options;

    const isCrkbd = keyboard === 'crkbd' || keyboard === 'corne';

    lines.push('// Generated by Corne CLI');
    lines.push(`// Keyboard: ${keyboard}`);
    lines.push(`// Keymap: ${keymap.name}`);
    if (keymap.author) {
      lines.push(`// Author: ${keymap.author}`);
    }
    lines.push('');
    lines.push('#include QMK_KEYBOARD_H');

    if (keymap.config?.via?.enabled) {
      lines.push('#include "via.h"');
    }

    lines.push('');

    const hasMacros = (keymap.macros?.length ?? 0) > 0;
    if (hasMacros) {
      lines.push(...this.generateMacroEnum(keymap.macros!));
    }

    const layoutMacro = keymap.config?.layoutMacro || getDefaultLayoutMacro(keyboard);

    if (isCrkbd) {
      lines.push('const uint16_t PROGMEM keymaps[][MATRIX_ROWS][MATRIX_COLS] = {');
      const layerCount = keymap.layers.length;
      for (let i = 0; i < layerCount; i++) {
        const layer = keymap.layers[i];
        if (includeComments) {
          lines.push(`    // Layer ${i}: ${layer.name}`);
        }
        lines.push(`    [${i}] = ${this.encodeLayerCrkbd(layer, layoutMacro)},`);
      }
      lines.push('};');
    } else {
      lines.push('const uint8_t PROGMEM keymaps[][MATRIX_ROWS][MATRIX_COLS] = {');
      const layerCount = keymap.layers.length;
      for (let i = 0; i < layerCount; i++) {
        const layer = keymap.layers[i];
        if (includeComments) {
          lines.push(`  // Layer ${i}: ${layer.name}`);
        }
        lines.push(`  [${i}] = ${this.encodeLayer(layer)},`);
      }
      lines.push('};');
    }

    lines.push('');

    lines.push('const uint16_t PROGMEM fn_actions[] = {');

    const fnCount = this.countFnKeys(keymap);
    if (fnCount > 0) {
      lines.push('  // FN0 - action');
      lines.push('  ACTION_FUNCTION(0, 0, 0),');
    }

    lines.push('};');
    lines.push('');

    if (keymap.combos && keymap.combos.length > 0) {
      lines.push(...this.generateCombos(keymap.combos));
    }

    const needsKeylog = this.oledNeedsKeylog(keymap);
    if (hasMacros || needsKeylog) {
      lines.push(...this.generateProcessRecordUser(keymap.macros, needsKeylog));
    }

    if (keymap.config?.oledConfig?.enabled) {
      lines.push(...this.generateOledConfig(keymap));
    }

    if (keymap.config?.liveSwitch?.enabled) {
      lines.push(...this.generateRawHid());
    }

    return lines.join('\n');
  }

  /**
   * Flags this keymap requires in rules.mk beyond what installKeymapCommand already
   * manages (e.g. VIA). Callers should merge these into the existing rules.mk rather
   * than overwrite it, since multiple features can each require their own flag.
   */
  getRequiredRulesMk(keymap: Keymap): string[] {
    const lines: string[] = [];
    if (keymap.combos && keymap.combos.length > 0) {
      lines.push('COMBO_ENABLE = yes');
    }
    if (keymap.config?.liveSwitch?.enabled) {
      lines.push('RAW_ENABLE = yes');
    }
    return lines;
  }

  /**
   * config.h content for this keymap, or null if it needs none. Currently only
   * `config.tappingTerm`/`config.permissiveHold` map to defines — both exist mainly
   * to make mod-tap keycodes (home row mods: LGUI_T/LALT_T/LCTL_T/LSFT_T/...) behave
   * well instead of misfiring on fast rolls; QMK's defaults (200ms, no permissive
   * hold) are usable but not tuned for that. Without this, those config fields in a
   * profile's JSON were previously inert — never written to any generated file.
   */
  getConfigH(keymap: Keymap): string | null {
    const { tappingTerm, permissiveHold } = keymap.config || {};
    if (tappingTerm === undefined && !permissiveHold) return null;

    const lines = ['#pragma once', ''];
    if (tappingTerm !== undefined) lines.push(`#define TAPPING_TERM ${tappingTerm}`);
    if (permissiveHold) lines.push('#define PERMISSIVE_HOLD');
    return lines.join('\n') + '\n';
  }

  /**
   * Raw HID handler so the CLI can switch composed modes (layers) live, without
   * reflashing. Protocol: data[0] === 0x01 -> layer_move(data[1]); the handler
   * always echoes the command back via raw_hid_send() as an ack.
   * See docs/tecnica/ARQUITECTURA_KEYMAP.md for the CLI side (src/core/keymap/livesync.ts).
   */
  private generateRawHid(): string[] {
    return [
      '',
      '#ifdef RAW_ENABLE',
      '#include "raw_hid.h"',
      '',
      'void raw_hid_receive(uint8_t *data, uint8_t length) {',
      '    if (data[0] == 0x01) {',
      '        layer_move(data[1]);',
      '    }',
      '',
      '    uint8_t response[RAW_EPSIZE] = {0};',
      '    response[0] = data[0];',
      '    response[1] = data[1];',
      '    raw_hid_send(response, length);',
      '}',
      '#endif // RAW_ENABLE',
    ];
  }

  private macroEnumName(id: string): string {
    return `CORNE_MACRO_${id.toUpperCase().replace(/[^A-Z0-9_]/g, '_')}`;
  }

  private generateMacroEnum(macros: MacroDefinition[]): string[] {
    const lines: string[] = [];
    lines.push('enum custom_keycodes {');
    macros.forEach((macro, i) => {
      const name = this.macroEnumName(macro.id);
      lines.push(`    ${name}${i === 0 ? ' = SAFE_RANGE' : ''},`);
    });
    lines.push('};');
    lines.push('');
    return lines;
  }

  private oledNeedsKeylog(keymap: Keymap): boolean {
    const cfg = keymap.config?.oledConfig;
    if (!cfg?.enabled) return false;
    return cfg.leftDisplay.type === 'keylog' || cfg.rightDisplay.type === 'keylog';
  }

  /**
   * Single process_record_user combining macro dispatch and keylog capture, so the
   * two features never emit conflicting definitions of the same C function.
   */
  private generateProcessRecordUser(macros: MacroDefinition[] | undefined, needsKeylog: boolean): string[] {
    const lines: string[] = [];
    const hasMacros = !!macros && macros.length > 0;

    if (needsKeylog) {
      lines.push('static char last_key_str[24] = {0};');
      lines.push('');
    }

    lines.push('bool process_record_user(uint16_t keycode, keyrecord_t *record) {');
    lines.push('    if (record->event.pressed) {');

    if (hasMacros) {
      lines.push('        switch (keycode) {');
      macros!.forEach((macro) => {
        lines.push(`            case ${this.macroEnumName(macro.id)}:`);
        if (macro.type === 'text') {
          lines.push(`                SEND_STRING(${JSON.stringify(macro.text ?? '')});`);
        } else {
          (macro.sequence ?? []).forEach((code) => {
            lines.push(`                tap_code16(${this.normalizeKeycode(code)});`);
          });
        }
        lines.push('                return false;');
      });
      lines.push('            default:');
      lines.push('                break;');
      lines.push('        }');
    }

    if (needsKeylog) {
      lines.push('        snprintf(last_key_str, sizeof(last_key_str), "%s", get_keycode_string(keycode));');
    }

    lines.push('    }');
    lines.push('    return true;');
    lines.push('}');
    lines.push('');

    return lines;
  }

  private generateCombos(combos: ComboDefinition[]): string[] {
    const lines: string[] = [];

    lines.push('enum combos {');
    combos.forEach((_combo, i) => {
      lines.push(`    COMBO_${i},`);
    });
    lines.push('};');
    lines.push('');

    combos.forEach((combo, i) => {
      const keys = combo.keys.map((k) => this.normalizeKeycode(k)).join(', ');
      lines.push(`const uint16_t PROGMEM combo${i}_keys[] = {${keys}, COMBO_END};`);
    });
    lines.push('');

    lines.push('combo_t key_combos[] = {');
    combos.forEach((combo, i) => {
      lines.push(`    [COMBO_${i}] = COMBO(combo${i}_keys, ${this.normalizeKeycode(combo.output)}),`);
    });
    lines.push('};');
    lines.push('');

    return lines;
  }

  private encodeLayerCrkbd(layer: Layer, layoutMacro: string = 'LAYOUT_split_3x6_3'): string {
    const keys = layer.keys;
    const rows: string[] = [];

    for (let r = 0; r < 3; r++) {
      const row = keys[r] || [];
      const left = row.slice(0, 6).map((kc) => this.normalizeKeycode(kc));
      const right = row.slice(6, 12).map((kc) => this.normalizeKeycode(kc));
      rows.push(left.join(', '));
      rows.push(right.join(', '));
    }

    const thumbLeft: string[] = [];
    const thumbRight: string[] = [];

    if (keys[3] && keys[3].length >= 6) {
      thumbLeft.push(...keys[3].slice(0, 3).map((kc) => this.normalizeKeycode(kc)));
      thumbRight.push(...keys[3].slice(3, 6).map((kc) => this.normalizeKeycode(kc)));
    } else {
      thumbLeft.push('KC_TRNS', 'KC_TRNS', 'KC_TRNS');
      thumbRight.push('KC_TRNS', 'KC_TRNS', 'KC_TRNS');
    }

    return `${layoutMacro}(
    //,-----------------------------------------------------.                    ,-----------------------------------------------------.
        ${rows[0]}  ,                         ${rows[1]},
    //|--------+--------+--------+--------+--------+--------|                    |--------+--------+--------+--------+--------+--------|
        ${rows[2]}  ,                         ${rows[3]},
    //|--------+--------+--------+--------+--------+--------|                    |--------+--------+--------+--------+--------+--------|
        ${rows[4]}  ,                         ${rows[5]},
    //|--------+--------+--------+--------+--------+--------+--------|  |--------+--------+--------+--------+--------+--------+--------|
                                    ${thumbLeft.join(', ')}, ${thumbRight.join(', ')}
    //'--------------------------'  '--------------------------'
    )`;
  }

  private encodeLayer(layer: Layer): string {
    const keys = layer.keys;
    const rows = keys.map((row) => {
      const keyStrs = row.map((kc) => this.normalizeKeycode(kc));
      return `{ ${keyStrs.join(', ')} }`;
    });
    return `{\n    ${rows.join(',\n')}\n  }`;
  }

  private normalizeKeycode(code: string): string {
    const upper = code.toUpperCase();

    if (this.keycodes.has(upper)) {
      return upper;
    }

    const macroMatch = /^MACRO\(([A-Za-z0-9_]+)\)$/.exec(code);
    if (macroMatch) {
      return this.macroEnumName(macroMatch[1]);
    }

    // QMK modifier-wrapped keycode, e.g. LCTL(KC_S) for Ctrl+S, or one level of
    // nesting for two-modifier combos like LSFT(LCTL(KC_Z)) for Ctrl+Shift+Z.
    // Passed through verbatim since it's already valid QMK C syntax.
    const MOD = '(?:LCTL|LSFT|LALT|LGUI|RCTL|RSFT|RALT|RGUI)';
    const modWrapRe = new RegExp(`^${MOD}\\((?:${MOD}\\(KC_[A-Z0-9_]+\\)|KC_[A-Z0-9_]+)\\)$`);
    if (modWrapRe.test(upper)) {
      return upper;
    }

    // Layer-switching keycodes for any layer number, not just the 1-5 range
    // hardcoded in the keycodes map above (composed keymaps can have many more).
    if (/^(MO|TT|TG|TO|OSL)\(\d+\)$/.test(upper)) {
      return upper;
    }
    if (/^LT\(\d+,\s*KC_[A-Z0-9_]+\)$/.test(upper)) {
      return upper;
    }

    // Mod-tap (home row mods): tap for the key, hold for the modifier. Mirrors
    // KeymapValidator.isValidKeycode's accepted syntax — both must stay in sync.
    const MOD_TAP = '(?:MT|LCTL_T|LSFT_T|LALT_T|LGUI_T|RCTL_T|RSFT_T|RALT_T|RGUI_T)';
    if (new RegExp(`^${MOD_TAP}\\([^)]+\\)$`).test(upper)) {
      return upper;
    }

    if (code.startsWith('FN')) {
      const num = code.substring(2);
      if (/^\d+$/.test(num)) {
        return `F(${num})`;
      }
    }

    if (code.startsWith('( ') && code.endsWith(')')) {
      return code;
    }

    if (code === 'KC_TRNS' || code === '_______') {
      return 'KC_TRNS';
    }

    if (code === 'KC_NO' || code === 'XXXXXXX') {
      return 'KC_NO';
    }

    return 'KC_NO';
  }

  private countFnKeys(keymap: Keymap): number {
    let count = 0;
    for (const layer of keymap.layers) {
      for (const row of layer.keys) {
        for (const key of row) {
          if (key.startsWith('FN')) {
            count++;
          }
        }
      }
    }
    return count;
  }

  private generateOledConfig(keymap: Keymap): string[] {
    const cfg = keymap.config?.oledConfig;
    if (!cfg?.enabled) return [];

    const lines: string[] = [];
    const left = cfg.leftDisplay;
    const right = cfg.rightDisplay;

    lines.push('');
    lines.push('#ifdef OLED_ENABLE');
    lines.push('');

    const needsKeylog = left.type === 'keylog' || right.type === 'keylog';
    const needsStatus = left.type === 'status' || right.type === 'status';

    // Key logger state (last_key_str) and its process_record_user case are emitted
    // once at the top level by generateProcessRecordUser(), so macros and keylog
    // never produce two conflicting definitions of the same C function.

    // Layer render
    if (needsKeylog || needsStatus) {
      lines.push('static void render_layer(void) {');
      lines.push('    oled_set_cursor(0, 0);');
      lines.push('    switch (get_highest_layer(layer_state)) {');
      keymap.layers.forEach((l, i) => {
        lines.push(`        case ${i}: oled_write_P(PSTR("${l.name}"), false); break;`);
      });
      lines.push('        default: oled_write_P(PSTR("Undef"), false); break;');
      lines.push('    }');
      lines.push('}');
      lines.push('');
    }

    // Key logger render
    if (needsKeylog) {
      lines.push('static void render_keylog(void) {');
      lines.push('    oled_set_cursor(0, 1);');
      lines.push('    oled_write_P(PSTR("Last: "), false);');
      lines.push('    oled_write(last_key_str, false);');
      lines.push('}');
      lines.push('');
    }

    // Mod state render (Caps Lock)
    if (needsKeylog || needsStatus) {
      lines.push('static void render_mod_state(void) {');
      lines.push('    oled_set_cursor(0, 2);');
      lines.push('    led_t led_state = host_keyboard_led_state();');
      lines.push('    oled_write_P(PSTR("Caps: "), false);');
      lines.push('    oled_write_P(led_state.caps_lock ? PSTR("ON") : PSTR("OFF"), false);');
      lines.push('}');
      lines.push('');
    }

    // WPM render
    if (needsStatus) {
      lines.push('#ifdef WPM_ENABLE');
      lines.push('static void render_wpm(void) {');
      lines.push('    oled_set_cursor(0, 3);');
      lines.push('    char wpm_str[8];');
      lines.push('    snprintf(wpm_str, sizeof(wpm_str), "WPM: %d", get_current_wpm());');
      lines.push('    oled_write(wpm_str, false);');
      lines.push('}');
      lines.push('#endif // WPM_ENABLE');
      lines.push('');
    }

    // Custom text render
    for (const display of [left, right]) {
      if (display.type === 'custom' && display.text && display.text.length > 0) {
        lines.push('static void render_custom(void) {');
        display.text.forEach((t, i) => {
          lines.push(`    oled_set_cursor(0, ${i});`);
          lines.push(`    oled_write_P(PSTR("${t}"), false);`);
        });
        lines.push('}');
        lines.push('');
        break;
      }
    }

    // Logo render
    if (left.type === 'logo' || right.type === 'logo') {
      lines.push('static void render_logo(void) {');
      lines.push('    oled_write_P(PSTR("Corne\\nKeyboard"), false);');
      lines.push('}');
      lines.push('');
    }

    // Main oled_task_user
    lines.push('bool oled_task_user(void) {');

    const hasLeft = left.type !== 'none';
    const hasRight = right.type !== 'none';

    if (hasLeft && hasRight) {
      lines.push('    if (is_keyboard_master()) {');
      this.addOledCalls(left, lines, '        ');
      lines.push('    } else {');
      this.addOledCalls(right, lines, '        ');
      lines.push('    }');
    } else if (hasLeft) {
      this.addOledCalls(left, lines, '    ');
    } else if (hasRight) {
      this.addOledCalls(right, lines, '    ');
    }

    lines.push('    return false;');
    lines.push('}');
    lines.push('');

    lines.push('#endif // OLED_ENABLE');
    return lines;
  }

  private addOledCalls(display: OLEDDisplayConfig, lines: string[], indent: string): void {
    switch (display.type) {
      case 'keylog':
        lines.push(`${indent}render_layer();`);
        lines.push(`${indent}render_keylog();`);
        lines.push(`${indent}render_mod_state();`);
        break;
      case 'status':
        lines.push(`${indent}render_layer();`);
        lines.push(`${indent}render_mod_state();`);
        lines.push(`${indent}#ifdef WPM_ENABLE`);
        lines.push(`${indent}render_wpm();`);
        lines.push(`${indent}#endif`);
        break;
      case 'custom':
        lines.push(`${indent}render_custom();`);
        break;
      case 'logo':
        lines.push(`${indent}render_logo();`);
        break;
      case 'animation':
      case 'image':
        lines.push(`${indent}// ${display.type} display - add your content here`);
        break;
    }
  }
}

export const keymapGenerator = new KeymapGenerator();