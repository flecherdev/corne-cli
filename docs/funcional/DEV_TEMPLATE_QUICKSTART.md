# Dev Template: Programación y Prosa Rápida

> Template diseñado para **código** (cualquier editor/IDE) y **texto largo** (Vim, terminal), con home row mods que multiplicador de velocidad

## ¿Qué es el template `dev`?

Una configuración unificada que reemplaza a los viejos `programmer.json` y `developer.json` (que tenían bugs estructurales). Incluye:

- **Home row mods**: A/S/D/F = Gui/Alt/Ctrl/Shift (mantén = mod, toca = letra)
- **Esc dedicado** (no mod-tap) para Vim, en la posición de Caps Lock
- **Símbolos de código** en la capa Nav/Symbols: `{ } [ ] | _ + \`
- **Flechas hjkl-style** (flecha arriba en K, abajo en J, etc.)
- **F-keys para VS Code** (F2 rename, F5 debug, F12 go-to-definition)

## Empezar

### 1. Crear el perfil

```bash
# Pregunta interactivamente (muestra descripción + preview de Base layer)
npx corne-cli keymap create mi-dev --template dev

# O directamente
npx corne-cli keymap create mi-dev --template dev
```

### 2. Ver la forma del teclado

```bash
# Base layer (home row mods en fila 2)
npx corne-cli keymap preview mi-dev

# O cualquier otra capa
npx corne-cli keymap preview mi-dev --layer 1
```

### 3. Compilar y flashear

```bash
# Genera keymap.c + config.h (con tapping term) + compila + flashea
npx corne-cli keymap install mi-dev --rp2040 --via
```

Poné el teclado en bootloader (RPI-RP2 en RP2040) antes de ejecutar esto.

## Capas

### Base (Layer 0)

```
TAB   Q   W   E   R   T          Y   U   I   O   P  BSPC
ESC  Gui Alt Ctl Sft G          H  Sft Ctl Alt Gui  '
Sft   Z   X   C   V   B          N   M   ,   .   /  Sft
           MO1 BSPC SPC    ENT DEL MO2
```

**Home row mods** en la fila media:
- Toca A/S/D/F rápido = letra normal (typing no activa modifiers)
- Mantén A/S/D/F = Gui/Alt/Ctrl/Shift (para Ctrl+C, Alt+Tab, etc.)
- Mismo en el lado derecho (J/K/L/;)

### Nav-Symbols (Layer 1)

```
~  !  @  #  $  %          ^  &  *  (  )  DEL
-- | [ { _ - <    >  [  ]  " }  --
-- ` = + \ -- HOME PGDN PGUP END -- --
```

**Flechas en los dedos "home":**
- Mantén MO1 + H/J/K/L = ← ↓ ↑ → (mismos dedos que Vim)

**Símbolos de código:**
- `{ }` en las posiciones de [ ]
- `| _ +` en la fila media
- Paréntesis y quotes en la fila superior

### Numbers-Function (Layer 2)

```
1  2  3  4  5  6          7  8  9  0  -  =
F1 F2 F3 F4 F5 F6     F7 F8 F9 F10 F11 F12
-- -- -- -- -- --      -- -- -- -- -- --
```

Números en la fila superior, F-keys abajo. Rápido acceso para VS Code shortcuts.

## Home Row Mods: Ajuste

El template viene con `tappingTerm: 170` y `permissiveHold: true` (en `config` de la JSON).
Estos generan un `config.h` real cuando flasheás.

**Si tiene misfires** (Shift se activa al escribir "shift" rápido):
- Bajá a 150-160 (`keymap edit mi-dev` → ajustá `config.tappingTerm`)
- Reflashea: `npx corne-cli keymap install mi-dev --rp2040`

**Si siente lag** (tarda en registrar la letra cuando tapeas):
- Subí a 180-200
- Reflashea

**NO pon mod-tap en Esc** — se quedó como tecla plana a propósito. Vim necesita esa respuesta instantánea.

## Ejemplo: Tu primer combo

Podés agregar combos (dos teclas presionadas juntas = una salida):

```bash
# Combo J+K = Esc (en lugar del Esc que ya existe, pero es un ejemplo)
npx corne-cli keymap combo add mi-dev --keys KC_J,KC_K --output KC_ESC --name esc
```

Luego reflashea. Ver [docs/funcional/EDITOR_KEYMAP.md](EDITOR_KEYMAP.md) para más detalles.

## Tips

1. **Escribe en la Base layer primero** — no toques mod-tap hasta que te sientas cómodo con el layout base.
2. **MO1 (mantén) es tu amigo** — las flechas y símbolos están ahí, no duplicados en otra capa.
3. **F-keys en MO2** — útil pero no critico; si no los usás, MO2 está ahí para expandir a futuro.

## Troubleshooting

**"Las flechas no salen donde las espero"**
- Confirmá que mantenés MO1 (el pulgar izquierdo) y luego tocás H/J/K/L.
- `npx corne-cli keymap preview mi-dev --layer 1` para ver Nav-Symbols.

**"Los home row mods no funcionan"**
- Verificá que el `config.h` generado tenga `#define TAPPING_TERM 170` y `#define PERMISSIVE_HOLD`.
- Está en `<qmk_home>/keyboards/crkbd/keymaps/mi-dev/config.h`.
- Si no está, reportalo — es un bug en la generación.

**"Escribo 'shift' y se activa Shift"**
- Home row mods recién necesitan ajuste. Probá `tappingTerm: 150` (más sensible a "toque").

## Siguiente paso

Ver [docs/funcional/EDITOR_KEYMAP.md](EDITOR_KEYMAP.md) para:
- Editar teclas individuales
- Crear macros (para email, firma, etc.)
- Combos más complejos
- Composición de modos (varios perfiles en un firmware)
