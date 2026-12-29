# Pantallas OLED

El Corne tiene una pantalla de 128 × 32 en cada mitad. Qué muestra cada una se guarda en el perfil y va en el firmware: para ver un cambio hay que reinstalarlo en las dos mitades.

La forma más cómoda de configurarlas es la solapa **Pantallas** de [corne-web](https://github.com/flecherdev/corne-web), que tiene vista previa. También se puede con `corne keymap edit` o a mano en el JSON.

## Estructura

```json
"config": {
  "oledConfig": {
    "enabled": true,
    "leftDisplay": { "type": "keys", "font": "condensed", "size": 32 },
    "rightDisplay": { "type": "layer", "font": "pixel" },
    "timeout": 60,
    "clearKeysAfter": 5
  }
}
```

`leftDisplay` es la mitad conectada por USB; `rightDisplay`, la otra. Con `enabled` en `false` queda lo que trae QMK.

| Clave de `oledConfig` | Qué hace |
|---|---|
| `timeout` | Segundos sin uso hasta apagarlas. 0 es nunca. Por defecto, 60 |
| `clearKeysAfter` | Segundos hasta borrar las teclas mostradas. 0 es nunca, y es lo que pasa por defecto |

## Qué puede mostrar cada pantalla

| `type` | Qué muestra |
|---|---|
| `keys` | La última tecla o atajo (`a`, `Enter`, `Ctrl+C`), en grande. Con `"trail": true`, lo que vas escribiendo |
| `layer` | El nombre de la capa activa |
| `wpm` | Palabras por minuto |
| `image`, `animation` | Imágenes a pantalla completa, en `frames` |
| `custom` | Texto fijo: `"text": ["línea 1", "línea 2"]`. Entran 4 líneas |
| `status` | Capa, velocidad y mayúsculas |
| `keylog` | Capa y última tecla |
| `logo` | El nombre del teclado |
| `none` | Nada |

Las teclas también se ven mientras escribís una contraseña. `clearKeysAfter` limita cuánto quedan.

## Letra y posición

| Clave | Valores |
|---|---|
| `font` | `condensed` (por defecto), `mono` o `pixel` |
| `size` | Alto en píxeles: 8, 16, 24, 32 o 48. Vale para `keys`, `layer`, `wpm` y `custom` |
| `orientation` | `horizontal` (128 × 32, por defecto) o `vertical` (32 × 128) |
| `flip` | `true` la da vuelta |

Un texto que no entra se dibuja más chico, hasta 8 px. En vertical entra una letra de 48 px, pero una palabra larga queda en 8. Las letras incluyen ñ, acentos, ¿, ¡, € y flechas.

## Imágenes y GIF

`frames` es una lista de cuadros en base64, de 512 bytes cada uno: un byte son 8 píxeles verticales, el de arriba en el bit 0, por filas del ancho de la pantalla. Es el formato que usa la pantalla, así que no hay que escribirlo a mano: lo arman corne-web y `corne keymap edit` a partir de un archivo.

- Hasta 120 cuadros por pantalla. `frameDelay` es cuánto dura cada uno, en milisegundos (100 por defecto; menos de 50 no se nota).
- La pantalla no tiene grises: conviene un dibujo con mucho contraste.
- Si cambiás `orientation` a mano, hay que convertir la imagen otra vez.

`corne oled generate` es independiente de los perfiles: convierte un archivo a un `.h` para un `keymap.c` propio.
