// Single source of truth for keycodes: which ones exist, how they are written in
// QMK C source, how they map to the 16-bit values VIA stores in the keyboard, and
// how a UI should group and label them. The validator, the generator and the VIA
// client all go through this module; never keep a second keycode table elsewhere.
//
// Names and values mirror qmk_firmware's quantum/keycodes.h (keycodes version 0.0.9).

export type KeycodeCategory =
  | 'letters'
  | 'numbers'
  | 'symbols'
  | 'modifiers'
  | 'editing'
  | 'navigation'
  | 'function'
  | 'numpad'
  | 'media'
  | 'mouse'
  | 'system'
  | 'special';

export interface KeycodeInfo {
  code: string;
  value: number;
  label: string;
  category: KeycodeCategory;
  /** Other spellings that current QMK still accepts. */
  aliases: string[];
  /** Spellings QMK removed. Accepted in profiles, rewritten to `code` in C source. */
  legacy: string[];
}

interface KeycodeExtras {
  aliases?: string[];
  legacy?: string[];
}

const SHIFT = 0x0200;
const LETTER_A = 0x04;
const F1 = 0x3a;
const F13 = 0x68;

function key(
  category: KeycodeCategory,
  code: string,
  value: number,
  label: string,
  { aliases = [], legacy = [] }: KeycodeExtras = {}
): KeycodeInfo {
  return { code, value, label, category, aliases, legacy };
}

function buildCatalog(): KeycodeInfo[] {
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c, i) => key('letters', `KC_${c}`, LETTER_A + i, c));
  const numbers = [...'1234567890'].map((c, i) => key('numbers', `KC_${c}`, 0x1e + i, c));
  const functionKeys = Array.from({ length: 24 }, (_, i) =>
    key('function', `KC_F${i + 1}`, i < 12 ? F1 + i : F13 + i - 12, `F${i + 1}`)
  );
  const numpadDigits = [...'1234567890'].map((c, i) =>
    key('numpad', `KC_P${c}`, 0x59 + i, `Num ${c}`, { aliases: [`KC_KP_${c}`] })
  );
  const mouseButtons = Array.from({ length: 5 }, (_, i) =>
    key('mouse', `MS_BTN${i + 1}`, 0xd1 + i, `Btn ${i + 1}`, {
      aliases: [`QK_MOUSE_BUTTON_${i + 1}`],
      legacy: [`KC_BTN${i + 1}`, `KC_MS_BTN${i + 1}`],
    })
  );
  const mouseAcceleration = Array.from({ length: 3 }, (_, i) =>
    key('mouse', `MS_ACL${i}`, 0xdd + i, `Accel ${i}`, {
      aliases: [`QK_MOUSE_ACCELERATION_${i}`],
      legacy: [`KC_ACL${i}`, `KC_MS_ACCEL${i}`],
    })
  );

  return [
    key('special', 'KC_NO', 0x00, '✕', { legacy: ['XXXXXXX'] }),
    key('special', 'KC_TRNS', 0x01, '▽', { aliases: ['KC_TRANSPARENT'], legacy: ['_______'] }),

    ...letters,
    ...numbers,

    key('editing', 'KC_ENT', 0x28, 'Enter', { aliases: ['KC_ENTER'] }),
    key('editing', 'KC_ESC', 0x29, 'Esc', { aliases: ['KC_ESCAPE'] }),
    key('editing', 'KC_BSPC', 0x2a, 'Bksp', { aliases: ['KC_BACKSPACE'] }),
    key('editing', 'KC_TAB', 0x2b, 'Tab'),
    key('editing', 'KC_SPC', 0x2c, 'Space', { aliases: ['KC_SPACE'] }),
    key('editing', 'KC_DEL', 0x4c, 'Del', { aliases: ['KC_DELETE'] }),
    key('editing', 'KC_INS', 0x49, 'Ins', { aliases: ['KC_INSERT'] }),
    key('editing', 'KC_CAPS', 0x39, 'Caps', { aliases: ['KC_CAPS_LOCK'] }),

    key('symbols', 'KC_MINS', 0x2d, '-', { aliases: ['KC_MINUS'] }),
    key('symbols', 'KC_EQL', 0x2e, '=', { aliases: ['KC_EQUAL'] }),
    key('symbols', 'KC_LBRC', 0x2f, '[', { aliases: ['KC_LEFT_BRACKET'] }),
    key('symbols', 'KC_RBRC', 0x30, ']', { aliases: ['KC_RIGHT_BRACKET'] }),
    key('symbols', 'KC_BSLS', 0x31, '\\', { aliases: ['KC_BACKSLASH'] }),
    key('symbols', 'KC_NUHS', 0x32, 'ISO #', { aliases: ['KC_NONUS_HASH'] }),
    key('symbols', 'KC_SCLN', 0x33, ';', { aliases: ['KC_SEMICOLON'] }),
    key('symbols', 'KC_QUOT', 0x34, "'", { aliases: ['KC_QUOTE'] }),
    key('symbols', 'KC_GRV', 0x35, '`', { aliases: ['KC_GRAVE'] }),
    key('symbols', 'KC_COMM', 0x36, ',', { aliases: ['KC_COMMA'] }),
    key('symbols', 'KC_DOT', 0x37, '.'),
    key('symbols', 'KC_SLSH', 0x38, '/', { aliases: ['KC_SLASH'] }),
    key('symbols', 'KC_NUBS', 0x64, 'ISO \\', { aliases: ['KC_NONUS_BACKSLASH'] }),
    key('symbols', 'KC_TILD', SHIFT | 0x35, '~', { aliases: ['KC_TILDE'] }),
    key('symbols', 'KC_EXLM', SHIFT | 0x1e, '!', { aliases: ['KC_EXCLAIM'] }),
    key('symbols', 'KC_AT', SHIFT | 0x1f, '@'),
    key('symbols', 'KC_HASH', SHIFT | 0x20, '#'),
    key('symbols', 'KC_DLR', SHIFT | 0x21, '$', { aliases: ['KC_DOLLAR'] }),
    key('symbols', 'KC_PERC', SHIFT | 0x22, '%', { aliases: ['KC_PERCENT'] }),
    key('symbols', 'KC_CIRC', SHIFT | 0x23, '^', { aliases: ['KC_CIRCUMFLEX'] }),
    key('symbols', 'KC_AMPR', SHIFT | 0x24, '&', { aliases: ['KC_AMPERSAND'] }),
    key('symbols', 'KC_ASTR', SHIFT | 0x25, '*', { aliases: ['KC_ASTERISK'] }),
    key('symbols', 'KC_LPRN', SHIFT | 0x26, '(', { aliases: ['KC_LEFT_PAREN'] }),
    key('symbols', 'KC_RPRN', SHIFT | 0x27, ')', { aliases: ['KC_RIGHT_PAREN'] }),
    key('symbols', 'KC_UNDS', SHIFT | 0x2d, '_', { aliases: ['KC_UNDERSCORE'] }),
    key('symbols', 'KC_PLUS', SHIFT | 0x2e, '+'),
    key('symbols', 'KC_LCBR', SHIFT | 0x2f, '{', { aliases: ['KC_LEFT_CURLY_BRACE'] }),
    key('symbols', 'KC_RCBR', SHIFT | 0x30, '}', { aliases: ['KC_RIGHT_CURLY_BRACE'] }),
    key('symbols', 'KC_PIPE', SHIFT | 0x31, '|'),
    key('symbols', 'KC_COLN', SHIFT | 0x33, ':', { aliases: ['KC_COLON'] }),
    key('symbols', 'KC_DQUO', SHIFT | 0x34, '"', { aliases: ['KC_DOUBLE_QUOTE', 'KC_DQT'] }),
    key('symbols', 'KC_LABK', SHIFT | 0x36, '<', { aliases: ['KC_LEFT_ANGLE_BRACKET', 'KC_LT'] }),
    key('symbols', 'KC_RABK', SHIFT | 0x37, '>', { aliases: ['KC_RIGHT_ANGLE_BRACKET', 'KC_GT'] }),
    key('symbols', 'KC_QUES', SHIFT | 0x38, '?', { aliases: ['KC_QUESTION'] }),

    key('modifiers', 'KC_LCTL', 0xe0, 'L Ctrl', { aliases: ['KC_LEFT_CTRL'] }),
    key('modifiers', 'KC_LSFT', 0xe1, 'L Shift', { aliases: ['KC_LEFT_SHIFT'] }),
    key('modifiers', 'KC_LALT', 0xe2, 'L Alt', { aliases: ['KC_LEFT_ALT', 'KC_LOPT'] }),
    key('modifiers', 'KC_LGUI', 0xe3, 'L Gui', { aliases: ['KC_LEFT_GUI', 'KC_LCMD', 'KC_LWIN'] }),
    key('modifiers', 'KC_RCTL', 0xe4, 'R Ctrl', { aliases: ['KC_RIGHT_CTRL'] }),
    key('modifiers', 'KC_RSFT', 0xe5, 'R Shift', { aliases: ['KC_RIGHT_SHIFT'] }),
    key('modifiers', 'KC_RALT', 0xe6, 'AltGr', { aliases: ['KC_RIGHT_ALT', 'KC_ROPT', 'KC_ALGR'] }),
    key('modifiers', 'KC_RGUI', 0xe7, 'R Gui', { aliases: ['KC_RIGHT_GUI', 'KC_RCMD', 'KC_RWIN'] }),

    key('navigation', 'KC_UP', 0x52, '↑'),
    key('navigation', 'KC_DOWN', 0x51, '↓'),
    key('navigation', 'KC_LEFT', 0x50, '←'),
    key('navigation', 'KC_RGHT', 0x4f, '→', { aliases: ['KC_RIGHT'] }),
    key('navigation', 'KC_HOME', 0x4a, 'Home'),
    key('navigation', 'KC_END', 0x4d, 'End'),
    key('navigation', 'KC_PGUP', 0x4b, 'PgUp', { aliases: ['KC_PAGE_UP'] }),
    key('navigation', 'KC_PGDN', 0x4e, 'PgDn', { aliases: ['KC_PAGE_DOWN'] }),

    ...functionKeys,

    ...numpadDigits,
    key('numpad', 'KC_NUM', 0x53, 'NumLk', { aliases: ['KC_NUM_LOCK'], legacy: ['KC_NLCK'] }),
    key('numpad', 'KC_PSLS', 0x54, 'Num /', { aliases: ['KC_KP_SLASH'] }),
    key('numpad', 'KC_PAST', 0x55, 'Num *', { aliases: ['KC_KP_ASTERISK'] }),
    key('numpad', 'KC_PMNS', 0x56, 'Num -', { aliases: ['KC_KP_MINUS'] }),
    key('numpad', 'KC_PPLS', 0x57, 'Num +', { aliases: ['KC_KP_PLUS'] }),
    key('numpad', 'KC_PENT', 0x58, 'Num Ent', { aliases: ['KC_KP_ENTER'] }),
    key('numpad', 'KC_PDOT', 0x63, 'Num .', { aliases: ['KC_KP_DOT'] }),

    key('media', 'KC_MUTE', 0xa8, 'Mute', { aliases: ['KC_AUDIO_MUTE'] }),
    key('media', 'KC_VOLU', 0xa9, 'Vol +', { aliases: ['KC_AUDIO_VOL_UP'] }),
    key('media', 'KC_VOLD', 0xaa, 'Vol -', { aliases: ['KC_AUDIO_VOL_DOWN'] }),
    key('media', 'KC_MNXT', 0xab, 'Next', { aliases: ['KC_MEDIA_NEXT_TRACK'] }),
    key('media', 'KC_MPRV', 0xac, 'Prev', { aliases: ['KC_MEDIA_PREV_TRACK'] }),
    key('media', 'KC_MSTP', 0xad, 'Stop', { aliases: ['KC_MEDIA_STOP'] }),
    key('media', 'KC_MPLY', 0xae, 'Play', { aliases: ['KC_MEDIA_PLAY_PAUSE'] }),
    key('media', 'KC_BRIU', 0xbd, 'Bright +', { aliases: ['KC_BRIGHTNESS_UP'] }),
    key('media', 'KC_BRID', 0xbe, 'Bright -', { aliases: ['KC_BRIGHTNESS_DOWN'] }),

    ...mouseButtons,
    ...mouseAcceleration,
    key('mouse', 'MS_UP', 0xcd, 'Mouse ↑', { aliases: ['QK_MOUSE_CURSOR_UP'], legacy: ['KC_MS_U', 'KC_MS_UP'] }),
    key('mouse', 'MS_DOWN', 0xce, 'Mouse ↓', { aliases: ['QK_MOUSE_CURSOR_DOWN'], legacy: ['KC_MS_D', 'KC_MS_DOWN'] }),
    key('mouse', 'MS_LEFT', 0xcf, 'Mouse ←', { aliases: ['QK_MOUSE_CURSOR_LEFT'], legacy: ['KC_MS_L', 'KC_MS_LEFT'] }),
    key('mouse', 'MS_RGHT', 0xd0, 'Mouse →', { aliases: ['QK_MOUSE_CURSOR_RIGHT'], legacy: ['KC_MS_R', 'KC_MS_RIGHT'] }),
    key('mouse', 'MS_WHLU', 0xd9, 'Wheel ↑', { aliases: ['QK_MOUSE_WHEEL_UP'], legacy: ['KC_WH_U'] }),
    key('mouse', 'MS_WHLD', 0xda, 'Wheel ↓', { aliases: ['QK_MOUSE_WHEEL_DOWN'], legacy: ['KC_WH_D'] }),
    key('mouse', 'MS_WHLL', 0xdb, 'Wheel ←', { aliases: ['QK_MOUSE_WHEEL_LEFT'], legacy: ['KC_WH_L'] }),
    key('mouse', 'MS_WHLR', 0xdc, 'Wheel →', { aliases: ['QK_MOUSE_WHEEL_RIGHT'], legacy: ['KC_WH_R'] }),

    key('system', 'KC_PSCR', 0x46, 'PrtSc', { aliases: ['KC_PRINT_SCREEN'] }),
    key('system', 'KC_SCRL', 0x47, 'ScrLk', { aliases: ['KC_SCROLL_LOCK'], legacy: ['KC_SLCK'] }),
    key('system', 'KC_PAUS', 0x48, 'Pause', { aliases: ['KC_PAUSE'] }),
    key('system', 'KC_APP', 0x65, 'Menu', { aliases: ['KC_APPLICATION'] }),
    key('system', 'CW_TOGG', 0x7c73, 'Caps Word', { aliases: ['QK_CAPS_WORD_TOGGLE'] }),
    key('system', 'QK_BOOT', 0x7c00, 'Boot', { aliases: ['QK_BOOTLOADER'], legacy: ['RESET'] }),
    key('system', 'EE_CLR', 0x7c03, 'EE Clr', { aliases: ['QK_CLEAR_EEPROM'], legacy: ['EEP_RST'] }),
  ];
}

export const KEYCODE_CATALOG: readonly KeycodeInfo[] = buildCatalog();

interface NamedKeycode {
  info: KeycodeInfo;
  /** Spelling to emit in C source. */
  source: string;
}

const BY_NAME = new Map<string, NamedKeycode>();
const BY_VALUE = new Map<number, KeycodeInfo>();
for (const info of KEYCODE_CATALOG) {
  BY_VALUE.set(info.value, info);
  for (const name of [info.code, ...info.aliases]) BY_NAME.set(name, { info, source: name });
  for (const name of info.legacy) BY_NAME.set(name, { info, source: info.code });
}

export function findKeycode(code: string): KeycodeInfo | undefined {
  return BY_NAME.get(code.trim().toUpperCase())?.info;
}

// Quantum keycode ranges (qk_keycode_ranges in quantum/keycodes.h)
const QK_MOD_TAP = 0x2000;
const QK_LAYER_TAP = 0x4000;
const QK_USER = 0x7e40;
const QK_USER_MAX = 0x7fff;
const LAYER_RANGE_SIZE = 0x20;
const MAX_LAYER_TAP_LAYER = 15;

const LAYER_FUNCTIONS: Record<string, number> = {
  TO: 0x5200,
  MO: 0x5220,
  DF: 0x5240,
  TG: 0x5260,
  OSL: 0x5280,
  TT: 0x52c0,
};

/** 5-bit packed modifiers: ctrl, shift, alt, gui, and the right-hand flag. */
const MOD_BITS: Record<string, number> = {
  LCTL: 0x01,
  LSFT: 0x02,
  LALT: 0x04,
  LGUI: 0x08,
  RCTL: 0x11,
  RSFT: 0x12,
  RALT: 0x14,
  RGUI: 0x18,
};

const MOD_NAMES = Object.keys(MOD_BITS).join('|');
const MOD_WRAP_RE = new RegExp(`^(${MOD_NAMES})\\((.+)\\)$`);
const MOD_TAP_RE = new RegExp(`^(${MOD_NAMES})_T\\(([^()]+)\\)$`);
const MT_RE = /^MT\(([^,()]+),([^()]+)\)$/;
const LAYER_RE = new RegExp(`^(${Object.keys(LAYER_FUNCTIONS).join('|')})\\((\\d+)\\)$`);
const LAYER_TAP_RE = /^LT\((\d+),([^()]+)\)$/;
const MACRO_RE = /^MACRO\(([A-Za-z0-9_]+)\)$/;
const RAW_RE = /^0X[0-9A-F]{1,4}$/;
const MAX_MOD_NESTING = 4;

interface ParsedKeycode {
  /** C source for keymap.c, with removed QMK names already modernised. */
  source: string;
  value: number;
}

/** Everything except MACRO(id), whose value depends on the profile it belongs to. */
function parse(code: string, depth = 0): ParsedKeycode | null {
  const text = code.replace(/\s+/g, '').toUpperCase();

  const named = BY_NAME.get(text);
  if (named) return { source: named.source, value: named.info.value };

  const layer = LAYER_RE.exec(text);
  if (layer) {
    const index = Number(layer[2]);
    return index < LAYER_RANGE_SIZE ? { source: text, value: LAYER_FUNCTIONS[layer[1]] | index } : null;
  }

  const layerTap = LAYER_TAP_RE.exec(text);
  if (layerTap) {
    const index = Number(layerTap[1]);
    const tap = parseBasic(layerTap[2]);
    if (!tap || index > MAX_LAYER_TAP_LAYER) return null;
    return { source: `LT(${index},${tap.source})`, value: QK_LAYER_TAP | (index << 8) | tap.value };
  }

  const modTap = MOD_TAP_RE.exec(text);
  if (modTap) {
    const tap = parseBasic(modTap[2]);
    return tap && { source: `${modTap[1]}_T(${tap.source})`, value: QK_MOD_TAP | (MOD_BITS[modTap[1]] << 8) | tap.value };
  }

  const mt = MT_RE.exec(text);
  if (mt) {
    const mods = parseModMask(mt[1]);
    const tap = parseBasic(mt[2]);
    return mods !== null && tap ? { source: `MT(${mt[1]},${tap.source})`, value: QK_MOD_TAP | (mods << 8) | tap.value } : null;
  }

  const wrapped = MOD_WRAP_RE.exec(text);
  if (wrapped && depth < MAX_MOD_NESTING) {
    const inner = parse(wrapped[2], depth + 1);
    // Only plain or already modifier-wrapped keys can take a modifier.
    if (!inner || inner.value >= QK_MOD_TAP) return null;
    return { source: `${wrapped[1]}(${inner.source})`, value: inner.value | (MOD_BITS[wrapped[1]] << 8) };
  }

  if (RAW_RE.test(text)) {
    const value = parseInt(text, 16);
    return { source: toHex(value), value };
  }

  return null;
}

/** Tap halves of mod-tap/layer-tap only have 8 bits: shifted symbols do not fit. */
function parseBasic(code: string): ParsedKeycode | null {
  const parsed = parse(code);
  return parsed && parsed.value <= 0xff ? parsed : null;
}

function parseModMask(expression: string): number | null {
  let mask = 0;
  for (const part of expression.split('|')) {
    const bits = MOD_BITS[part.replace(/^MOD_/, '')];
    if (!part.startsWith('MOD_') || bits === undefined) return null;
    mask |= bits;
  }
  return mask;
}

function toHex(value: number): string {
  return `0x${value.toString(16).toUpperCase().padStart(4, '0')}`;
}

/** Id inside a MACRO(id) reference, or null for any other keycode. */
export function macroIdOf(code: string): string | null {
  return MACRO_RE.exec(code.trim())?.[1] ?? null;
}

/** Whether a profile may use this keycode. Says nothing about whether a macro id exists. */
export function isValidKeycode(code: string): boolean {
  return macroIdOf(code) !== null || parse(code) !== null;
}

/** QMK C source for a keycode, or null when it is unknown or a MACRO(id) reference. */
export function toQmkSource(code: string): string | null {
  return parse(code)?.source ?? null;
}

/**
 * 16-bit value the firmware stores for a keycode. Macros are numbered from
 * SAFE_RANGE in definition order, matching KeymapGenerator's `custom_keycodes` enum.
 */
export function encodeKeycode(code: string, macroIds: readonly string[] = []): number | null {
  const macroId = macroIdOf(code);
  if (macroId !== null) {
    const index = macroIds.indexOf(macroId);
    return index >= 0 ? QK_USER + index : null;
  }
  return parse(code)?.value ?? null;
}

/** Inverse of encodeKeycode. Values with no known name come back as a hex literal. */
export function decodeKeycode(value: number, macroIds: readonly string[] = []): string {
  const known = BY_VALUE.get(value);
  if (known) return known.code;

  if (value > 0xff && value < QK_MOD_TAP) return decodeModifiers(value) ?? toHex(value);

  if (value >= QK_MOD_TAP && value < QK_LAYER_TAP) {
    const mods = (value >> 8) & 0x1f;
    const tap = BY_VALUE.get(value & 0xff);
    if (!tap || mods === 0 || mods === 0x10) return toHex(value);
    const single = Object.keys(MOD_BITS).find((name) => MOD_BITS[name] === mods);
    if (single) return `${single}_T(${tap.code})`;
    return `MT(${splitModifiers(mods).map((name) => `MOD_${name}`).join('|')},${tap.code})`;
  }

  if (value >= QK_LAYER_TAP && value < 0x5000) {
    const tap = BY_VALUE.get(value & 0xff);
    return tap ? `LT(${(value >> 8) & 0x0f},${tap.code})` : toHex(value);
  }

  for (const [name, base] of Object.entries(LAYER_FUNCTIONS)) {
    if (value >= base && value < base + LAYER_RANGE_SIZE) return `${name}(${value - base})`;
  }

  if (value >= QK_USER && value <= QK_USER_MAX) {
    const id = macroIds[value - QK_USER];
    if (id !== undefined) return `MACRO(${id})`;
  }

  return toHex(value);
}

function decodeModifiers(value: number): string | null {
  const mods = (value >> 8) & 0x1f;
  const base = BY_VALUE.get(value & 0xff);
  if (!base || mods === 0x10) return null;
  return splitModifiers(mods).reduce((inner, name) => `${name}(${inner})`, base.code);
}

function splitModifiers(mods: number): string[] {
  const side = mods & 0x10;
  return Object.keys(MOD_BITS).filter((name) => {
    const bits = MOD_BITS[name];
    return (bits & 0x10) === side && (mods & bits & 0x0f) !== 0;
  });
}
