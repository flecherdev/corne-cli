# Templates

Templates para el teclado Corne. La lista completa, con descripción y capas de
cada uno, está siempre actualizada vía:

```bash
corne-cli templates:list
```

(no se duplica acá para no quedar desactualizado — ver `dev.json` para el template
pensado específicamente para programar/escribir rápido, con home row mods).

## Uso

```bash
# Crear keymap desde template (sin --template, pregunta interactivamente)
corne-cli keymap create mi-layout --template dev

# Aplicar y generar archivos de ejemplo
corne-cli templates:apply dev --target ./mi-keymap

# Instalar (genera keymap.c/config.h, compila y flashea)
corne-cli keymap install mi-layout
```