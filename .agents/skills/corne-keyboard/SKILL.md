# Corne Keyboard Configuration Skill

## Test Hardware Specifications

### Keyboard
- **Name**: Corne (crkbd)
- **Keys**: 42 (3x6 + 3 thumb keys per side)
- **Layout**: split_3x6_3
- **Version**: rev1 (3x6 standard)

### Microcontroller
- **MCU**: RP2040 (RP2040 Zero compatible)
- **Converter**: `CONVERT_TO=promicro_rp2040` (IMPORTANT: NOT rp2040_ce)

### Bootloader
- **Volume name**: RPI-RP2
- **Activation**: Double-tap BOOT button

### Current Keymap (miclayout)

#### Layer 0 - Base (QWERTY)
```
Izquierda:                              Derecha:
┌─────┬─────┬─────┬─────┬─────┬─────┐   ┌─────┬─────┬─────┬─────┬─────┬─────┐
│ TAB │  Q  │  W  │  E  │  R  │  T  │   │  Y  │  U  │  I  │  O  │  P  │BSPC │
├─────┼─────┼─────┼─────┼─────┼─────┤   ├─────┼─────┼─────┼─────┼─────┼─────┤
│CTL  │  A  │  S  │  D  │  F  │  G  │   │  H  │  J  │  K  │  L  │  ;  │  '  │
├─────┼─────┼─────┼─────┼─────┼─────┤   ├─────┼─────┼─────┼─────┼─────┼─────┤
│SFT  │  Z  │  X  │  C  │  V  │  B  │   │  N  │  M  │  ,  │  .  │  /  │ESC │
└─────┴─────┴─────┴─────┴─────┴─────┘   └─────┴─────┴─────┴─────┴─────┴─────┘
         LGUI    MO(1)   SPC                     ENT    MO(2)   RALT
```

#### Layer 1 - Numbers/Symbols (hold MO(1))
```
┌─────┬─────┬─────┬─────┬─────┬─────┐   ┌─────┬─────┬─────┬─────┬─────┬─────┐
│ GRV │  1  │  2  │  3  │  4  │  5  │   │  6  │  7  │  8  │  9  │  0  │BSPC │
├─────┼─────┼─────┼─────┼─────┼─────┤   ├─────┼─────┼─────┼─────┼─────┼─────┤
│ ~   │  !  │  @  │  #  │  $  │  %  │   │  ^  │  &  │  *  │  (  │  )  │  -  │
├─────┼─────┼─────┼─────┼─────┼─────┤   ├─────┼─────┼─────┼─────┼─────┼─────┤
│     │  [  │  ]  │  \  │ SPC │     │   │     │ ←   │ ↓   │ ↑   │ →   │  =  │
└─────┴─────┴─────┴─────┴─────┴─────┘   └─────┴─────┴─────┴─────┴─────┴─────┘
              SPC                         ENT
```

#### Layer 2 - Functions (hold MO(2))
```
┌─────┬─────┬─────┬─────┬─────┬─────┐   ┌─────┬─────┬─────┬─────┬─────┬─────┐
│ F1  │ F2  │ F3  │ F4  │ F5  │ F6  │   │ F7  │ F8  │ F9  │F10  │F11  │F12  │
├─────┼─────┼─────┼─────┼─────┼─────┤   ├─────┼─────┼─────┼─────┼─────┼─────┤
│TAB  │Home │ Up  │End  │PgUp │     │   │     │Home │ Up  │End  │PgUp │BSPC │
├─────┼─────┼─────┼─────┼─────┼─────┤   ├─────┼─────┼─────┼─────┼─────┼─────┤
│ESC  │ ←   │ ↓   │ →   │PgDn │     │   │     │ ←   │ ↓   │ →   │PgDn │     │
└─────┴─────┴─────┴─────┴─────┴─────┘   └─────┴─────┴─────┴─────┴─────┴─────┘
              SPC                         ENT
```

## Quick Commands

```bash
# Install and compile keymap
node dist/cli.js keymap install miclayout --no-flash
qmk compile -kb crkbd -km miclayout -e CONVERT_TO=promicro_rp2040

# Flash both sides (put each side in bootloader mode)
cp qmk_firmware/crkbd_rev1_miclayout_promicro_rp2040.uf2 /Volumes/RPI-RP2/

# Preview keymap
node dist/cli.js keymap preview miclayout
```

## Keymap Files
- Profile: `profiles/miclayout.json`
- Generated: `qmk_firmware/keyboards/crkbd/keymaps/miclayout/keymap.c`
- OLED: `qmk_firmware/keyboards/crkbd/keymaps/miclayout/oled-moco.c`