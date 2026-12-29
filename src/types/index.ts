// TypeScript type definitions for Corne CLI

export interface KeyCode {
  code: string;
  label?: string;
}

export interface Layer {
  name: string;
  keys: string[][];
}

export interface KeyboardInfo {
  name: string;
  keys: number;
  layout: string;
}

export interface Keymap {
  name: string;
  description?: string;
  author?: string;
  keyboard?: KeyboardInfo;
  layers: Layer[];
  config?: KeymapConfig;
  macros?: MacroDefinition[];
  combos?: ComboDefinition[];
}

export interface ViaConfig {
  enabled: boolean;
  protocolVersion?: number;
}

export interface MacroDefinition {
  id: string;                  // "M0", "M1"... referenced from a key as MACRO(M0)
  name: string;
  type: 'text' | 'tap-sequence';
  text?: string;                // sent via SEND_STRING when type === 'text'
  sequence?: string[];          // keycodes tapped in order when type === 'tap-sequence'
}

export interface ComboDefinition {
  name: string;
  keys: string[];    // 2+ keycodes that must be held together (QMK combos match by keycode, not position)
  output: string;     // resulting keycode
  term?: number;       // COMBO_TERM override in ms
}

export interface LiveSwitchConfig {
  enabled: boolean;
}

export interface ComposedModeEntry {
  label: string;
  layer: number;
}

export interface KeymapConfig {
  tapDanceTimeout?: number;
  permissiveHold?: boolean;
  tappingTerm?: number;
  chordalHold?: boolean;   // a tap-hold key only acts as hold with a key of the other hand
  flowTapTerm?: number;    // ms since the previous key within which tap-hold keys always tap
  spanishAltGr?: boolean;  // AltGr + key writes ñ, accents, ¿ and ¡ on a plain US layout (Windows)
  rgbConfig?: RGBConfig;
  oledConfig?: OLEDConfig;
  layoutMacro?: string;  // e.g., LAYOUT_split_3x6_3, LAYOUT_ortholinear_4x12, etc.
  via?: ViaConfig;
  liveSwitch?: LiveSwitchConfig;        // Raw HID: switch composed modes from the CLI without reflashing
  composedModes?: ComposedModeEntry[];  // set by composeKeymaps(); label -> starting layer index
}

export interface OLEDConfig {
  enabled: boolean;
  leftDisplay: OLEDDisplayConfig;
  rightDisplay: OLEDDisplayConfig;
  rotation?: 0 | 90 | 180 | 270;
  timeout?: number;
  /** Seconds after which the keys shown on screen are erased (default: never). */
  clearKeysAfter?: number;
  width?: number;
  height?: number;
}

export interface OLEDDisplayConfig {
  type: 'keys' | 'layer' | 'wpm' | 'status' | 'keylog' | 'custom' | 'logo' | 'image' | 'animation' | 'none';
  /** Lines of a `custom` screen. */
  text?: string[];
  font?: 'condensed' | 'mono' | 'pixel';
  /** Height of the letters in pixels. Text that does not fit is drawn smaller. */
  size?: 8 | 16 | 24 | 32 | 48;
  /** `keys`: what is being typed, instead of only the last key. */
  trail?: boolean;
  /** `vertical` is 32 px wide and 128 px tall. */
  orientation?: 'horizontal' | 'vertical';
  /** Upside down. */
  flip?: boolean;
  /**
   * `image` and `animation`: full-screen bitmaps in base64, 512 bytes each. One byte is 8
   * vertical pixels, top one first, in rows as wide as the screen.
   */
  frames?: string[];
  /** Milliseconds each frame stays (default: 100). */
  frameDelay?: number;
}

export interface RGBConfig {
  enabled: boolean;
  brightness?: number;
  effect?: string;
}

export interface BootloaderInfo {
  type: BootloaderType;
  vid: string;
  pid: string;
  port?: string;
  tool: string;
  manufacturer?: string;
  product?: string;
}

export type BootloaderType =
  | 'dfu'
  | 'dfu-programmer'
  | 'caterina'
  | 'halfkay'
  | 'qmk-hid'
  | 'wb32-dfu'
  | 'bootloadhid'
  | 'mass-storage';

export interface FlashOptions {
  firmware?: string;
  bootloader?: string;
  verify: boolean;
}

export interface FlashResult {
  success: boolean;
  bootloaderType?: BootloaderType;
  message?: string;
  error?: Error;
}

export type ConverterType = 'rp2040_ce' | 'promicro_rp2040' | (string & Record<never, never>);

export interface CompileOptions {
  profile?: string;
  output?: string;
  converter?: ConverterType;
}

export interface CompileResult {
  success: boolean;
  firmwarePath?: string;
  message?: string;
  error?: Error;
}

export interface AppConfig {
  qmkHome?: string;
  defaultProfile?: string;
  autoDetectBootloader: boolean;
  verifyAfterFlash: boolean;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface DetectedBootloader {
  type: BootloaderType;
  vid: string;
  pid: string;
  port?: string;
  manufacturer?: string;
  product?: string;
}
