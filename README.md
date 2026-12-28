# Corne CLI

> CLI tool for customizing Corne split keyboards with QMK firmware and animated OLED displays

[![npm version](https://img.shields.io/npm/v/corne-cli.svg)](https://www.npmjs.com/package/corne-cli)
[![Node](https://img.shields.io/badge/Node-18%2B-green.svg)](https://nodejs.org/)

## Install

```bash
npm install -g corne-cli

# Or use without installing
npx corne-cli --help
```

## Commands

### Keymap Management

```bash
# Create new keymap profile (omit --template to pick interactively, with
# descriptions and a preview of each candidate's Base layer)
corne-cli keymap create my-layout --template qwerty

# List all profiles
corne-cli keymap list

# Edit existing keymap (interactive: keys, macros, combos, OLED, settings)
corne-cli keymap edit my-layout

# Visual preview of a layer (shows the real Corne 3x6+3 shape)
corne-cli keymap preview my-layout

# Delete keymap
corne-cli keymap delete my-layout

# Generate keymap.c, compile with QMK, and flash
corne-cli keymap install my-layout --rp2040 --via
```

See `corne-cli keymap --help` for the full subcommand tree (`set-key`, `macro`,
`combo`, `compose`, `switch-mode`) — non-interactive variants meant for scripts/AI
agents are documented in [AGENTS.md](AGENTS.md).

### Web UI and local API

```bash
# Expose profiles, live key editing and firmware builds on http://127.0.0.1:4242/api
corne-cli serve

# Same, plus a built copy of the corne-web interface on the same address
corne-cli serve --web ../corne-web/dist
```

With VIA firmware on the keyboard, key changes apply instantly, without reflashing.
Endpoints and access control: [API_LOCAL.md](docs/tecnica/API_LOCAL.md).

### OLED (No QMK Required!)

```bash
# Convert image/GIF to OLED C code
corne-cli oled generate animation.gif --output oled_animation.h

# Options:
#   -s, --side <left|right|both>  Display side (default: both)
#   -o, --output <path>           Output file
#   -p, --preview                 Show ASCII preview
#   -w, --width <pixels>          OLED width (default: 128)
#   -t, --height <pixels>         OLED height (default: 32)
#   -r, --rotate <degrees>        Rotation (0, 90, 180, 270)

# Generate custom text for OLED
corne-cli oled text

# WPM-based animations (responds to typing speed)
corne-cli oled wpm

# Detect OLED size from keyboard
corne-cli oled detect

# List OLED templates
corne-cli oled templates
```

### Flash Firmware

```bash
# Copy the latest compiled UF2 to the keyboard (must already be in bootloader mode)
corne-cli keymap flash --keyboard crkbd
```

`keymap install` (above) compiles and flashes in one step; `keymap flash` is for
re-flashing an already-compiled UF2 without recompiling.

### Device

```bash
# Show connected device info: HID bootloaders (DFU/Caterina/HalfKay/...) and any
# mounted UF2/mass-storage bootloader volume (RP2040-style boards)
corne-cli device:info

# Wait for a bootloader to appear (useful right after a reset)
corne-cli device:wait
```

### Templates

```bash
# List templates (name, description and layer names — not just bare filenames)
corne-cli templates:list

# Apply a template to a new profile
corne-cli templates:apply qwerty
```

### macOS Setup

```bash
corne-cli system:macos-setup --yes
```

## Example: Animated OLED

```bash
# 1. Convert your GIF to OLED C code (no QMK needed!)
corne-cli oled generate my-animation.gif -o oled_animation.h

# 2. Use in your keymap.c:
#include "oled_animation.h"

bool oled_task_user(void) {
    // Render animation on right OLED
    oled_write_raw_P(animation_frames[frame_index], OLED_SIZE);
    return false;
}
```

## Project Structure

```
corne-cli/
├── src/
│   ├── cli.ts              # Main entry, command registration
│   ├── commands/           # CLI commands
│   │   ├── keymap.ts       # Keymap CRUD + install/flash + keys/macros/combos
│   │   ├── oled.ts         # OLED animation generation (no QMK required)
│   │   ├── device.ts       # USB/bootloader device info
│   │   ├── setup.ts        # Interactive setup wizard
│   │   ├── templates.ts    # Template list/apply
│   │   ├── serve.ts        # Local HTTP API
│   │   └── macos.ts        # macOS QMK setup helper
│   ├── server/             # HTTP layer over core
│   └── core/
│       ├── bootloader/     # HID + UF2 volume bootloader detection
│       ├── firmware/       # QMK sources, compile, flash
│       ├── keyboard/       # Raw HID + VIA client
│       └── keymap/         # Keycodes, generator, validator, composer, layout, live-switch
├── templates/               # Keymap templates (JSON)
└── profiles/                # User keymaps (runtime, gitignored)
```

## Development

```bash
# Build
npm run build

# Test
npm test

# Lint
npm run lint

# Format
npm run format
```

## VIA Support (firmware-side)

Pass `--via` to `keymap install` (or set `config.via.enabled` in the profile JSON) to
generate firmware with VIA enabled, so you can remap keys live from
[the VIA web app](https://caniusevia.com) **after** flashing once — no CLI involved at
that point.

The CLI also speaks the VIA protocol: `corne-cli serve` reads and writes the keys of a
connected keyboard live. Macros, combos, OLED and tapping settings are compiled into the
firmware, so those still need `keymap install`. Keymaps built with `keymap compose` can
switch the active mode with `keymap switch-mode`.

---

## Documentation

- **[USER_GUIDE.md](USER_GUIDE.md)** - Complete usage guide
- **[AGENTS.md](AGENTS.md)** - Architecture, command patterns, and agent-facing usage (source of truth)
- **[ROADMAP.md](ROADMAP.md)** - Feature roadmap
- **[CONTRIBUTING.md](CONTRIBUTING.md)** - Contribution guidelines
- **[docs/](docs/)** - Additional documentation ([funcional/](docs/funcional/) y [tecnica/](docs/tecnica/) para lo nuevo)
  - [Editor de keymap: teclas, macros, combos](docs/funcional/EDITOR_KEYMAP.md) - Ver la forma del teclado y editar sin reflashear todo el tiempo
  - [Modos compuestos](docs/funcional/MODOS_COMPUESTOS.md) - Varios perfiles en un firmware, cambio de modo sin reflashear
  - [OLED Animations](docs/QUICKSTART_ANIMATED.md) - Animated GIF guide
  - [WPM Animations](docs/WPM_ANIMATIONS.md) - Speed-reactive displays
  - [macOS Setup](docs/MACOS_QMK_SETUP.md) - macOS installation guide

## License

MIT