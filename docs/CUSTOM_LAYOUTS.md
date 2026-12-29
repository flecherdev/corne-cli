# Formato de un perfil

Un perfil es un JSON en `profiles/`. Lo normal es crearlo desde un [template](funcional/TEMPLATES.md) y editarlo con `corne-cli keymap edit`, `set-key` o [corne-web](https://github.com/flecherdev/corne-web). Esto sirve para escribirlo a mano o entenderlo.

```json
{
  "name": "mi-layout",
  "description": "Para qué es",
  "layers": [
    {
      "name": "Base",
      "keys": [
        ["KC_TAB", "KC_Q", "KC_W", "KC_E", "KC_R", "KC_T", "KC_Y", "KC_U", "KC_I", "KC_O", "KC_P", "KC_BSPC"],
        ["KC_ESC", "KC_A", "KC_S", "KC_D", "KC_F", "KC_G", "KC_H", "KC_J", "KC_K", "KC_L", "KC_SCLN", "KC_QUOT"],
        ["KC_LSFT", "KC_Z", "KC_X", "KC_C", "KC_V", "KC_B", "KC_N", "KC_M", "KC_COMM", "KC_DOT", "KC_SLSH", "KC_RSFT"],
        ["KC_LCTL", "KC_LGUI", "KC_SPC", "KC_ENT", "KC_LALT", "KC_RALT"]
      ]
    }
  ],
  "config": { "spanishAltGr": true, "via": { "enabled": true } }
}
```

## Teclas

Cada capa tiene 42 teclas en 4 filas: tres de 12 (6 de la mitad izquierda y 6 de la derecha) y una de 6 con los pulgares. La posición que piden `set-key --pos` y los combos es el número de orden, de 0 a 41:

```
 0  1  2  3  4  5     6  7  8  9 10 11
12 13 14 15 16 17    18 19 20 21 22 23
24 25 26 27 28 29    30 31 32 33 34 35
         36 37 38    39 40 41
```

La primera capa está siempre activa. Las demás se numeran desde 1 y se abren con una tecla.

| Código | Qué hace |
|---|---|
| `KC_A`, `KC_1`, `KC_ENT`... | Una tecla. Los nombres son los de [QMK](https://docs.qmk.fm/keycodes) |
| `KC_EXLM`, `KC_LCBR`, `KC_PIPE`... | Un signo que normalmente pide Shift |
| `KC_TRNS` | Deja pasar la tecla de la capa de abajo |
| `KC_NO` | No hace nada |
| `MO(n)` | Abre la capa n mientras la mantenés |
| `TG(n)` | Prende o apaga la capa n |
| `TO(n)` | Pasa a la capa n y apaga las otras |
| `OSL(n)` | Usa la capa n solo para la próxima tecla |
| `TT(n)` | Mantenida abre la capa n; con varios toques la deja prendida |
| `LT(n, KC_X)` | Tocada escribe X, mantenida abre la capa n |
| `LCTL(KC_C)`, `LSFT(LCTL(KC_Z))` | Un atajo. También `LALT`, `LGUI` y los de la derecha |
| `LCTL_T(KC_A)` | Tocada escribe A, mantenida es Ctrl. Ver [HOME_ROW_MODS.md](tecnica/HOME_ROW_MODS.md) |
| `MACRO(id)` | Ejecuta un macro del perfil |
| `CW_TOGG` | Caps Word: escribe una palabra en mayúsculas |
| `QK_BOOT` | Pone la mitad en modo bootloader |

La lista completa está en `src/core/keymap/keycodes.ts` o en `GET /api/keycodes`.

## Macros y combos

```json
"macros": [
  { "id": "MAIL", "name": "Mail", "type": "text", "text": "hola@example.com" },
  { "id": "DUP", "name": "Duplicar línea", "type": "tap-sequence", "sequence": ["KC_HOME", "LSFT(KC_END)", "LCTL(KC_C)"] }
],
"combos": [{ "name": "esc", "keys": ["KC_J", "KC_K"], "output": "KC_ESC", "term": 40 }]
```

El texto de un macro no puede tener ñ ni acentos.

## `config`

| Clave | Qué hace |
|---|---|
| `spanishAltGr` | AltGr escribe ñ y acentos en Windows con teclado en inglés. Ver [TEMPLATES.md](funcional/TEMPLATES.md#ñ-y-acentos) |
| `via.enabled` | Incluye VIA, para cambiar teclas sin reinstalar el firmware |
| `tappingTerm` | Milisegundos para que una tecla cuente como mantenida |
| `permissiveHold` | La cuenta antes si tocás otra tecla mientras tanto |
| `chordalHold` | Solo cuenta como mantenida con una tecla de la otra mano |
| `flowTapTerm` | Milisegundos desde la tecla anterior en los que siempre cuenta como toque |
| `oledConfig` | Qué muestran las pantallas. Ver [OLED_CONFIG.md](OLED_CONFIG.md) |
| `layoutMacro` | Solo para otros teclados. En el Corne sale solo |

Todo lo de `config`, los macros y los combos van en el firmware: cambiarlos pide instalarlo de nuevo.

## Instalarlo

```bash
corne-cli keymap install mi-layout --rp2040 --via
```

El paso a paso está en [PRIMEROS_PASOS.md](funcional/PRIMEROS_PASOS.md).
