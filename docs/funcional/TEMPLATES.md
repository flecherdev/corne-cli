# Templates

Todos los templates comparten las mismas capas. Lo que aprendés en uno sirve en los demás; solo cambia la capa del rol.

| Template | Para qué | Capa propia |
|---|---|---|
| `qwerty` | Todos los días | `Fn-Mouse` |
| `colemak` | Igual que `qwerty`, con letras en Colemak | `Fn-Mouse` |
| `minimal` | Punto de partida de dos capas para armar el tuyo | |
| `dev` | Terminal y Vim/Neovim, con modificadores en la fila central | `Fn-Mouse` |
| `fullstack` | VS Code, chat de IA y macros de git | `VSCode` |
| `office` | Mail, documentos y planillas | `Office` |
| `writer` | Textos largos en Word o Google Docs | `Texto` |
| `gamer` | Juegos con WASD | `Juego` |
| `designer` | Figma y Photoshop | `Figma-PS` |
| `pixel-art` | Aseprite | `Aseprite` |
| `audio` | Ableton Live | `Ableton` |

```bash
corne-cli keymap create mi-teclado --template fullstack
corne-cli keymap preview mi-teclado --layer 1
corne-cli keymap install mi-teclado --rp2040 --via
```

## Capas compartidas

`··` deja pasar la tecla de Base.

**Base.** Pulgares: Ctrl, `Signos`, Espacio, Enter, `Nav-Num` y AltGr.

```
Tab  Q  W  E  R  T      Y  U  I  O  P  Bksp
Esc  A  S  D  F  G      H  J  K  L  ;  '
Sft  Z  X  C  V  B      N  M  ,  .  /  Sft
        Ctrl MO1 Esp    Ent MO2 AltGr
```

**Signos.** Mantené el pulgar izquierdo (`MO1`). Los pares que abren y cierran quedan juntos, en la mano izquierda.

```
~   !  @  #  $  %       ^  &  *  (  )  Bksp
`   {  (  )  }  ··      -  =  _  +  |  \
··  [  <  >  ]  ··      ·· ·· ·· ·· ·· ··
```

**Nav-Num.** Mantené el pulgar derecho (`MO2`). Las flechas van en H J K L y los modificadores en la otra mano: seleccionar por palabra es Ctrl + Shift + flecha sin mover los dedos.

```
··  1    2   3    4     5      6  7  8  9  0  Bksp
··  Win  Alt Ctrl Shift ··     ←  ↓  ↑  →  Del Ins
··  ^Z   ^X  ^C   ^V    ^Y     Inicio AvPág RePág Fin ImpPt ··
```

**Tercera capa.** Mantené los dos pulgares (`MO1` + `MO2`). La mitad derecha tiene F1-F12 ordenadas como un teclado numérico, más volumen y reproducción; la izquierda es la del rol.

En `designer`, `pixel-art` y `audio` esa capa se abre con el pulgar izquierdo de afuera y sus atajos están en la mitad izquierda, para dejar la otra mano en el mouse. Ahí Ctrl pasa al lado de la A, y Esc a la esquina derecha.

## Ñ y acentos

Con Windows en inglés (Estados Unidos), mantené AltGr y tocá la letra:

| AltGr + | Escribe | Con Shift |
|---|---|---|
| N | ñ | Ñ |
| A E I O U | á é í ó ú | Á É Í Ó Ú |
| Y | ü | Ü |
| / | ¿ | |
| . (o 1) | ¡ | |
| ; | ° | |
| ' | « | » |
| 5 | € | |

Lo hace el firmware, así que no hay que cambiar la distribución de Windows y las comillas siguen saliendo al instante. El resto de las teclas con AltGr funcionan como Alt derecho.

- **Hay que instalar el firmware una vez.** Aplicar las teclas en vivo no alcanza.
- **Es solo para Windows.** Manda los códigos Alt + número (Alt + 0241 es la ñ). En macOS o Linux, o si ya usás la distribución Estados Unidos (Internacional), apagalo con `"spanishAltGr": false` en `config`.
- **En un perfil que ya tenías**, agregá `"spanishAltGr": true` en `config`, o marcá la opción en Ajustes de corne-web. El perfil tiene que tener la tecla `KC_RALT`.
- En programas que no aceptan códigos Alt, como algunos juegos o escritorios remotos, puede no escribir nada.

Los signos de los templates suponen distribución de Estados Unidos. Con Español o Latinoamericano salen otros caracteres.

## Detalles por template

**`fullstack`**: en la fila de abajo de `VSCode` están los macros de git: status, add, commit, push y pull. Solo `git status` se ejecuta solo; los demás escriben el comando y esperan Enter. Los macros se instalan con el firmware, no por VIA.

**`dev`**: mantené A S D F (o sus espejos ; L K J) para Win, Alt, Ctrl y Shift. El pulgar izquierdo de afuera activa Caps Word: escribe una palabra en mayúsculas, con `-` como `_`, y se apaga sola. Si los modificadores se activan sin querer, mirá [HOME_ROW_MODS.md](../tecnica/HOME_ROW_MODS.md).

**`gamer`**: `Nav-Num` + `/` prende y apaga el modo juego. En ese modo las letras bajan una fila y los números 1 a 5 quedan arriba, como en un teclado común. Z, X y V pasan a Y, H y N, y C al pulgar.

**`Fn-Mouse`** (`qwerty`, `colemak`, `dev`, `gamer`): mueve el mouse con E S D F, con clics en W y R. Abajo cambia de escritorio, captura pantalla y abre el historial del portapapeles de Windows. La esquina de arriba a la izquierda pone la mitad conectada por USB en modo bootloader.
