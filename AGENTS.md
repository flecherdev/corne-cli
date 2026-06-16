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
│   └── macos.ts     # macOS QMK setup
├── core/
│   ├── bootloader/  # HID detection, flashing logic
│   └── keymap/      # Generator, Manager, Validator, Converter
└── types/           # TypeScript interfaces
tests/
└── unit/            # 38 tests (generator, validator, etc.)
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

## Common Errors

1. **TypeScript strict**: Uses `strict: true` in tsconfig.json
2. **ESLint**: ~19 errors remain (mostly in tests). Prefer `unknown` over `any`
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