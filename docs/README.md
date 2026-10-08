# Documentación

Esta carpeta se organiza en dos categorías:

- **[`funcional/`](funcional/)** — qué hace cada feature y cómo usarla, pensada para quien usa el teclado/CLI día a día (vos, o un agente de IA operando el CLI en tu nombre).
- **[`tecnica/`](tecnica/)** — cómo está construido por dentro: arquitectura, decisiones de diseño, puntos de extensión. Pensada para quien va a tocar el código.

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
