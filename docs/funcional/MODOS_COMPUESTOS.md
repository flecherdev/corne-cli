# Modos compuestos: cambiar de "perfil" sin reflashear

Combina varios templates/perfiles (por ejemplo `fullstack`, `designer`, `pixel-art`) en **un solo firmware**, con una tecla que salta de uno a otro al instante. No hace falta recompilar ni reflashear para cambiar de modo — el firmware ya tiene todos los modos adentro.

## Cómo se usa

```bash
corne keymap compose daily --modes fullstack,designer,pixel-art
```

Acepta tanto perfiles ya creados (`keymap create`) como templates directamente (`templates/*.json`) — prueba primero como perfil, si no existe cae a template. El resultado es un perfil nuevo (`daily`, en el ejemplo) que se instala y flashea exactamente igual que cualquier otro:

```bash
corne keymap install daily --rp2040
```

La salida del comando `compose` te dice en qué capas quedó cada modo y qué tecla se sobreescribió:

```
✓ daily: 3 modos combinados en 13 capas
  1. fullstack (capas 0-3) → hold + 1 para activar
  2. designer (capas 4-7) → hold + 2 para activar
  3. pixel-art (capas 8-11) → hold + 3 para activar
  Selector de modos: capa 12
  ⚠ fullstack (capa 0): posición 41 pasó de "KC_RALT" a activar el selector
  ...
```

## Cómo se cambia de modo desde el teclado

Cada modo pierde **una sola tecla** de su capa Base (por defecto la primera de las posiciones 36, 41 y 35 que no abra una capa en ningún modo) para convertirse en el acceso al selector. Para cambiar de modo:

1. Mantené presionada esa tecla (en la capa Base del modo activo).
2. Tocá el número correspondiente al modo que querés (1, 2, 3...) — el orden es el mismo que pusiste en `--modes`.
3. Soltá. Ya estás en la capa Base de ese modo.

Si el modo tiene el OLED activado, va a mostrar el nombre de la capa como `"<modo>:<capa>"` (por ejemplo `fullstack:Base`), así que también podés confirmar visualmente en qué modo estás.

## Cambiar de modo desde la terminal

`keymap compose` deja el firmware con Raw HID habilitado por defecto, así que además de la tecla física se puede cambiar de modo con un comando:

```bash
corne keymap switch-mode daily pixel-art
```

Acepta el nombre del modo (el mismo que le diste en `--modes`) o directamente un número de capa (`corne keymap switch-mode daily 3`). Requiere:

- El teclado conectado (en uso normal, **no** en modo bootloader).
- El firmware instalado tiene que ser el que generó `keymap compose` con Raw HID habilitado (es el default; si compusiste con `--no-live-switch`, este comando no va a encontrar el dispositivo).

Si no encuentra la interfaz Raw HID del teclado, o el firmware instalado no coincide con el perfil (por ejemplo, si todavía tenés un firmware distinto flasheado), el comando lo dice explícitamente en vez de fallar en silencio — no asume que salió bien.

Para desactivar Raw HID (si no lo necesitás y preferís no compilarlo):

```bash
corne keymap compose daily --modes fullstack,pixel-art --no-live-switch
```

## Elegir otra tecla para el selector

Si la posición elegida es importante en tus modos, se puede usar otra:

```bash
corne keymap compose daily --modes fullstack,pixel-art --key-pos 35
```

Usá `corne keymap preview <modo> --layer 0` antes de componer para ver qué hay en cada posición y elegir una que te moleste menos perder.

## Límites de v1

- Los combos de cada modo se combinan tal cual (matchean por keycode en cualquier capa activa, no por modo) — si dos modos usan una combinación de teclas parecida para cosas distintas, puede haber sorpresas. Para v1 esto no se resuelve automáticamente; revisar `keymap combo list <nombre>` después de componer.
- `switch-mode` solo cambia de capa (mode-switching). Editar una tecla o macro puntual sin reflashear — como el editor web de VIA — no está implementado; eso es un protocolo bastante más grande (VIA "dynamic keymap", con escritura a EEPROM) y queda pendiente para más adelante si hace falta.
