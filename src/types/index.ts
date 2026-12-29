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
  width?: number;
  height?: number;
}

export interface OLEDDisplayConfig {
  type: 'logo' | 'status' | 'keylog' | 'custom' | 'image' | 'animation' | 'none';
  content?: string;
  text?: string[];
  logo?: string;
  image?: string;
  animation?: AnimationConfig;
}

export interface AnimationConfig {
  source: string;       // Path to GIF/image file
  frameDelay?: number; // ms between frames (default: 400)
  loop?: boolean;      // Loop animation (default: true)
  frames?: number;     // Number of frames to extract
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
