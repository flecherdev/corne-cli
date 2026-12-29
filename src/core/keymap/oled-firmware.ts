// C code for the OLED screens. Both halves run the same firmware but only the one plugged
// into USB knows the keys, the layer or the speed, so it sends them to the other over the
// cable between them. The drawing mirrors drawScreen() in oled-screen.ts.

import type { Keymap, OLEDConfig } from '../../types';
import { KEYCODE_CATALOG } from './keycodes';
import {
  EXTRA_CODES,
  OLEDFontName,
  OLEDFontSize,
  OLED_FONT_SIZES,
  encodeText,
  getGlyphs,
} from './oled-fonts';
import { LineSource, OLED_FRAME_BYTES, Screen, lineTops, screenOf } from './oled-screen';

/** QMK's own default, in seconds. */
const DEFAULT_TIMEOUT = 60;
const SHIFT = 0x0200;

const LINE_SOURCES: Record<LineSource, string> = {
  key: 'CORNE_LINE_KEY',
  trail: 'CORNE_LINE_TRAIL',
  'trail-char': 'CORNE_LINE_TRAIL_CHAR',
  layer: 'CORNE_LINE_LAYER',
  wpm: 'CORNE_LINE_WPM',
  caps: 'CORNE_LINE_CAPS',
  info: 'CORNE_LINE_INFO',
  text: 'CORNE_LINE_TEXT',
};

interface Screens {
  config: OLEDConfig;
  /** The half plugged into USB. */
  left: Screen;
  right: Screen;
}

function screensOf(keymap: Keymap): Screens | null {
  const config = keymap.config?.oledConfig;
  if (!config?.enabled) return null;
  return {
    config,
    left: screenOf(config.leftDisplay, config.rotation),
    right: screenOf(config.rightDisplay, config.rotation),
  };
}

function shows({ left, right }: Screens, ...sources: LineSource[]): boolean {
  return [left, right].some(({ lines }) => lines.some(({ source }) => sources.includes(source)));
}

export function oledRecordsKeys(keymap: Keymap): boolean {
  const screens = screensOf(keymap);
  return screens !== null && shows(screens, 'key', 'trail', 'trail-char');
}

export function oledUsesWpm(keymap: Keymap): boolean {
  const screens = screensOf(keymap);
  return screens !== null && shows(screens, 'wpm', 'info');
}

/** Lines for config.h. The generated code turns the screens off itself, so QMK must not. */
export function oledDefines(keymap: Keymap): string[] {
  if (screensOf(keymap) === null) return [];
  return ['#define OLED_TIMEOUT 0', '#define SPLIT_TRANSACTION_IDS_USER CORNE_OLED_SYNC'];
}

/** A C string in the encoding of the fonts. Octal escapes, because hex ones have no end. */
function cText(text: string): string {
  const chars = encodeText(text).map((code) => {
    const char = String.fromCharCode(code);
    return /[\w +\-.,:;()=*/<>[\]{}#%&!~^|@$]/.test(char)
      ? char
      : `\\${code.toString(8).padStart(3, '0')}`;
  });
  return `"${chars.join('')}"`;
}

function cArray(declaration: string, values: Iterable<number>): string[] {
  const all = [...values];
  const lines = [`static const ${declaration}[] PROGMEM = {`];
  for (let i = 0; i < all.length; i += 24) lines.push(`    ${all.slice(i, i + 24).join(',')},`);
  return [...lines, '};'];
}

function generateFont(font: OLEDFontName, largest: OLEDFontSize): string[] {
  const lines: string[] = [];
  const rows: string[] = [];
  for (const size of OLED_FONT_SIZES.filter((candidate) => candidate <= largest)) {
    const { widths, offsets, data } = getGlyphs(font, size);
    const name = `corne_${font}_${size}`;
    lines.push(...cArray(`uint8_t ${name}_widths`, widths));
    lines.push(...cArray(`uint16_t ${name}_offsets`, offsets));
    lines.push(...cArray(`uint8_t ${name}_data`, data));
    rows.push(`    {${size}, ${name}_widths, ${name}_offsets, ${name}_data},`);
  }
  return [...lines, `static const corne_glyphs_t corne_font_${font}[] = {`, ...rows, '};', ''];
}

function generateFonts(screens: Screen[]): string[] {
  const largest = new Map<OLEDFontName, OLEDFontSize>();
  for (const { font, lines } of screens) {
    for (const { size } of lines) {
      if (size > (largest.get(font) ?? 0)) largest.set(font, size);
    }
  }
  return [...largest].flatMap(([font, size]) => generateFont(font, size));
}

const TYPES = `// What the half plugged into USB tells the other one. 32 bytes is all QMK sends at once.
typedef struct {
    char    key[13];
    char    trail[16]; // no terminator when full
    uint8_t layer;
    uint8_t wpm;
    uint8_t flags;
} corne_oled_state_t;
_Static_assert(sizeof(corne_oled_state_t) <= RPC_M2S_BUFFER_SIZE, "corne_oled_state_t does not fit in one message");

#define CORNE_FLAG_CAPS 1
#define CORNE_FLAG_ASLEEP 2

static corne_oled_state_t corne_oled       = {0};
static uint32_t           corne_synced_at  = 0;
`;

const DRAWING_TYPES = `typedef struct {
    uint8_t         size;
    const uint8_t  *widths;
    const uint16_t *offsets;
    const uint8_t  *data;
} corne_glyphs_t;

enum corne_line_source {
${Object.values(LINE_SOURCES)
  .map((name) => `    ${name},`)
  .join('\n')}
};

typedef struct {
    uint8_t     source;
    uint8_t     size;
    uint8_t     top;
    uint8_t     index;
    const char *text;
} corne_line_t;
`;

const DRAWING = `static uint8_t corne_page[${OLED_FRAME_BYTES}];

static uint8_t corne_glyph_index(uint8_t code) {
    if (code >= 0x20 && code < 0x7F) return code - 0x20;
    for (uint8_t i = 0; i < ARRAY_SIZE(corne_extra_codes); i++) {
        if (corne_extra_codes[i] == code) return 95 + i;
    }
    return '?' - 0x20;
}

static uint8_t corne_spacing(const corne_glyphs_t *glyphs) {
    return glyphs->size < 28 ? 1 : glyphs->size / 14;
}

static uint16_t corne_text_width(const char *text, const corne_glyphs_t *glyphs) {
    uint16_t width = 0;
    for (; *text; text++) {
        width += glyphs->widths[corne_glyph_index(*text)] + corne_spacing(glyphs);
    }
    return width ? width - corne_spacing(glyphs) : 0;
}

static void corne_draw_glyph(uint8_t width, const corne_glyphs_t *glyphs, uint8_t glyph, uint8_t left, uint8_t top) {
    const uint8_t  columns = glyphs->widths[glyph];
    const uint8_t *data    = &glyphs->data[glyphs->offsets[glyph]];
    for (uint8_t row = 0; row < glyphs->size / 8; row++) {
        for (uint8_t x = 0; x < columns; x++) {
            const uint16_t bits   = data[row * columns + x] << (top % 8);
            const uint16_t target = (top / 8 + row) * width + left + x;
            corne_page[target] |= bits & 0xFF;
            if (bits > 0xFF) corne_page[target + width] |= bits >> 8;
        }
    }
}

static void corne_line_text(const corne_line_t *line, char *text, size_t size) {
    const uint8_t typed = strnlen(corne_oled.trail, sizeof(corne_oled.trail));
    const bool    caps  = corne_oled.flags & CORNE_FLAG_CAPS;

    text[0] = '\\0';
    switch (line->source) {
        case CORNE_LINE_TEXT:
            strlcpy(text, line->text, size);
            break;
        case CORNE_LINE_KEY:
            strlcpy(text, corne_oled.key, size);
            break;
        case CORNE_LINE_TRAIL:
            memcpy(text, corne_oled.trail, typed);
            text[typed] = '\\0';
            break;
        case CORNE_LINE_TRAIL_CHAR:
            if (line->index < typed) {
                text[0] = corne_oled.trail[typed - 1 - line->index];
                text[1] = '\\0';
            }
            break;
        case CORNE_LINE_LAYER:
            if (corne_oled.layer < ARRAY_SIZE(corne_layer_names)) strlcpy(text, corne_layer_names[corne_oled.layer], size);
            break;
        case CORNE_LINE_WPM:
            snprintf(text, size, "%u", corne_oled.wpm);
            break;
        case CORNE_LINE_CAPS:
            if (caps) strlcpy(text, "MAYUS", size);
            break;
        case CORNE_LINE_INFO:
            snprintf(text, size, "%u ppm%s", corne_oled.wpm, caps ? "  MAYUS" : "");
            break;
    }
}

static void corne_draw_lines(const corne_line_t *lines, uint8_t count, const corne_glyphs_t *font, uint8_t sizes, uint8_t width) {
    memset(corne_page, 0, sizeof(corne_page));
    for (uint8_t i = 0; i < count; i++) {
        const corne_line_t *line  = &lines[i];
        const bool          trail = line->source == CORNE_LINE_TRAIL;
        char                buffer[65];
        char               *text = buffer;
        corne_line_text(line, buffer, sizeof(buffer));

        uint8_t s = 0;
        while (font[s].size > line->size) s++;
        while (!trail && s + 1 < sizes && corne_text_width(text, &font[s]) > width) s++;
        const corne_glyphs_t *glyphs = &font[s];
        while (corne_text_width(text, glyphs) > width) {
            if (trail) {
                text++;
            } else {
                text[strlen(text) - 1] = '\\0';
            }
        }

        uint8_t left = trail ? 0 : (width - corne_text_width(text, glyphs)) / 2;
        for (; *text; text++) {
            const uint8_t glyph = corne_glyph_index(*text);
            corne_draw_glyph(width, glyphs, glyph, left, line->top + (line->size - glyphs->size) / 2);
            left += glyphs->widths[glyph] + corne_spacing(glyphs);
        }
    }
    oled_write_raw((const char *)corne_page, sizeof(corne_page));
}
`;

/** Names and characters of the plain keycodes, so that keys changed live with VIA show too. */
function generateKeyNames(): string[] {
  const chars = new Map<number, [plain: string, shifted: string]>();
  const names: [value: number, label: string][] = [];
  for (const { value, label, category } of KEYCODE_CATALOG) {
    const text = label.replace(/^(Num|ISO) (?=.$)/, '').replace(/^Num Ent$/, 'Enter');
    if (category === 'special' || category === 'modifiers' || value > (SHIFT | 0xff)) continue;
    if (category === 'letters') chars.set(value, [text.toLowerCase(), text]);
    else if (value & SHIFT) chars.set(value & 0xff, [chars.get(value & 0xff)?.[0] ?? text, text]);
    else if (value <= 0xff && [...text].length === 1 && category !== 'navigation')
      chars.set(value, [text, text]);
    else if (value <= 0xff) names.push([value, text]);
  }
  const quote = (char: string): string => `'${char === "'" || char === '\\' ? `\\${char}` : char}'`;
  return [
    'typedef struct {',
    '    uint8_t keycode;',
    '    char    plain;',
    '    char    shifted;',
    '} corne_key_char_t;',
    '',
    'static const corne_key_char_t corne_key_chars[] = {',
    ...[...chars].map(
      ([value, [plain, shifted]]) =>
        `    {0x${value.toString(16)}, ${quote(plain)}, ${quote(shifted)}},`
    ),
    '};',
    '',
    'typedef struct {',
    '    uint8_t     keycode;',
    '    const char *name;',
    '} corne_key_name_t;',
    '',
    'static const corne_key_name_t corne_key_names[] = {',
    ...names.map(([value, name]) => `    {0x${value.toString(16)}, ${cText(name)}},`),
    '};',
    '',
  ];
}

/**
 * `corne_record_key()`, called from process_record_user() before anything can swallow the
 * key. Needs the macro enum and, with `spanishAltGr`, the code from spanish.ts above it.
 */
export function generateKeyRecorder(
  keymap: Keymap,
  macroEnumName: (id: string) => string
): string[] {
  const macros = (keymap.macros ?? []).map(({ id, name }) => {
    return `        case ${macroEnumName(id)}: corne_show_key(0, ${cText(name || id)}); return;`;
  });
  const spanish = [
    '    if (altgr_held) {',
    '        for (uint8_t i = 0; i < ARRAY_SIZE(spanish_chars); i++) {',
    '            const spanish_char_t *entry = &spanish_chars[i];',
    '            if (entry->key == keycode) {',
    '                corne_show_char(spanish_uppercase(entry->key) ? entry->shifted : entry->plain);',
    '                return;',
    '            }',
    '        }',
    '        mods |= MOD_BIT(KC_RALT);',
    '    }',
  ];

  return [
    '#ifdef OLED_ENABLE',
    '#include <string.h>',
    '#include "transactions.h"',
    '',
    TYPES,
    'static uint32_t corne_key_at = 0;',
    '',
    ...generateKeyNames(),
    `static void corne_show_key(uint8_t mods, const char *name) {
    char *key = corne_oled.key;
    key[0]    = '\\0';
    if (mods & MOD_MASK_CTRL) strlcat(key, "Ctrl+", sizeof(corne_oled.key));
    if (mods & MOD_MASK_GUI) strlcat(key, "Win+", sizeof(corne_oled.key));
    if (mods & MOD_BIT(KC_LALT)) strlcat(key, "Alt+", sizeof(corne_oled.key));
    if (mods & MOD_BIT(KC_RALT)) strlcat(key, "AltGr+", sizeof(corne_oled.key));
    if (mods & MOD_MASK_SHIFT) strlcat(key, "Shift+", sizeof(corne_oled.key));
    strlcat(key, name, sizeof(corne_oled.key));
}

static void corne_type(char c) {
    uint8_t typed = strnlen(corne_oled.trail, sizeof(corne_oled.trail));
    if (typed == sizeof(corne_oled.trail)) {
        memmove(corne_oled.trail, corne_oled.trail + 1, --typed);
    }
    corne_oled.trail[typed++] = c;
    if (typed < sizeof(corne_oled.trail)) corne_oled.trail[typed] = '\\0';
}

static void corne_show_char(char c) {
    const char name[] = {c, '\\0'};
    corne_show_key(0, name);
    corne_type(c);
}

static bool corne_uppercase(uint8_t mods, uint8_t keycode) {
    const bool shift = mods & MOD_MASK_SHIFT;
    if (keycode > KC_Z) return shift;
#ifdef CAPS_WORD_ENABLE
    if (is_caps_word_on()) return true;
#endif
    return shift != host_keyboard_led_state().caps_lock;
}

static void corne_record_key(uint16_t keycode, keyrecord_t *record) {
    if (!record->event.pressed) return;
    corne_key_at = timer_read32();

    uint8_t mods = get_mods() | get_oneshot_mods();
    if (IS_QK_MOD_TAP(keycode) || IS_QK_LAYER_TAP(keycode)) {
        if (record->tap.count == 0) return;
        keycode &= 0xFF;
    } else if (IS_QK_MODS(keycode)) {
        const uint8_t packed = QK_MODS_GET_MODS(keycode);
        mods |= packed & 0x10 ? (packed & 0x0F) << 4 : packed;
        keycode &= 0xFF;
    }
`,
    ...(macros.length > 0 ? ['    switch (keycode) {', ...macros, '    }'] : []),
    '    if (keycode > 0xFF) return;',
    ...(keymap.config?.spanishAltGr ? spanish : []),
    `    const bool shortcut = mods & (MOD_MASK_CTRL | MOD_MASK_ALT | MOD_MASK_GUI);
    for (uint8_t i = 0; i < ARRAY_SIZE(corne_key_chars); i++) {
        const corne_key_char_t *entry = &corne_key_chars[i];
        if (entry->keycode != keycode) continue;
        if (shortcut) {
            const char name[] = {keycode <= KC_Z ? entry->shifted : entry->plain, '\\0'};
            corne_show_key(mods, name);
        } else {
            corne_show_char(corne_uppercase(mods, keycode) ? entry->shifted : entry->plain);
        }
        return;
    }
    for (uint8_t i = 0; i < ARRAY_SIZE(corne_key_names); i++) {
        if (corne_key_names[i].keycode != keycode) continue;
        corne_show_key(mods, corne_key_names[i].name);
        const uint8_t typed = strnlen(corne_oled.trail, sizeof(corne_oled.trail));
        if (keycode == KC_SPC && !shortcut) corne_type(' ');
        if (keycode == KC_BSPC && typed > 0) corne_oled.trail[shortcut ? 0 : typed - 1] = '\\0';
        if (keycode == KC_ENT) corne_oled.trail[0] = '\\0';
        return;
    }
}`,
    '#endif // OLED_ENABLE',
    '',
  ];
}

function generateSync(keymap: Keymap, timeout: number): string[] {
  const { clearKeysAfter = 0 } = keymap.config?.oledConfig ?? {};
  const lines = [
    'static void corne_receive_state(uint8_t size, const void *data, uint8_t reply_size, void *reply) {',
    '    memcpy(&corne_oled, data, sizeof(corne_oled));',
    '    corne_synced_at = timer_read32();',
    '}',
    '',
    'void keyboard_post_init_user(void) {',
    '    transaction_register_rpc(CORNE_OLED_SYNC, corne_receive_state);',
    '}',
    '',
    'void housekeeping_task_user(void) {',
    '    static corne_oled_state_t sent = {0};',
    '    if (!is_keyboard_master()) return;',
    '',
  ];
  if (oledRecordsKeys(keymap) && clearKeysAfter > 0) {
    lines.push(
      `    if (timer_elapsed32(corne_key_at) > ${clearKeysAfter * 1000}) {`,
      "        corne_oled.key[0]   = '\\0';",
      "        corne_oled.trail[0] = '\\0';",
      '    }'
    );
  }
  lines.push('    corne_oled.layer = get_highest_layer(layer_state | default_layer_state);');
  if (oledUsesWpm(keymap)) lines.push('    corne_oled.wpm   = get_current_wpm();');
  lines.push('    corne_oled.flags = host_keyboard_led_state().caps_lock ? CORNE_FLAG_CAPS : 0;');
  if (timeout > 0) {
    lines.push(
      `    if (last_input_activity_elapsed() > ${timeout * 1000}) corne_oled.flags |= CORNE_FLAG_ASLEEP;`
    );
  }
  lines.push(
    '',
    '    const bool changed = memcmp(&sent, &corne_oled, sizeof(sent)) != 0;',
    '    if (timer_elapsed32(corne_synced_at) < (changed ? 20 : 500)) return;',
    '    corne_synced_at = timer_read32();',
    '    if (transaction_rpc_send(CORNE_OLED_SYNC, sizeof(corne_oled), &corne_oled)) sent = corne_oled;',
    '}',
    ''
  );
  return lines;
}

function generateScreenData(side: string, screen: Screen): string[] {
  if (screen.frames.length > 0) {
    return cArray(
      `uint8_t corne_${side}_frames`,
      screen.frames.flatMap((frame) => [...frame])
    );
  }
  if (screen.lines.length === 0) return [];
  const tops = lineTops(screen.lines, screen.height);
  return [
    `static const corne_line_t corne_${side}_lines[] = {`,
    ...screen.lines.map(
      ({ source, size, index = 0, text }, i) =>
        `    {${LINE_SOURCES[source]}, ${size}, ${tops[i]}, ${index}, ${text === undefined ? 'NULL' : cText(text)}},`
    ),
    '};',
  ];
}

function drawCall(side: string, screen: Screen): string {
  if (screen.frames.length > 1) {
    const offset = `timer_read32() / ${screen.frameDelay} % ${screen.frames.length} * ${OLED_FRAME_BYTES}`;
    return `oled_write_raw_P((const char *)&corne_${side}_frames[${offset}], ${OLED_FRAME_BYTES});`;
  }
  if (screen.frames.length === 1)
    return `oled_write_raw_P((const char *)corne_${side}_frames, ${OLED_FRAME_BYTES});`;
  if (screen.lines.length === 0) return 'oled_clear();';
  const font = `corne_font_${screen.font}`;
  return `corne_draw_lines(corne_${side}_lines, ARRAY_SIZE(corne_${side}_lines), ${font}, ARRAY_SIZE(${font}), ${screen.width});`;
}

/** Everything of the screens except corne_record_key(). */
export function generateOled(keymap: Keymap): string[] {
  const screens = screensOf(keymap);
  if (screens === null) return [];
  const { config, left, right } = screens;
  const timeout = config.timeout ?? DEFAULT_TIMEOUT;
  const drawsText = left.lines.length > 0 || right.lines.length > 0;

  const lines = ['', '#ifdef OLED_ENABLE'];
  if (!oledRecordsKeys(keymap))
    lines.push('#include <string.h>', '#include "transactions.h"', '', TYPES);
  if (drawsText) {
    lines.push(DRAWING_TYPES);
    lines.push(...generateFonts([left, right]));
    lines.push(...cArray('uint8_t corne_extra_codes', EXTRA_CODES), '');
    lines.push('static const char *const corne_layer_names[] = {');
    lines.push(...keymap.layers.map(({ name }) => `    ${cText(name)},`), '};', '');
    lines.push(DRAWING);
  }
  lines.push(...generateScreenData('left', left), ...generateScreenData('right', right), '');
  lines.push(...generateSync(keymap, timeout));

  // The offhand screen is mounted the other way round, so crkbd turns it by default.
  const rotationOf = (screen: Screen, offhand: boolean): string => {
    if (screen.vertical) return screen.flip ? 'OLED_ROTATION_90' : 'OLED_ROTATION_270';
    return screen.flip !== offhand ? 'OLED_ROTATION_180' : 'OLED_ROTATION_0';
  };
  lines.push(
    'oled_rotation_t oled_init_user(oled_rotation_t rotation) {',
    `    return is_keyboard_master() ? ${rotationOf(left, false)} : ${rotationOf(right, true)};`,
    '}',
    '',
    '// "Left" is the half plugged into USB.',
    'bool oled_task_user(void) {',
    '    bool asleep = corne_oled.flags & CORNE_FLAG_ASLEEP;',
    '    // The other half goes dark by itself when the computer turns this one off.',
    `    if (timer_elapsed32(corne_synced_at) > ${(timeout || DEFAULT_TIMEOUT) * 1000}) asleep = true;`,
    '    if (asleep) {',
    '        oled_off();',
    '        return false;',
    '    }',
    '    if (!is_oled_on()) oled_on();',
    '',
    '    if (is_keyboard_master()) {',
    `        ${drawCall('left', left)}`,
    '    } else {',
    `        ${drawCall('right', right)}`,
    '    }',
    '    return false;',
    '}',
    '',
    '#endif // OLED_ENABLE'
  );
  return lines;
}
