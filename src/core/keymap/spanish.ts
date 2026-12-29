/** What AltGr + `key` writes, alone and with Shift. All of it exists in Windows-1252. */
const SPANISH_ALTGR: ReadonlyArray<readonly [key: string, plain: string, shifted: string]> = [
  ['KC_N', 'ñ', 'Ñ'],
  ['KC_A', 'á', 'Á'],
  ['KC_E', 'é', 'É'],
  ['KC_I', 'í', 'Í'],
  ['KC_O', 'ó', 'Ó'],
  ['KC_U', 'ú', 'Ú'],
  ['KC_Y', 'ü', 'Ü'],
  ['KC_SLSH', '¿', '¿'],
  ['KC_DOT', '¡', '¡'],
  ['KC_1', '¡', '¡'],
  ['KC_5', '€', '€'],
  ['KC_SCLN', '°', '°'],
  ['KC_QUOT', '«', '»'],
];

/** Latin-1 characters keep their code in Windows-1252; the euro sign is the exception. */
function windowsCode(char: string): number {
  return char === '€' ? 128 : char.charCodeAt(0);
}

/**
 * C for `process_spanish_altgr()`, which types Spanish characters on a plain US layout by
 * sending Windows Alt codes (Alt + 0241 on the numeric keypad for ñ). The alternative, US
 * International, turns quotes and backticks into dead keys, which gets in the way of coding.
 *
 * AltGr is only sent to the computer once a key that is not in the table needs it: on a
 * plain US layout it is a normal Alt, and tapping it alone would open the window's menu.
 */
export function generateSpanishAltGr(): string[] {
  const rows = SPANISH_ALTGR.map(([key, plain, shifted]) => {
    const codes = `${windowsCode(plain)}, ${windowsCode(shifted)}`;
    return `    {${key}, ${codes}}, // ${plain}${shifted === plain ? '' : ` ${shifted}`}`;
  });

  return [
    '// AltGr + key types Spanish characters on a US layout, through Windows Alt codes',
    'typedef struct {',
    '    uint8_t key;',
    '    uint8_t plain;',
    '    uint8_t shifted;',
    '} spanish_char_t;',
    '',
    'static const spanish_char_t spanish_chars[] = {',
    ...rows,
    '};',
    '',
    'static bool altgr_held = false;',
    '',
    'static void tap_keypad_digit(uint8_t digit) {',
    '    tap_code(digit == 0 ? KC_KP_0 : KC_KP_1 + digit - 1);',
    '}',
    '',
    'static void send_alt_code(uint8_t code) {',
    '    const uint8_t mods     = get_mods() & ~MOD_BIT(KC_RALT);',
    '    const bool    num_lock = host_keyboard_led_state().num_lock;',
    '',
    '    clear_mods();',
    '    clear_weak_mods();',
    '    clear_oneshot_mods();',
    '    send_keyboard_report();',
    '    if (!num_lock) tap_code(KC_NUM_LOCK);',
    '    register_code(KC_LALT);',
    '    tap_keypad_digit(0);',
    '    tap_keypad_digit(code / 100);',
    '    tap_keypad_digit(code / 10 % 10);',
    '    tap_keypad_digit(code % 10);',
    '    unregister_code(KC_LALT);',
    '    if (!num_lock) tap_code(KC_NUM_LOCK);',
    '    register_mods(mods);',
    '}',
    '',
    'static bool spanish_uppercase(uint8_t key) {',
    '    const bool shift = (get_mods() | get_oneshot_mods()) & MOD_MASK_SHIFT;',
    '    if (key > KC_Z) return shift;',
    '#ifdef CAPS_WORD_ENABLE',
    '    if (is_caps_word_on()) return true;',
    '#endif',
    '    return shift != host_keyboard_led_state().caps_lock;',
    '}',
    '',
    'static bool process_spanish_altgr(uint16_t keycode, keyrecord_t *record) {',
    '    if (keycode == KC_RALT) {',
    '        altgr_held = record->event.pressed;',
    '        if (!altgr_held) unregister_mods(MOD_BIT(KC_RALT));',
    '        return false;',
    '    }',
    '    if (!altgr_held || !record->event.pressed) return true;',
    '',
    '    if (IS_QK_MOD_TAP(keycode) || IS_QK_LAYER_TAP(keycode)) {',
    '        if (record->tap.count == 0) return true;',
    '        keycode &= 0xFF;',
    '    }',
    '    for (uint8_t i = 0; i < ARRAY_SIZE(spanish_chars); i++) {',
    '        const spanish_char_t *entry = &spanish_chars[i];',
    '        if (entry->key == keycode) {',
    '            send_alt_code(spanish_uppercase(entry->key) ? entry->shifted : entry->plain);',
    '            return false;',
    '        }',
    '    }',
    '    if (keycode <= QK_MODS_MAX && !IS_MODIFIER_KEYCODE(keycode)) {',
    '        register_mods(MOD_BIT(KC_RALT));',
    '    }',
    '    return true;',
    '}',
    '',
  ];
}
