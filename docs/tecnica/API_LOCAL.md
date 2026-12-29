# API local (`corne serve`)

`corne serve` expone las funciones del CLI por HTTP para que una interfaz web ([corne-web](https://github.com/flecherdev/corne-web)) o un script las use. Corre en tu PC, porque es la que tiene el teclado y QMK.

```bash
corne serve                            # API en http://127.0.0.1:4242/api
corne serve --web ../corne-web/dist    # API + interfaz ya compilada, en la misma dirección
corne serve --origin https://mi-web.example   # habilita otra web (repetible)
```

Usa la carpeta `profiles/` del directorio donde lo ejecutás, igual que el resto del CLI.

## Capas

- `src/server/routes.ts`: traduce HTTP a funciones de `src/core`. No decide nada sobre keymaps.
- `src/server/http.ts`: router, JSON y control de acceso, sobre `node:http` (sin framework).
- `src/server/jobs.ts`: compilaciones en segundo plano, de a una.
- `src/server/schema.ts`: valida la forma del JSON antes de `KeymapValidator`, que valida el significado.
- `src/core/keyboard/`: Raw HID y cliente VIA.
- `src/core/firmware/`: genera, compila y copia el firmware. Lo comparten la API y `keymap install`/`flash`.

## Endpoints

| Método y ruta | Qué hace |
|---|---|
| `GET /api/health` | Nombre y versión del CLI |
| `GET /api/keycodes` | Catálogo: `code`, `label`, `category`, `value`, `aliases`, `legacy` |
| `GET /api/layout` | Las 42 posiciones físicas |
| `GET /api/templates` | Templates incluidos |
| `GET /api/profiles` | Perfiles guardados (nombre, descripción, cantidad de capas) |
| `POST /api/profiles` | Crea: `{ name, template }` o `{ name, keymap }`. 409 si ya existe |
| `GET`, `PUT`, `DELETE /api/profiles/:name` | Lee, reemplaza o borra |
| `POST /api/keymap/validate` | `{ valid, errors, warnings }` |
| `POST /api/keymap/source` | `keymap.c`, `rules.mk` y `config.h` que se generarían |
| `POST /api/oled/preview` | Lo que mostraría una pantalla: `{ display, layerNames? }` devuelve `{ width, height, frameDelay, frames }`, con los cuadros en el formato de [OLED_CONFIG.md](../OLED_CONFIG.md) |
| `GET /api/keyboard` | Si hay teclado y si acepta edición en vivo |
| `GET /api/keyboard/layers?profile=` | Capas guardadas en el teclado. `profile` sirve para nombrar sus macros |
| `PUT /api/keyboard/layers` | Escribe las capas de un keymap; devuelve `{ written, unchanged }` |
| `GET /api/firmware` | Si se encontraron `qmk_firmware` y el comando `qmk` |
| `GET /api/firmware/bootloader` | `{ volume }` de la mitad en modo bootloader, o `null` |
| `POST /api/firmware/builds` | `{ profile, converter? }`. Devuelve 202 con el trabajo |
| `GET /api/firmware/builds/:id?from=` | Estado y log desde la línea `from` (usar `nextLine` de la respuesta anterior) |
| `POST /api/firmware/builds/:id/flash` | Copia el UF2 a la mitad que esté en bootloader |

Los errores tienen siempre la forma `{ "error": { "code", "message", "details"? } }`. Un 409 con código del teclado o de QMK (`KEYBOARD_NOT_FOUND`, `VIA_UNAVAILABLE`, `QMK_CLI_NOT_FOUND`...) quiere decir que el pedido está bien pero falta algo del entorno.

## Control de acceso

La API puede flashear firmware, y cualquier web abierta en el navegador puede pegarle a `localhost`. Por eso escucha solo en `127.0.0.1`, exige que `Host` sea local (DNS rebinding), rechaza todo `Origin` que no esté permitido y solo acepta cuerpos `application/json`. No tiene usuarios ni token: otro programa de la misma PC sí puede usarla.

De fábrica acepta `https://flecherdev.github.io` (la corne-web pública) y el servidor de desarrollo de Astro. El origen es el dominio entero: cualquier otra página publicada ahí también entraría.

## Abrirla desde la web (`corne launcher`)

Una página no puede ejecutar programas, así que `corne launcher install` registra el protocolo `corne://` en `HKCU\Software\Classes\corne` (solo Windows, sin permisos de administrador). `--at-login` suma una entrada en `HKCU\...\CurrentVersion\Run`.

Cualquier web puede abrir ese enlace. Por eso el comando registrado es fijo y no recibe nada de la dirección: la carpeta, los orígenes y la ubicación de QMK salen de `~/.corne/launcher.json`, que se escribe al instalarlo. Lo peor que puede hacer una página ajena es abrir el servidor, que igual la rechaza por su origen.

Guarda la ruta de `node.exe` y del CLI: si cambiás de versión de Node con nvm, hay que correr `install` otra vez.

## Edición en vivo (protocolo VIA)

`src/core/keyboard/via.ts` habla el protocolo de `quantum/via.c` por Raw HID (reportes de 32 bytes, usage page `0xFF60`, usage `0x61`).

- Requiere un firmware con `VIA_ENABLE` y protocolo 12 o superior: los anteriores numeran distinto `MO`, `LT`, mod-taps, etc.
- Se escribe solo lo que cambió, y cada tecla se relee para confirmar. El cambio es inmediato y queda en la EEPROM.
- Solo cubre las teclas. Macros, combos, OLED, tiempos y la ñ con AltGr (`spanishAltGr`) se compilan en el firmware y necesitan flashear.
- La detección pregunta primero la cantidad de capas (`0x11`) y no la versión (`0x01`), porque un firmware con live-switch y sin VIA interpreta `0x01` como "saltá a la capa 0".

Los tests simulan el teclado a nivel de `node-hid` (`tests/mocks/via-keyboard.mock.ts`). La ida y vuelta por USB solo se puede verificar con el teclado físico.
