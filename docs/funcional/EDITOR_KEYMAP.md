# Editor de keymap: teclas, macros y combos

Cómo ver la forma real del teclado y cambiar teclas, crear macros y combos — desde la terminal de forma interactiva, o con comandos puntuales pensados para scripts/agentes de IA.

## Ver la forma del teclado

```bash
corne keymap preview <nombre> --layer 0
```

Muestra las 3 filas del Corne (6+6, con el split real) más el thumb cluster, y al lado de cada tecla su **posición** (0-41) — ese número es el que se usa en `set-key` y en el editor interactivo.

## Editor interactivo

```bash
corne keymap edit <nombre>
```

El menú tiene, además de OLED/descripción/ajustes:

- **Keys** — elegís una capa, ves su forma real, elegís una posición (0-41) y el nuevo keycode.
- **Macros** — listar/agregar/borrar macros (texto que se tipea con `SEND_STRING`, o una secuencia de teclas). Al agregar una, ofrece asignarla a una tecla en el momento.
- **Combos** — listar/agregar/borrar combos (2+ teclas presionadas juntas → un keycode). Al agregar uno podés referenciar las teclas por posición (los números que se ven en la forma del teclado) o escribiendo el keycode directamente.

## Comandos directos (para scripts o para que un agente de IA los use)

Sin prompts, con código de salida ≠0 si algo falla:

```bash
# Cambiar una tecla
corne keymap set-key <nombre> --layer 0 --pos 1 --code KC_SEMICOLON

# Macros
corne keymap macro add <nombre> --id M0 --name email --text "hola@ejemplo.com"
corne keymap macro add <nombre> --id M1 --name hola --tap "KC_H KC_I"
corne keymap macro list <nombre> [--json]
corne keymap macro remove <nombre> M0

# Combos
corne keymap combo add <nombre> --keys KC_J,KC_K --output KC_ESC --name esc
corne keymap combo list <nombre> [--json]
corne keymap combo remove <nombre> 0

# Leer el keymap completo como JSON (para que un agente vea el estado exacto)
corne keymap show <nombre> --json
```

Para asignar una macro a una tecla, se referencia como `MACRO(<id>)`:

```bash
corne keymap set-key <nombre> --layer 0 --pos 5 --code "MACRO(M0)"
```

## Atajos con modificadores (Ctrl+algo, Ctrl+Shift+algo)

Los templates orientados a apps (diseño, pixel art, full-stack) usan la sintaxis nativa de QMK para atajos con modificador:

```
LCTL(KC_S)              # Ctrl+S
LSFT(LCTL(KC_Z))        # Ctrl+Shift+Z (un nivel de anidado, dos modificadores)
```

Se puede usar en cualquier `--code` o directamente en el JSON del perfil.

## Templates disponibles

| Template | Pensado para |
|---|---|
| `qwerty` | QWERTY completo, capas de números/símbolos y navegación |
| `colemak` | Colemak con capas LOWER/RAISE/ADJUST |
| `minimal` | Punto de partida de una sola capa |
| `programmer` / `developer` | Símbolos de código, F-keys, navegación de IDE |
| `fullstack` | VS Code (paleta, multi-cursor, panel de git), devtools del navegador, y **macros de git** (`git status`, `git add -A`, `git commit -m "`, etc.) |
| `designer` | Photoshop/Illustrator: selección de herramientas (V/M/L/W/C/B/E/G/T/P/Z), transformar, capas |
| `pixel-art` | Aseprite: herramientas de dibujo, animación (frames, onion skin), flip |
| `gamer` | WASD, cambio rápido de perfil |
| `audio` / `office` / `student` | Ver `templates/*.json` |

Ver [AGENTS.md](../../AGENTS.md) para el detalle de comandos de instalación/flasheo y troubleshooting de hardware.
