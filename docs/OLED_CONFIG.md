# Guía de configuración OLED para Corne CLI

## Configuración básica

El OLED del Corne tiene 128x32 píxeles. Podés configurar qué mostrar en cada lado.

### Tipos de display disponibles

| Tipo | Descripción |
|------|--------------|
| `status` | Muestra el layer actual |
| `logo` | Logo estático |
| `keylog` | Registro de teclas presionadas |
| `animation` | Animación GIF/frames |
| `image` | Imagen estática |
| `none` | Apagado |

## Estructura de configuración

```json
{
  "name": "mi-layout",
  "config": {
    "oledConfig": {
      "enabled": true,
      "leftDisplay": {
        "type": "status"
      },
      "rightDisplay": {
        "type": "animation",
        "animation": {
          "source": "moco-jump.gif",
          "frameDelay": 400
        }
      }
    }
  }
}
```

## Animaciones pre-configuradas

### moco-jump
Animación del personaje moco saltando.

### custom
Podés agregar tu propia animación:
1. Convertir GIF/PNG a formato QMK
2. Agregar el archivo `.c` generado al keymap

## Crear animaciones custom

### 1. Preparar la imagen

- Formato: GIF animado o PNG estático
- Tamaño: 128x32 píxeles
- Color: Blanco y negro (monocromo)

### 2. Convertir a formato QMK

```bash
# Usar el comando de CLI
node dist/cli.js oled convert -i mi-animacion.gif -o output/
```

### 3. Agregar al keymap

El archivo generado `oled-mi-animacion.c` se incluirá automáticamente.

## Código OLED generado

Cuando configurás `type: "animation"`, se genera código como:

```c
#ifdef OLED_ENABLE

#define ANIM_FRAME_DURATION 400
#define ANIM_FRAME_COUNT 4
#define OLED_SIZE 512

static const char PROGMEM custom_animation[ANIM_FRAME_COUNT][OLED_SIZE] = {
    // Frames...
};

bool oled_task_user(void) {
    static uint32_t anim_timer = 0;
    static uint8_t current_frame = 0;
    if (anim_timer == 0) anim_timer = timer_read32();
    if (timer_elapsed32(anim_timer) > 400) {
        anim_timer = timer_read32();
        oled_write_raw_p(custom_animation[current_frame], OLED_SIZE);
        current_frame = (current_frame + 1) % ANIM_FRAME_COUNT;
    }
    return false;
}
#endif
```

## Ejemplo completo

```json
{
  "name": "mi-layout-con-animacion",
  "config": {
    "oledConfig": {
      "enabled": true,
      "leftDisplay": {
        "type": "status"
      },
      "rightDisplay": {
        "type": "animation",
        "animation": {
          "source": "mi-gif.gif",
          "frameDelay": 300
        }
      }
    }
  }
}
```

## Parámetros de animación

| Parámetro | Descripción | Default |
|-----------|-------------|---------|
| `source` | Ruta al archivo GIF/PNG | - |
| `frameDelay` | Ms entre frames | 400ms |
| `loop` | Repetir animación | true |
| `frames` | Frames a extraer | todos |

## Animaciones disponibles en templates

- `moco-jump` - Personaje saltando
- `corne-logo` - Logo de Corne
- `wave` - Ondas
- `pulse` - Pulso

Para usar una animación pre-configurada:

```json
"rightDisplay": {
  "type": "animation",
  "animation": {
    "source": "moco-jump"
  }
}
```