import {
  DEFAULT_GARDEN_SETTINGS,
  type GardenSettings,
  clamp,
} from './gardenLogic';
import {
  FLOWER_STYLES,
  FONT_OPTIONS,
  PALETTES,
  TEXT_STYLE_OPTIONS,
  type FlowerStyle,
  type FontFamilyId,
  type TextRenderStyle,
} from './palettes';

export const USER_PREFS_STORAGE_KEY = 'type-garden:prefs:v2';

export interface StoredUserPreferences {
  settings: GardenSettings;
  paletteIndex: number;
  soundMuted: boolean;
}

const VALID_FLOWER_STYLES = new Set<string>(FLOWER_STYLES.map((f) => f.id));
const VALID_FONT_IDS = new Set<string>(FONT_OPTIONS.map((f) => f.id));
const VALID_TEXT_STYLES = new Set<string>(TEXT_STYLE_OPTIONS.map((t) => t.id));

export function getDefaultUserPreferences(): StoredUserPreferences {
  return {
    settings: { ...DEFAULT_GARDEN_SETTINGS },
    paletteIndex: 0,
    soundMuted: false,
  };
}

export function sanitizeUserPreferences(raw: unknown): StoredUserPreferences {
  const defaults = getDefaultUserPreferences();
  if (!raw || typeof raw !== 'object') return defaults;

  const obj = raw as Record<string, unknown>;
  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  const num = (val: unknown, fallback: number, min: number, max: number): number =>
    typeof val === 'number' && Number.isFinite(val) ? clamp(val, min, max) : fallback;

  const bool = (val: unknown, fallback: boolean): boolean =>
    typeof val === 'boolean' ? val : fallback;

  const flowerStyle =
    typeof rawSettings.flowerStyle === 'string' && VALID_FLOWER_STYLES.has(rawSettings.flowerStyle)
      ? (rawSettings.flowerStyle as FlowerStyle)
      : defaults.settings.flowerStyle;

  const fontId =
    typeof rawSettings.fontId === 'string' && VALID_FONT_IDS.has(rawSettings.fontId)
      ? (rawSettings.fontId as FontFamilyId)
      : defaults.settings.fontId;

  const textStyle =
    typeof rawSettings.textStyle === 'string' && VALID_TEXT_STYLES.has(rawSettings.textStyle)
      ? (rawSettings.textStyle as TextRenderStyle)
      : defaults.settings.textStyle;

  const rawPalette =
    typeof obj.paletteIndex === 'number' && Number.isInteger(obj.paletteIndex)
      ? obj.paletteIndex
      : defaults.paletteIndex;
  const paletteIndex = clamp(rawPalette, 0, Math.max(0, PALETTES.length - 1));

  return {
    settings: {
      boil: bool(rawSettings.boil, defaults.settings.boil),
      boilStrength: Math.round(num(rawSettings.boilStrength, defaults.settings.boilStrength, 0.1, 2.0) * 100) / 100,
      recoil: Math.round(num(rawSettings.recoil, defaults.settings.recoil, 0, 50)),
      density: Math.round(num(rawSettings.density, defaults.settings.density, 0.5, 2.5) * 10) / 10,
      glow: Math.round(num(rawSettings.glow, defaults.settings.glow, 0, 1.3) * 100) / 100,
      flowerStyle,
      fontId,
      textStyle,
      italic: bool(rawSettings.italic, defaults.settings.italic),
      vinesEnabled: bool(rawSettings.vinesEnabled, defaults.settings.vinesEnabled),
      vineLength: Math.round(num(rawSettings.vineLength, defaults.settings.vineLength, 0.5, 2.2) * 100) / 100,
    },
    paletteIndex,
    soundMuted: bool(obj.soundMuted, defaults.soundMuted),
  };
}

export function loadUserPreferences(storage?: Pick<Storage, 'getItem'> | null): StoredUserPreferences {
  try {
    const store = storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
    if (!store) return getDefaultUserPreferences();
    const text = store.getItem(USER_PREFS_STORAGE_KEY);
    if (!text) return getDefaultUserPreferences();
    return sanitizeUserPreferences(JSON.parse(text));
  } catch {
    return getDefaultUserPreferences();
  }
}

export function saveUserPreferences(
  prefs: StoredUserPreferences,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  try {
    const store = storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
    if (!store) return;
    const clean = sanitizeUserPreferences(prefs);
    store.setItem(USER_PREFS_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or private-browsing errors cleanly
  }
}

export function clearUserPreferences(storage?: Pick<Storage, 'removeItem'> | null): void {
  try {
    const store = storage !== undefined ? storage : typeof window !== 'undefined' ? window.localStorage : null;
    if (!store) return;
    store.removeItem(USER_PREFS_STORAGE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}
