# Guía para crear layouts custom para Corne CLI

## Estructura básica de un layout

```json
{
  "name": "mi-layout",
  "description": "Descripción de mi layout",
  "author": "Tu nombre",
  "keyboard": {
    "name": "Corne",
    "keys": 42,
    "layout": "split_3x6_3"
  },
  "layers": [
    {
      "name": "Base",
      "keys": [
        ["fila1_izq..."], ["fila1_der..."],
        ["fila2_izq..."], ["fila2_der..."],
        ["fila3_izq..."], ["fila3_der..."],
        ["thumbs"]
      ]
    }
  ],
  "config": {
    "layoutMacro": "LAYOUT_split_3x6_3",
    "tappingTerm": 200,
    "permissiveHold": true
  }
}
```

## Estructura de teclas (42 teclas)

### Distribución de teclas por fila:

- **Fila 1**: 12 teclas (6 izq + 6 der)
- **Fila 2**: 12 teclas (6 izq + 6 der)
- **Fila 3**: 12 teclas (6 izq + 6 der)
- **Thumbs**: 6 teclas (3 izq + 3 der)

### Distribución correcta (izq → der):

```
Izquierda:        Derecha:
F1: 1,2,3,4,5,6   F1: 7,8,9,0,BSPC (en row 1, los primeros 6 son izq, últimos 6 son der)
F2: Q,W,E,R,T     F2: Y,U,I,O,P
F3: A,S,D,F,G     F3: H,J,K,L,;,'
F4: Z,X,C,V,B     F4: N,M,,,.,/
Th: LGui,MO(1),Spc Th: Ent,MO(2),RAlt
```

## Capas disponibles

### Capa 0 - Base (siempre activa)
### Capa 1 - activada con MO(1)
### Capa 2 - activada con MO(2)
### Capa 3 - activada con MO(3)
### etc.

## Modificadores comunes

| Código | Descripción |
|--------|--------------|
| `MO(n)` | Momentary Layer - activa capa n mientras se sostiene |
| `TG(n)` | Toggle Layer - alterna capa n |
| `TO(n)` | Turn Off - cambia a capa n y apaga las demás |
| `TT(n)` | Layer Tap -toggle o tap |
| `LT(n, kc)` | Layer Tap - activa capa n si se sostiene, envía kc si se toca |

## Modificadores de teclado

| Código | Tecla |
|--------|-------|
| `KC_LCTL` | Left Control |
| `KC_LSFT` | Left Shift |
| `KC_LALT` | Left Alt |
| `KC_LGUI` | Left GUI (Win/Command) |
| `KC_RCTL` | Right Control |
| `KC_RSFT` | Right Shift |
| `KC_RALT` | Right Alt |
| `KC_RGUI` | Right GUI |

## Números y símbolos

| Código | Tecla |
|--------|-------|
| `KC_1` - `KC_0` | Números 1-0 |
| `KC_EXLM` | ! |
| `KC_AT` | @ |
| `KC_HASH` | # |
| `KC_DLR` | $ |
| `KC_PERC` | % |
| `KC_CIRC` | ^ |
| `KC_AMPR` | & |
| `KC_ASTR` | * |
| `KC_LPRN` | ( |
| `KC_RPRN` | ) |
| `KC_MINS` | - |
| `KC_EQL` | = |
| `KC_GRV` | ` |
| `KC_TILD` | ~ |
| `KC_LBRC` | [ |
| `KC_RBRC` | ] |
| `KC_BSLS` | \ |
| `KC_SCLN` | ; |
| `KC_QUOT` | ' |
| `KC_COMM` | , |
| `KC_DOT` | . |
| `KC_SLSH` | / |

## Teclas especiales

| Código | Descripción |
|--------|--------------|
| `KC_TRNS` | Transparente (pasa la tecla de la capa anterior) |
| `KC_NO` | Sin función |
| `KC_ESC` | Escape |
| `KC_TAB` | Tab |
| `KC_ENT` | Enter |
| `KC_BSPC` | Backspace |
| `KC_DEL` | Delete |
| `KC_SPC` | Space |

## Teclas de navegación

| Código | Tecla |
|--------|-------|
| `KC_UP` | Flecha arriba |
| `KC_DOWN` | Flecha abajo |
| `KC_LEFT` | Flecha izquierda |
| `KC_RIGHT` | Flecha derecha |
| `KC_HOME` | Home |
| `KC_END` | End |
| `KC_PGUP` | Page Up |
| `KC_PGDN` | Page Down |

## Teclas de función

| Código | Tecla |
|--------|-------|
| `KC_F1` - `KC_F12` | F1-F12 |

## Ejemplo completo

```json
{
  "name": "mi-custom-layout",
  "description": "Mi layout personalizado",
  "keyboard": {
    "name": "Corne",
    "keys": 42,
    "layout": "split_3x6_3"
  },
  "layers": [
    {
      "name": "Base",
      "keys": [
        ["KC_TAB", "KC_Q", "KC_W", "KC_E", "KC_R", "KC_T", "KC_Y", "KC_U", "KC_I", "KC_O", "KC_P", "KC_BSPC"],
        ["KC_LCTL", "KC_A", "KC_S", "KC_D", "KC_F", "KC_G", "KC_H", "KC_J", "KC_K", "KC_L", "KC_SCLN", "KC_QUOT"],
        ["KC_LSFT", "KC_Z", "KC_X", "KC_C", "KC_V", "KC_B", "KC_N", "KC_M", "KC_COMM", "KC_DOT", "KC_SLSH", "KC_ESC"],
        ["KC_LGUI", "MO(1)", "KC_SPC", "KC_ENT", "MO(2)", "KC_RALT"]
      ]
    }
  ],
  "config": {
    "layoutMacro": "LAYOUT_split_3x6_3",
    "tappingTerm": 200
  }
}
```

## Instalación y compilación

```bash
# Instalar el layout
node dist/cli.js keymap install mi-custom-layout --no-flash

# Compilar
qmk compile -kb crkbd -km mi-custom-layout -e CONVERT_TO=promicro_rp2040

# Flash (poner en modo bootloader primero)
cp qmk_firmware/crkbd_rev1_mi-custom-layout_promicro_rp2040.uf2 /Volumes/RPI-RP2/
```