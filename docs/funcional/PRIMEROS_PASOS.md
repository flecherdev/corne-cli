# Primeros pasos

De cero a tener el Corne configurado.

## 1. Instalar

```bash
npm install -g corne-cli
corne --version
```

`corne` y `corne-cli` son el mismo comando. Para compilar firmware hace falta además [QMK](https://docs.qmk.fm/newbs_getting_started) con `qmk setup` ya corrido. En Windows eso es **QMK MSYS**, y los comandos que compilan se corren desde su terminal.

## 2. Elegir una carpeta para los perfiles

Los perfiles se guardan en `profiles/`, **dentro de la carpeta donde corrés el comando**. Si un día no aparecen, seguramente abriste la terminal en otro lado. `corne serve` muestra al arrancar qué carpeta está usando.

```bash
mkdir mi-corne && cd mi-corne
```

## 3. Configurar

### Con la web

```bash
corne serve
```

Con eso abierto, entrá a **https://flecherdev.github.io/corne-web/**. La página es pública, pero le habla solo al corne-cli de tu PC. Si el navegador pide permiso para acceder a la red local o a aplicaciones de este dispositivo, aceptalo. Usá Chrome o Edge: Safari suele bloquear esa conexión.

**En Windows, para no abrir la terminal cada vez**, corré esto una sola vez desde la carpeta de tus perfiles:

```bash
corne launcher install              # la web lo abre con el botón «Abrir corne-cli»
corne launcher install --at-login   # además arranca solo con Windows, minimizado
```

Hacelo desde la terminal de QMK MSYS si también querés compilar firmware desde la web. `corne launcher remove` lo deshace.

La web también funciona sin internet, con una copia propia (`corne serve --web corne-web/dist`), o publicada en otra máquina de tu red. En ese caso hay que permitir su dirección:

```bash
corne serve --origin http://192.168.1.10:8092
corne launcher install --origin http://192.168.1.10:8092
```

### Con la terminal

```bash
corne keymap create mi-teclado                 # muestra los templates y te deja elegir
corne keymap preview mi-teclado --layer 1
corne keymap edit mi-teclado
```

Qué trae cada template está en [TEMPLATES.md](TEMPLATES.md), y las opciones del editor en [EDITOR_KEYMAP.md](EDITOR_KEYMAP.md).

## 4. Instalar el firmware

```bash
corne keymap install mi-teclado --rp2040 --via
```

También se puede desde la solapa Firmware de la web. Las dos mitades llevan el mismo firmware, de a una:

1. Desconectá el cable que une las mitades.
2. Enchufá una por USB y tocá dos veces RESET, o enchufala con BOOT apretado. Aparece un disco `RPI-RP2`.
3. Copiá el firmware. La mitad se reinicia sola.
4. Repetí con la otra. `corne keymap flash` copia el último que compilaste.

Con `--via`, después podés cambiar teclas desde la web sin repetir esto.

| Qué cambiaste | Alcanza con «Aplicar al teclado» |
|---|---|
| Teclas y capas, hasta las que admite el firmware (4 si no pediste más) | Sí |
| Macros, combos, tiempos, pantallas, ñ con AltGr | No, hay que reinstalar el firmware |

Instalar un firmware nuevo reemplaza las teclas que hayas cambiado en vivo por las del perfil. Si querés conservarlas, antes traelas con **Traer sus teclas** y guardá.

## Problemas frecuentes

- **`unknown command 'serve'`**: tenés una versión anterior a la 0.9.0. `npm install -g corne-cli@latest`.
- **La web dice que falta abrir corne-cli**: `corne serve` tiene que estar corriendo en la misma PC que el navegador. Si la web está en otra máquina, falta `--origin` con su dirección exacta, puerto incluido, o el navegador bloqueó el acceso a la red local.
- **`Port 4242 is in use`**: ya hay otro `corne serve` abierto. Usá ese o cerralo.
- **No detecta el teclado**: conectá por USB la mitad principal. Para cambios en vivo el firmware tiene que tener VIA. Cerrá la app de VIA si está abierta.
- **No se encontró el comando qmk**: en Windows, abrí `corne` desde la terminal de QMK MSYS, o definí `QMK_BIN` con la ruta a `qmk.exe` y `QMK_HOME` con la de `qmk_firmware`.
- **AltGr + N no escribe ñ**: falta reinstalar el firmware con `spanishAltGr`. Ver [Ñ y acentos](TEMPLATES.md#ñ-y-acentos).
- **Salen signos cambiados**: el sistema no está en distribución de Estados Unidos.
