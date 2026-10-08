# Roadmap - Corne CLI

Current version: **0.8.0** (see `package.json`). This file tracks what's actually
built vs. planned — if a feature isn't listed here as done, assume it isn't, even if
an older draft of this file said otherwise.

## Done

### Bootloader & device detection
- HID-based bootloader detection (`src/core/bootloader/detector.ts`): DFU (STM32),
  Atmel/LUFA DFU-programmer, Caterina (Pro Micro/Arduino), HalfKay (Teensy), QMK HID,
  WB32 DFU, BootloadHID.
- Cross-platform UF2/mass-storage bootloader volume detection
  (`src/core/bootloader/volume.ts`): RP2040-style boards (RPI-RP2) show up as mass
  storage, not HID, so this is checked separately on Windows (PowerShell `Get-Volume`),
  macOS (`/Volumes`) and Linux (`/media`, `/run/media`). `device:info` reports both
  HID bootloaders and this volume in one place.
- `device:info` / `device:wait` commands.

### Keymap management
- JSON profile system (`keymap create/list/edit/show/delete`) with validation
  (`KeymapValidator`) and 15 starter templates (`templates/*.json`).
- Template picking UX (`src/core/keymap/templates.ts`): `templates:list` shows each
  template's description and layer names instead of bare filenames; `keymap create`
  without `--template` prompts interactively (name + description + a preview of the
  Base layer) instead of silently defaulting to `qwerty`. Also fixed two real bugs:
  `keymap create --template` resolved the templates folder relative to the current
  directory instead of the installed package (silently failed for a
  globally-installed `corne-cli` run from outside the repo); and `templates:list` /
  `templates:apply` were never registered on the `corne-cli` program in `src/cli.ts`
  at all — the commands existed in `src/commands/templates.ts` but were unreachable
  from the actual CLI binary, only callable by importing the functions directly
  (which is how the existing tests exercised them).
- Visual preview of the Corne's real physical shape (`keymap preview`,
  `renderLayerShape` in `src/core/keymap/layout.ts`) — shared by the interactive
  editor so both always show the same thing.
- Interactive editor (`keymap edit`) for keys, macros, combos, OLED config and
  profile settings.
- Non-interactive, agent/script-friendly equivalents: `keymap set-key`,
  `keymap macro add|list|remove`, `keymap combo add|list|remove`, `keymap show --json`.

### QMK integration
- `keymap install`: generates `keymap.c` (+ `rules.mk` when VIA/combos need flags),
  compiles with `qmk compile`, and flashes.
- `keymap flash`: re-flash an already-compiled UF2 without recompiling.
- Converter auto-detection (`promicro_rp2040` → `rp2040_ce` fallback) and layout macro
  auto-detection from keyboard name.
- Cross-platform QMK home detection (`HOME`/`USERPROFILE`), fixed as part of the
  Windows detection work above.

### OLED animations (no QMK required)
- GIF/image → QMK C code (`oled generate`), custom text displays (`oled text`),
  WPM-reactive animations (`oled wpm`), auto keyboard/OLED-size detection
  (`oled detect`), template browsing (`oled templates`), interactive wizard
  (`oled wizard`). Layer-specific animations (`oled layers`) are experimental.

### VIA support (firmware-side)
- `keymap install --via` (or `config.via.enabled` in the profile) generates
  `VIA_ENABLE`/`via.h` so the keyboard can be remapped from
  [caniusevia.com](https://caniusevia.com) after flashing.
- **Not implemented**: a CLI-side VIA HID protocol client (`via:sync`-style instant
  terminal push). Editing happens on the JSON profile and takes effect after the next
  `keymap install`.

### Composed modes
- `keymap compose <name> --modes a,b,c`: merges several profiles/templates into one
  firmware with a mode-selector layer (`src/core/keymap/composer.ts`).
- `keymap switch-mode <name> <mode>`: switches the active mode live over Raw HID,
  no reflash (`src/core/keymap/livesync.ts`).

### Platform support
- macOS: QMK MSYS-equivalent setup helper (`system:macos-setup`).
- Windows: QMK home + bootloader volume detection fixed to work natively (previously
  macOS-only paths caused `keymap install`/`device:info` to silently fail on Windows).
- Linux: bootloader volume detection added (not yet verified on real hardware).

## In progress / known gaps

- **VIA live sync from the terminal** — currently just an idea, no code started. If
  picked up, scope is a real VIA HID protocol client, not just more CLI flags.
- **ESLint debt** — ~19 pre-existing errors, mostly unused vars/`require()` in test
  files (see `AGENTS.md` → Common Errors). Not blocking, but worth chipping away at.
- **Legacy flat docs** — `docs/*.md` written before the `funcional/`/`tecnica/`
  split (OLED, macOS setup, GIF animations, etc.) still live loose at the root of
  `docs/`; migrating them is tracked but not scheduled.
- **Consolidate `programmer`/`developer`/`fullstack` templates** — `programmer.json`
  and `developer.json` both target "coding on a Corne" but diverge on real layout
  decisions (e.g. brackets on the base layer vs. on a symbol layer) and
  `programmer.json`'s Símbolos layer has a bug: `(`/`)` are duplicated on two
  different keys instead of using that space for something else. Fixing this means
  actually redesigning keycodes, which depends on the user's workflow (Vim vs.
  VS Code vs. terminal-heavy) — blocked until that's decided, not a code-complexity
  problem. `fullstack.json` is a different thing (built for `keymap compose`, not a
  standalone layout) and doesn't need to be folded in.

## Ideas (not committed, no code started)

- RGB/underglow support.
- Linux packaging (apt/AUR).
- A real-hardware test pass for Linux volume detection and composed-mode Raw HID
  switching (both currently verified only via mocked `node-hid`/`child_process` in
  `npm test`).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Most useful right now: testing the Windows
and Linux detection fixes on real hardware, and chipping away at the ESLint backlog.
