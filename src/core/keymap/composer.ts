// Composes several keymaps ("modes") into a single keymap with all their layers
// concatenated, plus a mode-selector layer to jump between modes without reflashing.

import type { Keymap, Layer, MacroDefinition, ComboDefinition } from '../../types';
import { getFlatKey, setFlatKey } from './layout';

export interface ComposeModeSource {
  label: string;
  keymap: Keymap;
}

export interface ComposeResult {
  keymap: Keymap;
  modeStarts: number[];
  selectorLayerIndex: number;
  overwrittenKeys: { label: string; layerIndex: number; pos: number; previousCode: string }[];
}

export interface ComposeOptions {
  selectorKeyPos?: number;
  liveSwitch?: boolean;
}

const DEFAULT_SELECTOR_KEY_POS = 36;
const LAYER_KEY_RE = /^(MO|TT|TG|TO|OSL)\((\d+)\)$/i;
const LAYER_TAP_RE = /^LT\((\d+),\s*(KC_[A-Za-z0-9_]+)\)$/i;
const MACRO_REF_RE = /^MACRO\(([A-Za-z0-9_]+)\)$/;

function remapKeycode(code: string, offset: number, macroIdMap: Map<string, string>): string {
  const layerMatch = LAYER_KEY_RE.exec(code);
  if (layerMatch) {
    const [, fn, n] = layerMatch;
    return `${fn.toUpperCase()}(${Number(n) + offset})`;
  }

  const tapMatch = LAYER_TAP_RE.exec(code);
  if (tapMatch) {
    const [, n, kc] = tapMatch;
    return `LT(${Number(n) + offset}, ${kc})`;
  }

  const macroMatch = MACRO_REF_RE.exec(code);
  if (macroMatch) {
    const newId = macroIdMap.get(macroMatch[1]);
    return newId ? `MACRO(${newId})` : code;
  }

  return code;
}

function remapLayer(layer: Layer, label: string, offset: number, macroIdMap: Map<string, string>): Layer {
  return {
    name: `${label}:${layer.name}`,
    keys: layer.keys.map((row) => row.map((code) => remapKeycode(code, offset, macroIdMap))),
  };
}

function buildSelectorLayer(labels: string[], modeStarts: number[]): Layer {
  const row0 = labels.map((_, i) => `TO(${modeStarts[i]})`);
  while (row0.length < 12) row0.push('KC_TRNS');

  return {
    name: 'ModeSelect',
    keys: [
      row0,
      new Array(12).fill('KC_TRNS'),
      new Array(12).fill('KC_TRNS'),
      new Array(6).fill('KC_TRNS'),
    ],
  };
}

/**
 * Merge several keymaps ("modes") into one keymap: each mode's layers are appended
 * with their internal layer-switching keycodes (MO/TT/TG/TO/OSL/LT) and MACRO(id)
 * references offset to their new global layer/macro-id numbering, followed by a
 * selector layer reachable from every mode's Base layer that jumps (TO) straight to
 * any other mode. The result is an ordinary Keymap - validation, generation, install,
 * preview and edit all work on it unchanged.
 */
export function composeKeymaps(name: string, sources: ComposeModeSource[], options: ComposeOptions = {}): ComposeResult {
  if (sources.length === 0) {
    throw new Error('composeKeymaps requires at least one mode');
  }

  const selectorKeyPos = options.selectorKeyPos ?? DEFAULT_SELECTOR_KEY_POS;
  const liveSwitch = options.liveSwitch ?? true;

  const mergedLayers: Layer[] = [];
  const mergedMacros: MacroDefinition[] = [];
  const mergedCombos: ComboDefinition[] = [];
  const modeStarts: number[] = [];
  const overwrittenKeys: ComposeResult['overwrittenKeys'] = [];

  for (const { label, keymap } of sources) {
    const offset = mergedLayers.length;
    modeStarts.push(offset);

    const macroIdMap = new Map<string, string>();
    for (const macro of keymap.macros ?? []) {
      const newId = `${label.toUpperCase()}_${macro.id}`;
      macroIdMap.set(macro.id, newId);
      mergedMacros.push({ ...macro, id: newId });
    }

    keymap.layers.forEach((layer, i) => {
      const remapped = remapLayer(layer, label, offset, macroIdMap);
      if (i === 0) {
        overwrittenKeys.push({
          label,
          layerIndex: offset,
          pos: selectorKeyPos,
          previousCode: getFlatKey(remapped, selectorKeyPos) ?? 'KC_NO',
        });
      }
      mergedLayers.push(remapped);
    });

    mergedCombos.push(...(keymap.combos ?? []));
  }

  const selectorLayerIndex = mergedLayers.length;
  mergedLayers.push(buildSelectorLayer(sources.map((s) => s.label), modeStarts));

  for (const modeStart of modeStarts) {
    setFlatKey(mergedLayers[modeStart], selectorKeyPos, `MO(${selectorLayerIndex})`);
  }

  const keymap: Keymap = {
    name,
    description: `Modos combinados: ${sources.map((s) => s.label).join(', ')}`,
    layers: mergedLayers,
    ...(mergedMacros.length > 0 ? { macros: mergedMacros } : {}),
    ...(mergedCombos.length > 0 ? { combos: mergedCombos } : {}),
    config: {
      ...sources[0].keymap.config,
      liveSwitch: { enabled: liveSwitch },
      composedModes: sources.map((s, i) => ({ label: s.label, layer: modeStarts[i] })),
    },
  };

  return { keymap, modeStarts, selectorLayerIndex, overwrittenKeys };
}
