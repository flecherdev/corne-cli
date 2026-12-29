# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A Node.js/TypeScript CLI (`corne-cli` / `corne`) for customizing Corne (crkbd) split keyboards running QMK firmware: generates keymap C code from JSON profiles, generates OLED animations from GIFs/images (no QMK required), detects USB bootloaders, and drives `qmk compile`/flash as child processes. It does not link against QMK — it shells out to the `qmk` CLI which must be installed separately.

## Commands

```bash
npm run dev              # Run CLI directly with tsx (no compile step)
npm run build             # Compile TypeScript to dist/
npm run check              # typecheck + lint (run before committing)
npm run typecheck
npm run lint
npm test                    # Jest
npm test -- --testPathPattern=keymap   # Run a single test file/suite
npm run test:watch
npm run test:coverage       # Enforces 70% branches/functions/lines/statements (jest.config.js)
npm run format               # Prettier write on src/ and tests/
```

`npm run dev -- <args>` passes args through to the CLI (e.g. `npm run dev -- keymap install miclayout --no-flash`).

## Architecture

**Entry point**: `src/cli.ts` builds a single Commander program and delegates command registration to each `src/commands/*.ts` module (`registerKeymapCommands`, `registerOLEDCommands`, `registerSetupCommand`, etc.). Add new commands by registering them there, not by growing `cli.ts` itself.

**`src/core/keymap/`** — the keymap pipeline, kept as separate single-purpose modules:
- `manager.ts` (`ProfileManager`) — reads/writes keymap JSON profiles under `profiles/` (created at runtime, gitignored).
- `keycodes.ts` — the only keycode table: validation, C source (including names QMK removed), VIA 16-bit values, labels and categories. Never keep a second table.
- `validator.ts` (`KeymapValidator`) — validates a `Keymap` JSON shape before generation.
- `generator.ts` (`KeymapGenerator`) — turns a validated `Keymap` into QMK `keymap.c` source: keycode table, per-layer layout macro expansion (crkbd uses `LAYOUT_split_3x6_3` by default via `getDefaultLayoutMacro`), OLED task/render functions when `keymap.config.oledConfig.enabled`, and VIA `#include`.
- `converter.ts` (`KeymapConverter`) — orchestrates validate → generate → write-to-file for one-shot JSON→C conversion (used by `compile`/`convert`-style commands).
- `layout.ts` — the Corne's physical shape (3×6+6 rows + 3+3 thumb cluster, 42 flat positions matching `Layer.keys.flat()` order). `renderLayerShape()` is the one renderer both `keymap preview` and the interactive key editor use, so they never drift apart; `getFlatKey`/`setFlatKey`/`rowColFromIndex` are the only sanctioned way to read/write a key by flat position.
- `spanish.ts` — C for `config.spanishAltGr` (AltGr + N = ñ on a US layout, through Windows Alt codes). Hooks into the single `process_record_user`.
- `layers.ts`, `oled.ts`, `wpm.ts` — layer/OLED/WPM-specific helpers used by the generator and `commands/oled.ts`.

**Macros & combos**: `Keymap.macros`/`Keymap.combos` (`src/types/index.ts`) feed `KeymapGenerator`'s `generateMacroEnum`/`generateProcessRecordUser`/`generateCombos`. Macro dispatch and keylog-OLED capture are intentionally emitted as **one** `process_record_user` (`generateProcessRecordUser`) — never add a second definition of that C function. Combos need `COMBO_ENABLE = yes` in `rules.mk`; get the full set of required rules.mk lines (VIA included) from `KeymapGenerator.getRequiredRulesMk(keymap)` rather than hardcoding flags. Edit keys/macros/combos either through `keymap edit`'s interactive menu or the non-interactive `keymap set-key` / `keymap macro add|list|remove` / `keymap combo add|list|remove` commands (the latter are meant for scripts and AI agents — no prompts, `--json` on the list commands, non-zero exit on failure). See `AGENTS.md` → "Keys, Macros & Combos" for usage examples.

Unrelated to keymap generation: `commands/oled.ts` can produce OLED animation headers straight from a GIF/image via `sharp`, independent of QMK/keymaps.

**`src/core/bootloader/`** — USB device detection over `node-hid`.
- `detector.ts` (`BootloaderDetector`, exported as singleton `bootloaderDetector`) lists/matches HID devices against known bootloader VID/PIDs (`constants.ts`), with a 1s in-memory device cache (`getDevices`/`clearDeviceCache`) to avoid hammering `node-hid` on repeated calls within the same tick.
- Used by `commands/device.ts` (`device:info`, `device:wait`) and by the install/flash flow to detect the RPI-RP2 bootloader volume.

**`src/core/firmware/`** — install/flash flow, with no prompts or console output so both `commands/keymap.ts` and the API use it: `writeKeymapSources` writes `keymap.c`/`rules.mk`/`config.h` into `<qmk_home>/keyboards/<keyboard>/keymaps/<name>/` (removing stale generated files, backing up hand-written ones), `buildFirmware` runs `qmk compile` per converter (`promicro_rp2040`, then `rp2040_ce`) until one leaves a UF2, `flashUf2` copies it to the bootloader volume.

**`src/core/keyboard/`** — an already-flashed keyboard over Raw HID: `rawhid.ts` (channel), `via.ts` (VIA client: read/write layers live). Cannot be verified without hardware; tests use `tests/mocks/via-keyboard.mock.ts`.

**`src/core/launcher/`** — `corne launcher`: registers `corne://` on Windows so corne-web can open `corne serve`. Any website can open that link, so never read anything from it.

**`src/server/`** — `corne serve`, the local HTTP API consumed by the separate [corne-web](https://github.com/flecherdev/corne-web) repo. Handlers only translate HTTP to `src/core`. Contract in `docs/tecnica/API_LOCAL.md`; keep it in sync.

**Lazy loading**: heavy native deps (`sharp`, `node-hid`) are `require()`'d lazily inside a getter, not imported at module top-level, so commands that don't touch USB/images stay fast to load:
```typescript
let sharpModule: typeof import('sharp') | null = null;
function getSharp(): typeof import('sharp') {
  if (!sharpModule) sharpModule = require('sharp');
  return sharpModule!;
}
```

**Types**: `src/types/index.ts` defines the `Keymap`/`Layer`/`OLEDDisplayConfig` shapes shared across `core/keymap/*`; treat this as the source of truth for the keymap JSON schema (also mirrored by `templates/*.json`).

## Conventions

- TypeScript `strict: true` (tsconfig.json). Prefer `unknown` over `any`.
- Wrap `case` blocks that contain lexical declarations (`const`/`let`) in `{}` to satisfy ESLint.
- Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).
- Keymap profiles live in `profiles/` (runtime, user data); keymap templates live in `templates/` (JSON, checked in).

## Testing notes

- Tests live in `tests/unit/` (mirrors `src/` structure) with mocks in `tests/mocks/` (e.g. `usb-device.mock.ts` for `node-hid`).
- Some tests mock USB via `node-hid` and may behave differently without real hardware attached.
- Coverage excludes `src/cli.ts` and `src/index.ts` (see `jest.config.js`).

## Test hardware on hand

- Corne (crkbd), 42-key split, 3x6_3 layout, RP2040 MCU (RP2040 Zero-compatible), bootloader volume `RPI-RP2`, 128x32 OLED on both sides.
- Current working profile: `profiles/miclayout.json`. See `AGENTS.md` for its exact layer layout, the manual compile/flash command sequence, and detailed converter/VIA troubleshooting steps.
