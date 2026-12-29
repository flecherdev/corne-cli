# Arquitectura del pipeline de keymap

Cómo un perfil JSON (`profiles/*.json` / `templates/*.json`) se convierte en `keymap.c` de QMK, y por qué está estructurado así.

## Módulos (`src/core/keymap/`)

- **`manager.ts`** (`ProfileManager`) — lee/escribe perfiles JSON en `profiles/`.
- **`keycodes.ts`** — única tabla de keycodes. De ahí salen la validación (`isValidKeycode`), el C (`toQmkSource`), los valores de 16 bits que usa VIA (`encodeKeycode`/`decodeKeycode`) y el catálogo para interfaces (`KEYCODE_CATALOG`). También traduce nombres que QMK eliminó (`RESET` → `QK_BOOT`, `KC_WH_U` → `MS_WHLU`...).
- **`validator.ts`** (`KeymapValidator`) — valida el `Keymap` antes de generar.
- **`layout.ts`** — única fuente de verdad de la forma física del Corne (3 filas de 6+6 + thumb cluster 3+3, 42 posiciones en el mismo orden que `Layer.keys.flat()`). `renderLayerShape()` es el renderer que usan tanto `keymap preview` como el editor interactivo, para que nunca queden desincronizados. `getFlatKey`/`setFlatKey`/`rowColFromIndex` son la única forma sancionada de leer/escribir una tecla por posición plana (los rows tienen largos distintos: 12/12/12/6).
- **`generator.ts`** (`KeymapGenerator`) — genera el C real.
- **`spanish.ts`** — el C que escribe ñ y acentos con AltGr (`config.spanishAltGr`).
- **`converter.ts`** — orquesta validar → generar → escribir a archivo.

## Macros y combos

`Keymap.macros` / `Keymap.combos` (`src/types/index.ts`) alimentan tres métodos de `KeymapGenerator`:

- `generateMacroEnum()` — un `enum custom_keycodes` con un valor por macro (`SAFE_RANGE`-based).
- `generateProcessRecordUser()` — **una sola** función `process_record_user` que combina el `switch` de macros (`SEND_STRING` o `tap_code16` por cada keycode de la secuencia) con las teclas que muestra el OLED (`corne_record_key`) y la ñ con AltGr. Si se agrega otra feature que necesite ese hook, tiene que sumarse acá, **nunca** crear una segunda definición de la función (no compila en C).
- `generateCombos()` — `enum combos`, un array `PROGMEM` de keycodes por combo, y `key_combos[]` con `COMBO(...)`.

`KeymapGenerator.getRequiredRulesMk(keymap)` devuelve todas las líneas de `rules.mk` (VIA, combos, Raw HID, mouse, WPM) y `getConfigH(keymap)` el `config.h`. `writeKeymapSources()` (`src/core/firmware/builder.ts`) escribe los tres archivos, borra los generados que ya no hacen falta y renombra a `.bak` los que hayas escrito a mano.

## Pantallas OLED

- `oled-screen.ts` traduce cada tipo de pantalla a una lista de líneas (`linesOf`) y las dibuja (`drawScreen`). De ahí sale la vista previa de la API.
- `oled-firmware.ts` escribe el C que dibuja lo mismo en el teclado. **Los dos dibujos tienen que coincidir**: si cambia uno, cambia el otro.
- `oled-fonts.ts` carga las letras de `oled-font-data.ts`, que genera `scripts/build-oled-fonts.mjs`. En el firmware van solo las letras y tamaños en uso.
- Solo la mitad conectada por USB conoce las teclas, la capa y la velocidad. Se las manda a la otra en un mensaje propio (`CORNE_OLED_SYNC`), que QMK limita a 32 bytes.
- El apagado lo maneja este código y no `OLED_TIMEOUT`: QMK reinicia esa cuenta con cada dibujo, y una animación no se apagaría nunca.

## Ñ y acentos con AltGr (`spanish.ts`)

Con la distribución US común, AltGr es un Alt más y no escribe nada en español. La US Internacional sí, pero convierte `'`, `"`, `` ` ``, `~` y `^` en teclas muertas, y eso molesta al programar. Por eso lo resuelve el firmware:

- `process_spanish_altgr()` retiene `KC_RALT` sin mandarlo a la PC. Si se mandara, tocarlo solo abriría el menú de la ventana.
- Con una tecla de la tabla, manda Alt izquierdo + `0` + código Windows-1252 en el teclado numérico. Antes suelta los demás modificadores y después los repone. Si Bloq Num está apagado, lo prende un momento.
- Con cualquier otra tecla, recién ahí manda Alt derecho.
- Mira Shift, Bloq Mayús y Caps Word para elegir la mayúscula, y entiende los mod-tap de la fila central.

Los tests del repo revisan el C generado. El comportamiento se probó compilándolo con el framework de tests de QMK.

## Keycodes con modificador: `LCTL(KC_X)`, `LSFT(LCTL(KC_X))`

QMK soporta atajos tipo `LCTL(KC_S)` (Ctrl+S) directamente como C válido, y anidarlos para combos de dos modificadores: `LSFT(LCTL(KC_Z))` (Ctrl+Shift+Z).

**Bug que existía y se corrigió**: `normalizeKeycode()` no reconocía esta sintaxis, y como no coincidía con ninguna rama, caía silenciosamente en `return 'KC_NO'` — es decir, cualquier tecla con `LCTL(...)` en el JSON se convertía en una tecla sin función en el firmware compilado, sin ningún error visible (el validador solo tiraba un *warning* de "keycode desconocido", no bloqueaba). Afectaba a varios templates que ya usaban ese patrón (`audio`, `writer`, el `designer` viejo).

Pasó lo mismo con `MO(n)` de capas mayores a 5 y con los mod-tap: el validador y el generador tenían cada uno su tabla, y cuando divergían la tecla quedaba muerta sin aviso. Por eso ahora las dos cosas salen de `keycodes.ts`, y `writeKeymapSources()` se niega a generar firmware si queda algún keycode sin traducción (`findUntranslatableKeycodes()`).

## Composer de modos (`composer.ts`)

`composeKeymaps(name, sources, options)` (`src/core/keymap/composer.ts`) junta varios `Keymap` ("modos") en uno solo, para tener varios roles (programador, diseñador, pixel art...) en **un firmware** con cambio instantáneo desde el teclado en vez de un perfil por rol que hay que reflashear. Devuelve un `Keymap` normal — no se inventó un tipo nuevo — así que el resto del pipeline (`KeymapValidator`, `KeymapGenerator`, `installKeymapCommand`, `keymap preview`/`edit`) lo trata como cualquier otro perfil, sin cambios.

Lo que hace, en orden:

1. Por cada modo, calcula `offset` = cantidad de capas ya acumuladas por los modos anteriores.
2. Prefija los `macros` del modo (`id` → `${LABEL}_${id}`) para evitar colisiones entre modos, y guarda el mapeo viejo→nuevo id.
3. Copia las capas del modo, reescribiendo cada keycode con `remapKeycode()`:
   - `MO|TT|TG|TO|OSL(n)` → `n + offset`
   - `LT(n, KC_X)` → `n + offset`
   - `MACRO(id)` → `MACRO(<id prefijado>)`
   - cualquier otro código, sin tocar
   - el nombre de cada capa resultante es `"<label>:<nombre original>"` — es lo que se ve en el OLED (que ya lee `layer.name`), da indicador de modo actual sin tocar el generador de OLED.
4. Los `combos` se concatenan tal cual — matchean por keycode en cualquier capa activa, no por capa/modo, así que no necesitan remapeo (pero tampoco hay aislamiento entre modos; ver limitación en la doc funcional).
5. Agrega una **capa selectora** al final: fila 0 tiene un `TO(modeStart)` por modo (en el orden de `sources`), el resto `KC_TRNS`.
6. En la **primera capa de cada modo** (su Base) sobreescribe `selectorKeyPos` (default `36`, ver `rowColFromIndex(36)` en `layout.ts`) con `MO(<capa selectora>)` — es la única tecla que el compose pisa, y se reporta por consola (`overwrittenKeys` en el resultado) qué tenía antes.

`src/commands/keymap.ts` expone esto como `corne keymap compose <name> --modes a,b,c`. `resolveModeSource()` busca primero un perfil con ese nombre (`ProfileManager`) y si no existe cae a `templates/<name>.json`, así se puede componer directo desde templates sin el paso intermedio de `keymap create`.

Por defecto, `composeKeymaps()` también deja el `Keymap` resultante con `config.liveSwitch = { enabled: true }` y `config.composedModes = [{ label, layer }, ...]` — es lo que usa la feature de live-switch (siguiente sección) para saber qué capa activar por nombre, y para decidir si el generador emite el handler de Raw HID.

## Live-switch: cambiar de modo desde la terminal (Raw HID)

`corne keymap switch-mode <name> <modo>` (`src/core/keymap/livesync.ts`) le manda al teclado **ya conectado** (no en bootloader) un comando por Raw HID para saltar de capa, sin reflashear. Dos mitades:

**Firmware** (`KeymapGenerator.generateRawHid()`, gateado por `keymap.config?.liveSwitch?.enabled`, que `getRequiredRulesMk()` traduce en `RAW_ENABLE = yes`):

```c
#ifdef RAW_ENABLE
#include "raw_hid.h"

void raw_hid_receive(uint8_t *data, uint8_t length) {
    if (data[0] == 0x01) {
        layer_move(data[1]);
    }
    uint8_t response[32] = {0};
    response[0] = data[0];
    response[1] = data[1];
    raw_hid_send(response, length);
}
#endif
```

Con VIA activado cambia: VIA ya define `raw_hid_receive()` y usa `0x01` para su versión, así que el generador emite `via_command_kb()` y escucha en `0xC0`. `switchLayer()` prueba `0x01` y, si contesta VIA, repite con `0xC0`.

Protocolo de un byte: `data[0] == 0x01` es el único comando (`CMD_SWITCH_LAYER`), `data[1]` es la capa destino. El handler siempre responde (eco del comando + capa) para que el CLI confirme que se aplicó.

**CLI** (`livesync.ts`, sobre el canal de `src/core/keyboard/rawhid.ts`):
- `findRawHidDevice()` recorre `node-hid`'s `devices()` filtrando por `usagePage === 0xFF60 && usage === 0x61` (el usage page/id por defecto de Raw HID en QMK) **y** `isCorneKeyboard(vendorId, productId)` (reusa `src/core/bootloader/constants.ts`, para no hablarle por error a otro teclado QMK con Raw HID conectado al mismo tiempo). Un mismo teclado físico expone varias interfaces HID (la de teclado normal + esta), por eso hace falta filtrar por usage page, no alcanza con el VID/PID.
- `switchLayer()` abre el device y escribe `[0x00, 0x01, <capa>, 0, ...]` — 33 bytes: el primer byte es el Report Id (`0x00`, este dispositivo no usa reports numerados — ver el README de `node-hid`, sección `device.write()`), los otros 32 son el payload (`RAW_EPSIZE`). Después hace `readTimeout()` esperando el eco. La respuesta puede venir con o sin ese byte de Report Id de vuelta según plataforma/driver, así que se acepta tanto 32 como 33 bytes de largo antes de comparar.

**Esto no se puede validar de punta a punta sin hardware real** (necesita el Corne físico, ya flasheado con un firmware compuesto, conectado). Lo que sí está cubierto con tests (`tests/unit/keymap/livesync.test.ts`, mockeando `node-hid` igual que `tests/unit/bootloader/detector.test.ts`) es que el framing del buffer es correcto y que el parseo de la respuesta maneja éxito/timeout/error/ack-inesperado. Si `switch-mode` dice que no encuentra la interfaz Raw HID pero el teclado está conectado, lo primero a revisar es que el `rules.mk` que efectivamente se compiló tenga `RAW_ENABLE = yes` (`getRequiredRulesMk()` lo agrega solo si `liveSwitch.enabled`, y `keymap compose` lo deja así por default salvo `--no-live-switch`). `device:info` (`src/commands/device.ts`) hoy no imprime `usagePage`/`usage` por interfaz — si hace falta debuggear a ese nivel, es un buen próximo agregado ahí.

## Posición física ↔ índice plano

`Layer.keys` es un array de 4 filas con largos desiguales: `[12, 12, 12, 6]` (las primeras 3 filas son 6 izquierda + 6 derecha, la última son los 3+3 del thumb cluster). El índice plano 0-41 (el que usa `set-key --pos`, `keymap preview`, y el editor) es simplemente `Layer.keys.flat()[index]`, pero escribir ahí requiere saber a qué `[fila][columna]` corresponde — eso es lo que hace `rowColFromIndex()` en `layout.ts`. No indexar `layer.keys` a mano en código nuevo; usar `getFlatKey`/`setFlatKey`.

## Ver también

- [`../funcional/EDITOR_KEYMAP.md`](../funcional/EDITOR_KEYMAP.md) — uso desde la terminal.
- [`../funcional/MODOS_COMPUESTOS.md`](../funcional/MODOS_COMPUESTOS.md) — uso de `keymap compose` desde la terminal.
- [`../../CLAUDE.md`](../../CLAUDE.md) / [`../../AGENTS.md`](../../AGENTS.md) — guía para agentes de IA trabajando en este repo.
