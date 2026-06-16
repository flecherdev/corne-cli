# 🗺️ Corne CLI - Roadmap

## ✅ Implemented

### Keymap Management
- Profile system (JSON keymap profiles)
- Keymap generation to QMK C code
- Profile validation with keycode checking
- Template system for common layouts
- **VIA support** with `VIA_INSECURE` (hace key tester funcione)
- **Auto-detección de layout macro** por keyboard name

### QMK Integration
- Automatic QMK environment detection
- Firmware compilation with `qmk compile`
- **RP2040 converter auto-detection** (`promicro_rp2040` preferido, fallback `rp2040_ce`)
- UF2 detection and flashing to bootloader volume

### OLED Display
- Auto-detection of OLED presence (128x32, 128x64)
- Animated GIF → C code conversion with Sharp
- WPM-based animations (idle/typing/fast)
- Layer-specific animations
- Split keyboard independent displays

### CLI Features
- `keymap install`  → generate + compile + flash
- `keymap preview`  → ASCII layout visualization
- `keymap flash`    → copy UF2 to bootloader volume
- `keymap create/list/edit/show/delete` → profile management
- `oled gif`       → animated GIF → QMK C code
- `device:info`    → USB device detection
- `system:macos-setup` → QMK environment setup
- **40 unit tests** (generator, validator, detector, wizard, templates)

---

## 🚧 Current Focus (v0.7 → v1.0)

1. **Testing & Stabilization** — Compilar y flashear en hardware real
2. **VIA integration** — Ya funciona, mejorar robustez
3. **Documentation** — Simplificar docs, mantener solo lo esencial
4. **Dependencies** — Reducir dependencias nativas pesadas

---

## 📅 Planned Features

| Feature | Prio | Status |
|---------|------|--------|
| **OLED code auto-generation** in keymap.c | Alta | 🔲 Pendiente |
| **Keymap diff** (comparar profiles) | Media | 🔲 Pendiente |
| **Flash both halves** automático | Media | 🔲 Pendiente |
| **macOS native support** (brew) | Baja | 🔲 Pendiente |
| **Animation library** compartida | Baja | 🔲 Pendiente |
| **RGB LED control** | Baja | 🔲 Pendiente |

---

*Last Updated: June 16, 2026*
