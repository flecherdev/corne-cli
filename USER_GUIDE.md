# Corne CLI - User Guide

## Quick Start

```bash
# Install
npm install -g corne-cli

# Create a keymap
corne-cli keymap create my-layout --template qwerty

# Generate keymap.c, compile with QMK, and flash
corne-cli keymap install my-layout --rp2040 --via
```

Profiles are saved in `profiles/` inside the directory where you run the command.

## Web UI

[corne-web](https://github.com/flecherdev/corne-web) edits keys, macros, combos and OLED in
the browser. Run this and open <https://flecherdev.github.io/corne-web/>:

```bash
corne-cli serve
```

On Windows, `corne-cli launcher install` (once, from your profiles folder) lets the page
start it with a button.

With VIA firmware on the keyboard, key changes apply instantly.

## OLED (No QMK Required!)

Generate OLED C code directly from Corne CLI - no QMK installation needed!

```bash
# Convert image/GIF
corne-cli oled generate image.gif --output anim.h

# Generate text display
corne-cli oled text

# WPM-based animations
corne-cli oled wpm

# Detect OLED size from keyboard
corne-cli oled detect
```

### Using Generated OLED Code

```c
// In your keymap.c
#include "anim.h"

bool oled_task_user(void) {
    oled_write_raw_P(animation[frame], OLED_SIZE);
    return false;
}
```

## Keymap Profiles

```bash
# Create from template (omit --template and the CLI will ask interactively,
# showing each template's description and a preview of its Base layer)
corne-cli keymap create my-layout --template qwerty

# List profiles
corne-cli keymap list

# Edit (interactive: keys, macros, combos, OLED, settings)
corne-cli keymap edit my-layout

# Visual preview of a layer
corne-cli keymap preview my-layout

# Generate keymap.c + compile + flash
corne-cli keymap install my-layout
```

### Keys, macros and combos without the interactive editor

Non-interactive commands meant for scripts/AI agents — no prompts, `--json` where
useful, exit code 1 on failure:

```bash
corne-cli keymap set-key my-layout --layer 0 --pos 1 --code KC_SEMICOLON
corne-cli keymap macro add my-layout --id M0 --name email --text "hi@example.com"
corne-cli keymap combo add my-layout --keys KC_J,KC_K --output KC_ESC --name esc
corne-cli keymap show my-layout --json
```

See [AGENTS.md](AGENTS.md) for the full reference, including composed modes
(`keymap compose`, `keymap switch-mode`) and VIA support.

## Flash Firmware

```bash
# keymap install (above) compiles and flashes in one step. To re-flash an
# already-compiled UF2 without recompiling:
corne-cli keymap flash --keyboard crkbd
```

## Device Detection

```bash
# HID bootloaders (DFU/Caterina/HalfKay/...) and any mounted UF2/mass-storage
# bootloader volume (RP2040-style boards)
corne-cli device:info

# Wait for a bootloader to appear
corne-cli device:wait
```

## Templates

```bash
# List available
corne-cli templates:list

# Apply to a new profile
corne-cli templates:apply qwerty
```

## macOS

```bash
corne-cli system:macos-setup --yes
```
