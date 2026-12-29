# Home Row Mods: Referencia Técnica

> Mod-tap (`LGUI_T(KC_A)`, etc.) — tap → letra, hold → modificador. Implementación en corne-cli y QMK.

## Qué es mod-tap

Una keycode de QMK que hace dos cosas según el tiempo que la mantengas:
- **Toque corto** (< tappingTerm ms): registra la letra normal
- **Mantén largo** (≥ tappingTerm ms): actúa como el modificador

Ejemplo: `LGUI_T(KC_A)` = tap A, hold = Gui (Cmd en Mac, Win en Windows)

**Ventaja real**: no necesitás levantar las manos del home row para Ctrl+C, Cmd+V, etc.

**Desventaja**: hay un delay microscopico (el tappingTerm) entre presionar y que registre la letra. Mala idea para Esc en Vim (lo dejaremos sin mod-tap).

## QMK: `TAPPING_TERM` y `PERMISSIVE_HOLD`

### `TAPPING_TERM` (ms, default 200)

Umbral: si soltás dentro de este tiempo, es un toque. Si pasás, es un hold.

```c
#define TAPPING_TERM 200   // default es cauteloso (200ms), demasiado largo para rolls
#define TAPPING_TERM 170   // más rápido, mejor para typing normal
#define TAPPING_TERM 150   // muy agresivo, fácil misfire en "shift" vs Shift
```

**Elegir**:
- 150-160: si tipeás muy rápido (rollover rápido, "shift" no debería activar Shift)
- 170-180: punto dulce para la mayoría
- 200+: si prefers que sea "más seguro", menos misfires pero más lag

### `PERMISSIVE_HOLD` (boolean, default off)

**Comportamiento estándar** (sin PERMISSIVE_HOLD):
1. Presioná A
2. Presioná B mientras A está presionado
3. Soltá A
→ si A fue < tappingTerm: "A B", si fue ≥ tappingTerm: "Gui B" (Gui+B combo)

Esto es **confuso** porque el roll rápido (A B casi simultáneamente) es difícil de predecir.

**Con `PERMISSIVE_HOLD`**:
- Si apretás **y soltás** otra tecla mientras A sigue apretada, A cuenta como modificador al instante, sin esperar el tapping term.
- Si soltás A antes que la otra tecla (un roll), A sigue siendo letra.

```c
#define PERMISSIVE_HOLD
```

### `CHORDAL_HOLD` y `FLOW_TAP_TERM`

`PERMISSIVE_HOLD` solo no alcanza cuando escribís rápido. Estos dos evitan casi todas las activaciones por error:

- **`CHORDAL_HOLD`**: antes del tapping term, un mod-tap solo cuenta como modificador si la otra tecla está en la **otra mano**. Para Ctrl+C con la mano izquierda usá el Ctrl de la derecha, o mantené más que el tapping term.
- **`FLOW_TAP_TERM`**: si la tecla llega a menos de esos milisegundos de la anterior, siempre es letra. QMK recomienda empezar en 150.

```c
#define CHORDAL_HOLD
#define FLOW_TAP_TERM 150
```

## En corne-cli

Cuando llamas `keymap install`:

1. **`config.tappingTerm`** en la profile JSON (si existe) se escribe a `config.h`:
   ```c
   #define TAPPING_TERM 170
   ```

2. **`config.permissiveHold`** en la profile JSON (si es true) se escribe a `config.h`:
   ```c
   #define PERMISSIVE_HOLD
   ```

3. **`config.chordalHold`** y **`config.flowTapTerm`** escriben `CHORDAL_HOLD` y `FLOW_TAP_TERM`.

4. **El bug que fijamos**: antes, KeymapGenerator silenciosamente convertía `LGUI_T(KC_A)` en `KC_NO` (dead key) al generar `keymap.c`. Ahora pasa a través.

## El template `dev`

```json
{
  "config": {
    "tappingTerm": 200,
    "permissiveHold": true,
    "chordalHold": true,
    "flowTapTerm": 150
  }
}
```

- Home row mods en A/S/D/F (izq) y J/K/L/; (der) = `LGUI_T(KC_A)` etc.
- Esc **no** es mod-tap (quedó como `KC_ESC` plano) — Vim lo necesita rápido.

## Ajuste: La iteración

**Inicio**: 200 ms + PERMISSIVE_HOLD + CHORDAL_HOLD + FLOW_TAP_TERM 150.

### Síntoma 1: "Shift se activa al escribir 'shift'"

```
shift → Sh | ft (si fuiste rápido)
       Shi | ft (si Sft(F) se activó)
```

**Causa**: el teclado decidió "mantener" demasiado pronto.

**Fix**:
- Confirmá `chordalHold: true` y `flowTapTerm: 150`
- Si sigue pasando, subí `flowTapTerm` a 175 o `tappingTerm` a 220

**Para testear**: `echo "shift shift shift"` rápido; debería salir "shift" tres veces, no "Shift Shift Shift".

### Síntoma 2: "Tipeo 'a' y tarda un poco"

```
a → [espera a que sueltes la tecla] → a registra
```

**Causa**: TAPPING_TERM muy alto, el teclado espera a saber si es un hold.

**Fix**: 
- Bajá a 150-160 (si no tenés misfires con esto)
- O aceptalo — 170ms es rápido para humanos, lento para computers.

### Síntoma 3: "Funciones como Ctrl+C no funcionan"

**Causa**: PERMISSIVE_HOLD desactivado, o Sft(F) se resolvió como toque cuando quisiste un hold.

**Fix**:
- Confirmá `permissiveHold: true`
- Con `chordalHold`, usá el modificador de la mano contraria a la tecla
- Probá bajar TAPPING_TERM a 180 (menos espera para que cuente como hold)

## Teclas a NO usar con mod-tap

- **Esc**: Vim lo necesita instantáneo. Poné una tecla plana. (Ya lo hace `dev`.)
- **Backspace/Delete**: el delay a veces come caracteres.
- **Space/Enter**: pueden causar lágrimas si está mal ajustado.

En `dev`, solo A/S/D/F/J/K/L/; usan mod-tap. Las demás son teclas planas.

## Referencia: Mod-tap codes en QMK

Sintaxis: `LMOD_T(key)` = tap `key`, hold `LMOD` modifier

```
LCTL_T(KC_A)   → tap A, hold Ctrl izquierdo
LSFT_T(KC_S)   → tap S, hold Shift izquierdo
LALT_T(KC_D)   → tap D, hold Alt izquierdo
LGUI_T(KC_F)   → tap F, hold Gui izquierdo (Cmd/Win)

RCTL_T(KC_J)   → tap J, hold Ctrl derecho
RSFT_T(KC_K)   → tap K, hold Shift derecho
RALT_T(KC_L)   → tap L, hold Alt derecho
RGUI_T(KC_SCLN) → tap ;, hold Gui derecho
```

También existe `MT(MOD, key)` más explícito:
```
MT(MOD_LCTL, KC_A)   // equivalent a LCTL_T(KC_A)
```

## Debugging en QMK

Si querés ver la decisión que tomó QMK (toque vs hold), podés activar logs en `rules.mk`:
```makefile
CONSOLE_ENABLE = yes
```

Luego, en tu editor de serial (minicom, Arduino IDE, etc.), verás mensajes como:
```
Tapping key LCTL_T(KC_A) is pressed
Deciding as: HOLD
```

Pero en la mayoría de casos, el ajuste de TAPPING_TERM + PERMISSIVE_HOLD es suficiente sin debugging.

## Troubleshooting avanzado

**"MO(1) + A tipa 'A' en lugar de Gui"**
- MO(1) es una capa temporal, no un modificador. Los home row mods funcionan en cualquier capa.
- Verificá que A en la Base layer sea `LGUI_T(KC_A)`.
- Revisá el generated `keymap.c`: debería tener `LGUI_T(KC_A)` en la posición correcta.

**"Cambié TAPPING_TERM en la profile JSON pero no hace efecto"**
- Reflashea: `npx corne-cli keymap install <name> --rp2040 --no-flash`
- Verificá que `config.h` tenga la nueva línea.
- Si no, puede ser un bug — reportalo.

**"Quiero home row mods en otra capa"**
- Editá la profile JSON a mano o usa `npx corne-cli keymap set-key <name> --layer 0 --pos 10 --code "LGUI_T(KC_A)"` para cada una.
- O empezá con `dev` y editá desde ahí.

## Lectura adicional

- [QMK Mod-Tap docs](https://docs.qmk.fm/#/feature_advanced_keycodes?id=mod-tap)
- [Preconditions for successful mod-tap](https://preconditions.github.io/) (excelente artículo sobre home row mods en general)
