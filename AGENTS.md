# Corne CLI - Agent Guide

## Quick Commands

```bash
# Development
npm run dev           # Run CLI with tsx (no compile)
npm run build         # Compile TypeScript to dist/

# Verification (run before提交)
npm run check         # typecheck + lint
npm run typecheck    # TypeScript only
npm run lint         # ESLint only
npm test             # Jest tests

# Format
npm run format        # Prettier write
```

## Project Structure

```
src/
├── cli.ts            # Entry point, command registration
├── commands/         # Command implementations
│   ├── keymap.ts    # Keymap CRUD + install + flash
│   ├── oled.ts      # OLED animation generation
│   ├── device.ts    # USB device detection
│   ├── setup.ts     # Setup wizard
│   ├── templates.ts # Template apply/list
│   ├── serve.ts     # `corne serve`: local HTTP API
│   └── macos.ts     # macOS QMK setup
├── core/
│   ├── bootloader/  # HID detection, bootloader volume
│   ├── firmware/    # Generate sources, run QMK, copy the UF2 (no prompts, no console)
│   ├── keyboard/    # Raw HID channel + VIA client (live key editing)
│   └── keymap/      # Generator, Manager, Validator, Converter, Layout
├── server/          # HTTP layer over core (routes, jobs, access control)
└── types/           # TypeScript interfaces
tests/
└── unit/            # Generator, validator, layout, detector, etc.
```

## Key Patterns

### Lazy Loading
Heavy native deps (`sharp`, `node-hid`) use lazy require:
```typescript
let sharpModule: typeof import('sharp') | null = null;
function getSharp(): typeof import('sharp') {
  if (!sharpModule) sharpModule = require('sharp');
  return sharpModule!;
}
```

### Bootloader Detection
Cached with 1s TTL in `src/core/bootloader/detector.ts`.

### Keymap Generation
`KeymapGenerator` in `src/core/keymap/generator.ts` converts JSON to QMK C code.

### Physical Layout
`src/core/keymap/layout.ts` is the single source of truth for the Corne's physical
shape (3 rows of 6+6 keys + 3+3 thumb cluster, 42 positions total, indexed the same
way as `Layer.keys.flat()`). Both `keymap preview` and the interactive key editor
render through `renderLayerShape()` so they always show the same thing. Use
`getFlatKey`/`setFlatKey`/`rowColFromIndex` instead of indexing `layer.keys` by hand.

### Bundled templates
`src/core/keymap/templates.ts` is the single sanctioned way to read `templates/*.json`
(`getTemplatesDir`, `listBundledTemplates`, `loadBundledTemplate`) — it resolves the
path relative to this module (`__dirname`), never `process.cwd()`, so it works the
same whether you're running from the repo in dev or from a globally-installed
package run from anywhere. `keymap create`, the `setup` wizard, and `templates:list`
all go through it; don't re-read the templates directory by hand elsewhere.
`keymap create <name>` without `--template` now prompts interactively (name +
description + a preview of the Base layer via `renderLayerShape`) instead of silently
defaulting to `qwerty`; pass `--template <name>` explicitly to keep it non-interactive
for scripts/agents.

## Common Errors

1. **TypeScript strict**: Uses `strict: true` in tsconfig.json
2. **ESLint**: 0 errors expected (warnings remain). Prefer `unknown` over `any`
3. **Case declarations**: Wrap lexical declarations in `case` blocks with `{}`

## Testing

- Tests in `tests/unit/`
- Some tests mock USB with `node-hid` - may fail on CI without hardware
- Run specific test: `npm test -- --testPathPattern=keymap`

## Important Files

- `.github/copilot-instructions.md` - Legacy agent docs
- `CHANGELOG.md` - Version history
- `templates/` - Keymap templates (JSON)
- `profiles/` - User keymap profiles (created at runtime)
- `TEST_KEYBOARD.md` - Test hardware specifications

## Test Hardware

- **Keyboard**: Corne (crkbd) - 42 keys, split 3x6_3 layout
- **MCU**: RP2040 (RP2040 Zero compatible)
- **Key conversion**: CLI auto-detects converter (`promicro_rp2040` first, fallback `rp2040_ce`)
- **Bootloader volume**: RPI-RP2 (appears when in bootloader mode)
- **Layout macro**: Auto-detected from keyboard name (crkbd → `LAYOUT_split_3x6_3`)
- **OLED**: Yes, 128x32 display on both sides
- **Current Profile**: `miclayout` (QWERTY base, Numbers/Symbols on MO(1), Functions on MO(2))
- **Layout Keys**:
  - Left: Tab, QWERT | ASDFG | ZXCVB + LGui MO(1) Space
  - Right: YUIOP Del | HJKL; ' | N M,./ Esc + Ent MO(2) RAlt

## Troubleshooting

If keyboard flashes but USB is not detected:
- Check `CONVERT_TO` value - try `promicro_rp2040` if `rp2040_ce` fails
- The CLI auto-detects: uses `promicro_rp2040` first, falls back to `rp2040_ce`
- Pass `--converter promicro_rp2040` explicitly if auto-detect fails
- Verify bootloader is working (RPI-RP2 volume appears in Finder)
- Run `corne-cli device:info` to check USB detection

## Keymap Generation

To generate a new keymap:
1. Edit `profiles/miclayout.json` with the desired layout
2. Run: `node dist/cli.js keymap install miclayout --no-flash`
3. Compile: `qmk compile -kb crkbd -km miclayout -e CONVERT_TO=rp2040_ce`
4. Flash: Copy .uf2 to RPI-RP2 volume

## Converter Auto-Detection

The `install` command now auto-detects the RP2040 converter:
```bash
# Auto-detect (tries promicro_rp2040 first, then rp2040_ce)
corne keymap install miclayout --rp2040

# Explicit converter
corne keymap install miclayout --converter rp2040_ce
corne keymap install miclayout --converter promicro_rp2040
```

The layout macro is also auto-detected from keyboard name. Custom layouts can override:
```json
"config": { "layoutMacro": "LAYOUT_split_3x6_3" }
```

## Home Row Mods

Mod-tap keycodes (`LGUI_T(KC_A)`, `LALT_T(KC_S)`, `LCTL_T(KC_D)`, `LSFT_T(KC_F)`,
mirrored `RSFT_T`/`RCTL_T`/`RALT_T`/`RGUI_T`) let a key send a letter on tap and act
as a modifier on hold — the `dev` template uses this on A/S/D/F and J/K/L/;.
All keycode knowledge lives in `src/core/keymap/keycodes.ts` (validation, C source, VIA
values, labels). Add new keycodes there only: the validator and the generator used to
keep separate tables, and every time they diverged a key silently became `KC_NO`.
`writeKeymapSources()` now refuses to build a keymap with untranslatable keycodes.

For mod-tap to feel right instead of misfiring on fast rolls, set
`config.tappingTerm` (ms; 170-200 is a reasonable start) and
`config.permissiveHold: true` on the profile, plus `config.chordalHold: true` and
`config.flowTapTerm: 150` for home row mods. `KeymapGenerator.getConfigH()` turns
those into a `config.h` with `#define TAPPING_TERM`/`#define PERMISSIVE_HOLD`, and
`installKeymapCommand` writes it alongside `keymap.c`. Don't mod-tap `KC_ESC` —
Vim needs it to respond instantly, and tap-hold's delay is noticeable there.

## Spanish on a US layout

`config.spanishAltGr: true` makes AltGr + N write ñ, AltGr + vowel write accents, and so on
(table in `src/core/keymap/spanish.ts`). The firmware sends Windows Alt codes, so it only
works on Windows, needs `keymap install` once, and leaves `'` and `"` free of dead keys.
Every template turns it on, and a test requires it.

## VIA Support

VIA lets you edit keymaps live from [caniusevia.com](https://caniusevia.com) without reflashing.

Enable VIA in the profile:
```json
"config": {
  "via": { "enabled": true }
}
```

Or pass `--via` during install:
```bash
corne keymap install miclayout --via
```

The CLI will prompt to enable VIA if not set in config and `--yes` is not passed. When enabled, generates:
- `rules.mk`: `VIA_ENABLE = yes`, `LTO_ENABLE = yes`, `VIA_INSECURE = yes`
- `keymap.c`: `#include "via.h"`

With VIA firmware on the keyboard, `src/core/keyboard/via.ts` reads and writes its layers
live, without reflashing. It is exposed through `corne serve` (`GET`/`PUT
/api/keyboard/layers`), which [corne-web](https://github.com/flecherdev/corne-web) uses. Only keys travel this way; macros, combos,
OLED and tapping settings still need `keymap install`.

## Local API (`corne serve`)

`corne serve [--port 4242] [--web <dir>] [--origin <url>]` exposes `src/core` over HTTP on
127.0.0.1. Contract, access control and VIA details:
[docs/tecnica/API_LOCAL.md](docs/tecnica/API_LOCAL.md). Changing a route or a response
shape is a breaking change for the separate corne-web repository.

## Keys, Macros & Combos

Two ways to change what a key does: the interactive editor, or single-shot commands
meant for scripts/AI agents (no prompts, exit code 1 on failure, `--json` where useful).

### Interactive editor

`corne keymap edit <name>` now has **Keys**, **Macros**, and **Combos** menu entries in
addition to OLED/description/settings. All three render the keyboard's real physical
shape (`renderLayerShape`, `src/core/keymap/layout.ts`) before asking for input, so you
always see the Corne's actual stagger + thumb cluster, not just a raw key list. Adding a
macro offers to assign it to a key immediately; adding a combo lets you reference key
positions by the numbers shown in the rendered shape instead of typing keycodes by hand.

### Non-interactive commands

```bash
# Set a single key: layer, flat position (0-41, per `keymap preview`), new keycode
corne keymap set-key miclayout --layer 0 --pos 1 --code KC_SEMICOLON

# Macros (SEND_STRING text, or a tap-sequence of keycodes)
corne keymap macro add miclayout --id M0 --name email --text "hi@example.com"
corne keymap macro add miclayout --id M1 --name hi --tap "KC_H KC_I"
corne keymap macro list miclayout [--json]
corne keymap macro remove miclayout M0

# Combos: N keycodes held together -> one output keycode
corne keymap combo add miclayout --keys KC_J,KC_K --output KC_ESC --name esc
corne keymap combo list miclayout [--json]
corne keymap combo remove miclayout 0

# Read the full keymap as JSON (for an agent to inspect current state)
corne keymap show miclayout --json
```

Reference a macro from a key with `MACRO(<id>)` as the keycode, e.g.
`corne keymap set-key miclayout --layer 0 --pos 5 --code "MACRO(M0)"`.

Combos accept `--term <ms>`, emitted as a per-combo `get_combo_term()`.

Generated code: macros, the keys shown on the OLED and Spanish AltGr share a single `process_record_user`
(see `KeymapGenerator.generateProcessRecordUser` in `generator.ts` — never add a second
definition of that function). `keymapGenerator.getRequiredRulesMk(keymap)` returns every
flag the keymap needs in `rules.mk`, VIA included.

## Composed modes (multiple roles, one firmware)

`corne keymap compose <name> --modes fullstack,designer,pixel-art [--key-pos 36]`
(`src/core/keymap/composer.ts`) merges several profiles/templates into one keymap: all
their layers concatenated (with `MO`/`TT`/`TG`/`TO`/`OSL`/`LT` layer numbers and
`MACRO(id)` references offset to the new global numbering, macro ids prefixed per mode
to avoid collisions), plus a mode-selector layer. Each mode's Base layer has one thumb
key (position 36 by default) replaced with `MO(<selector layer>)`; hold it and tap
1/2/3... to `TO()` straight into any other mode — instant, no reflash. The output is an
ordinary `Keymap`, so `keymap install`/`preview`/`edit` work on it unchanged. See
[docs/funcional/MODOS_COMPUESTOS.md](docs/funcional/MODOS_COMPUESTOS.md).

By default, `compose` also enables Raw HID (`config.liveSwitch`, `RAW_ENABLE = yes` in
rules.mk) and records `config.composedModes` (label → starting layer) on the saved
profile. `corne keymap switch-mode <name> <mode>` (`src/core/keymap/livesync.ts`) then
switches modes **from the terminal** instead of holding the thumb key — it sends a
Raw HID command (usage page `0xFF60`/usage `0x61`, filtered by `isCorneKeyboard()` from
`src/core/bootloader/constants.ts`) to the already-connected (non-bootloader) keyboard,
which calls `layer_move()` via the `raw_hid_receive()` handler `KeymapGenerator`
generates. This is the first CLI code path that *writes* to an already-connected
keyboard — the real USB round-trip can only be verified on physical hardware, not by an
AI agent; treat changes here with extra care and prefer running `npm test` (which mocks
`node-hid`, see `tests/unit/keymap/livesync.test.ts`) plus a manual check on real
hardware over assuming it works. Disable with `keymap compose --no-live-switch`.