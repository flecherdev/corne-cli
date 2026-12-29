# Documentación

Esta carpeta se organiza en dos categorías:

- **[`funcional/`](funcional/)** — qué hace cada feature y cómo usarla, pensada para quien usa el teclado/CLI día a día (vos, o un agente de IA operando el CLI en tu nombre).
  - [PRIMEROS_PASOS.md](funcional/PRIMEROS_PASOS.md) — de cero a tener el teclado configurado, con la web o la terminal, y problemas frecuentes
  - [TEMPLATES.md](funcional/TEMPLATES.md) — qué trae cada template y cómo son sus capas
  - [EDITOR_KEYMAP.md](funcional/EDITOR_KEYMAP.md) — cómo editar teclas, macros, combos, y composición de modos
  - [MODOS_COMPUESTOS.md](funcional/MODOS_COMPUESTOS.md) — varios perfiles en un firmware, cambio de modo sin reflashear
  
- **[`tecnica/`](tecnica/)** — cómo está construido por dentro: arquitectura, decisiones de diseño, puntos de extensión. Pensada para quien va a tocar el código.
  - [HOME_ROW_MODS.md](tecnica/HOME_ROW_MODS.md) — referencia completa de mod-tap, TAPPING_TERM, PERMISSIVE_HOLD, debugging
  - [ARQUITECTURA_KEYMAP.md](tecnica/ARQUITECTURA_KEYMAP.md) — generador de keymap, validador, pipeline de compilación
  - [API_LOCAL.md](tecnica/API_LOCAL.md) — `corne serve`: la API local que usa [corne-web](https://github.com/flecherdev/corne-web), y la edición en vivo por VIA

Los documentos existentes de antes de esta convención (animaciones OLED, setup de macOS, etc.) siguen sueltos en la raíz de `docs/` por ahora:

- [ANIMATED_GIF_SUPPORT.md](ANIMATED_GIF_SUPPORT.md) — pipeline GIF → animación OLED
- [ANIMATION_EXAMPLES.md](ANIMATION_EXAMPLES.md) — ejemplos de animaciones
- [CUSTOM_LAYOUTS.md](CUSTOM_LAYOUTS.md) — layouts personalizados
- [MACOS_QMK_SETUP.md](MACOS_QMK_SETUP.md) — instalación de QMK en macOS
- [OLED_CONFIG.md](OLED_CONFIG.md) / [OLED_DETECTION.md](OLED_DETECTION.md) — configuración y auto-detección de OLED
- [PUBLISHING.md](PUBLISHING.md) — publicación del paquete npm
- [QUICKSTART_ANIMATED.md](QUICKSTART_ANIMATED.md) — inicio rápido de animaciones
- [WPM_ANIMATIONS.md](WPM_ANIMATIONS.md) — animaciones reactivas a velocidad de tecleo

A medida que se agregue documentación nueva, va a `funcional/` o `tecnica/` según corresponda.
