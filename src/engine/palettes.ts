export interface GardenPalette {
  id: string;
  name: string;
  bg: string;
  flower: string;
  flowerDeep: string;
  stem: string;
  line: string;
  text: string;
  vein: string;
}

export type FlowerStyle =
  | 'rose'
  | 'sakura'
  | 'doodle'
  | 'doodle-daisy'
  | 'tulip'
  | 'poppy'
  | 'cosmos'
  | 'peony'
  | 'camellia'
  | 'lotus'
  | 'dahlia'
  | 'wildflower';

export type ResolvedFlowerVariant = Exclude<FlowerStyle, 'wildflower'>;

export type FontFamilyId =
  | 'cormorant'
  | 'playfair'
  | 'bodoni'
  | 'instrument'
  | 'fraunces'
  | 'dm-serif'
  | 'cinzel'
  | 'italiana'
  | 'abril'
  | 'lora'
  | 'prata'
  | 'syne'
  | 'pinyon'
  | 'space-grotesk';

export type TextRenderStyle =
  | 'solid'
  | 'shadow'
  | 'outline'
  | 'duotone'
  | 'chrome'
  | 'prism'
  | 'emboss'
  | 'glow';

export interface FontOption {
  id: FontFamilyId;
  label: string;
  desc: string;
  family: string;
  weight: number;
  googleSpec: string;
}

export const FONT_OPTIONS: FontOption[] = [
  {
    id: 'cormorant',
    label: 'Cormorant',
    desc: 'Slender sculptural serif',
    family: '"Cormorant Garamond", Georgia, "Times New Roman", serif',
    weight: 600,
    googleSpec: 'Cormorant+Garamond:ital,wght@0,600;1,600',
  },
  {
    id: 'playfair',
    label: 'Playfair',
    desc: 'Classic bold editorial',
    family: '"Playfair Display", Georgia, "Times New Roman", serif',
    weight: 700,
    googleSpec: 'Playfair+Display:ital,wght@0,700;1,700',
  },
  {
    id: 'bodoni',
    label: 'Bodoni',
    desc: 'High-contrast Didone',
    family: '"Bodoni Moda", Georgia, "Times New Roman", serif',
    weight: 600,
    googleSpec: 'Bodoni+Moda:ital,opsz,wght@0,6..96,600;1,6..96,600',
  },
  {
    id: 'instrument',
    label: 'Instrument',
    desc: 'Tall gallery serif',
    family: '"Instrument Serif", Georgia, "Times New Roman", serif',
    weight: 400,
    googleSpec: 'Instrument+Serif:ital@0;1',
  },
  {
    id: 'fraunces',
    label: 'Fraunces',
    desc: 'Soft botanical serif',
    family: '"Fraunces", Georgia, "Times New Roman", serif',
    weight: 600,
    googleSpec: 'Fraunces:ital,opsz,wght@0,9..144,600;1,9..144,600',
  },
  {
    id: 'dm-serif',
    label: 'DM Serif',
    desc: 'Crisp modernist display',
    family: '"DM Serif Display", Georgia, "Times New Roman", serif',
    weight: 400,
    googleSpec: 'DM+Serif+Display:ital@0;1',
  },
  {
    id: 'cinzel',
    label: 'Cinzel',
    desc: 'Monumental Roman caps',
    family: '"Cinzel", Georgia, "Times New Roman", serif',
    weight: 600,
    googleSpec: 'Cinzel:wght@600;700',
  },
  {
    id: 'italiana',
    label: 'Italiana',
    desc: 'Hairline Milanese chic',
    family: '"Italiana", Georgia, "Times New Roman", serif',
    weight: 400,
    googleSpec: 'Italiana',
  },
  {
    id: 'abril',
    label: 'Abril',
    desc: 'Dramatic poster serif',
    family: '"Abril Fatface", Georgia, "Times New Roman", serif',
    weight: 400,
    googleSpec: 'Abril+Fatface',
  },
  {
    id: 'lora',
    label: 'Lora',
    desc: 'Warm brushed literary',
    family: '"Lora", Georgia, "Times New Roman", serif',
    weight: 600,
    googleSpec: 'Lora:ital,wght@0,600;1,600',
  },
  {
    id: 'prata',
    label: 'Prata',
    desc: 'Teardrop editorial ink',
    family: '"Prata", Georgia, "Times New Roman", serif',
    weight: 400,
    googleSpec: 'Prata',
  },
  {
    id: 'pinyon',
    label: 'Pinyon',
    desc: 'Romantic formal script',
    family: '"Pinyon Script", Georgia, cursive',
    weight: 400,
    googleSpec: 'Pinyon+Script',
  },
  {
    id: 'syne',
    label: 'Syne',
    desc: 'Avant-garde art display',
    family: '"Syne", system-ui, sans-serif',
    weight: 700,
    googleSpec: 'Syne:wght@700',
  },
  {
    id: 'space-grotesk',
    label: 'Space',
    desc: 'Architectural neo-sans',
    family: '"Space Grotesk", system-ui, sans-serif',
    weight: 600,
    googleSpec: 'Space+Grotesk:wght@600;700',
  },
];

export const TEXT_STYLE_OPTIONS: Array<{ id: TextRenderStyle; label: string }> = [
  { id: 'solid', label: 'Solid' },
  { id: 'shadow', label: 'Depth' },
  { id: 'outline', label: 'Outline' },
  { id: 'duotone', label: 'Tinted' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'prism', label: 'Prism' },
  { id: 'emboss', label: 'Emboss' },
  { id: 'glow', label: 'Glow' },
];

const FONT_OPTION_MAP = new Map<FontFamilyId, FontOption>(
  FONT_OPTIONS.map((opt) => [opt.id, opt])
);

const canvasFontCache = new Map<string, string>();

export function getFontOption(id: FontFamilyId): FontOption {
  return FONT_OPTION_MAP.get(id) ?? FONT_OPTIONS[0];
}

export function getCanvasFont(
  fontSize: number,
  fontId: FontFamilyId,
  italic = false
): string {
  const qSize = Math.round(fontSize * 4) / 4;
  const key = `${qSize}:${fontId}:${italic ? 1 : 0}`;
  const hit = canvasFontCache.get(key);
  if (hit) return hit;

  const opt = getFontOption(fontId);
  const val = `${italic ? 'italic ' : ''}${opt.weight} ${qSize}px ${opt.family}`;
  if (canvasFontCache.size > 256) canvasFontCache.clear();
  canvasFontCache.set(key, val);
  return val;
}

const loadedFontIds = new Set<FontFamilyId>(['cormorant']);
let allFontsPreloaded = false;

/** Lazy-inject a single Google Font stylesheet on demand so initial page load stays lean */
export function ensureGoogleFontLoaded(fontId: FontFamilyId): void {
  if (typeof document === 'undefined' || loadedFontIds.has(fontId)) return;
  loadedFontIds.add(fontId);
  const opt = getFontOption(fontId);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${opt.googleSpec}&display=swap`;
  document.head.appendChild(link);
}

/** Batch-load remaining preview fonts lazily when the user opens Tune or Poster Studio */
export function preloadAllGoogleFonts(): void {
  if (typeof document === 'undefined' || allFontsPreloaded) return;
  allFontsPreloaded = true;
  const pending = FONT_OPTIONS.filter((f) => !loadedFontIds.has(f.id));
  if (pending.length === 0) return;
  for (const f of pending) loadedFontIds.add(f.id);
  const query = pending.map((f) => `family=${f.googleSpec}`).join('&');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?${query}&display=swap`;
  document.head.appendChild(link);
}

export type MotionPresetId =
  | 'breathe'
  | 'grow'
  | 'typed'
  | 'wind'
  | 'reach'
  | 'scatter'
  | 'visit'
  | 'drift'
  | 'sunbeam'
  | 'firefly'
  | 'ripple'
  | 'rain';

export interface MotionPreset {
  id: MotionPresetId;
  label: string;
  sub: string;
  durationMs: number;
}

export interface GlassThemeTokens {
  isLightBg: boolean;
  surface: string;
  surfaceHover: string;
  surfaceActive: string;
  border: string;
  borderStrong: string;
  highlight: string;
  edge: string;
  sheenTop: string;
  sheenBottom: string;
  tintRim: string;
  textPrimary: string;
  textMuted: string;
  sliderTrack: string;
  sliderThumb: string;
  auraOpacityA: number;
  auraOpacityB: number;
}

/**
 * 33 museum-grade botanical color themes — individually tuned for luminance balance,
 * luminous stem/petal harmony, crisp ink legibility, and clean frosted glass contrast.
 */
export const PALETTES: GardenPalette[] = [
  { id: 'rose-noir', name: 'Rose noir', bg: '#050508', flower: '#FF2A1F', flowerDeep: '#990808', stem: '#446CFF', line: '#FFD0C7', text: '#FFFFFF', vein: '#0C184A' },
  { id: 'evergreen', name: 'Evergreen', bg: '#05150E', flower: '#FF861C', flowerDeep: '#A84200', stem: '#22BA68', line: '#FFF2DA', text: '#F8F4E8', vein: '#053B1E' },
  { id: 'emerald', name: 'Emerald', bg: '#051E17', flower: '#FF4B66', flowerDeep: '#9E0E2A', stem: '#4CE094', line: '#FFE5EA', text: '#F5FBF7', vein: '#074528' },
  { id: 'matcha', name: 'Matcha', bg: '#E6EFE0', flower: '#D92E3E', flowerDeep: '#7C0E1B', stem: '#286E42', line: '#FFE6E9', text: '#112216', vein: '#0F361D' },
  { id: 'jade', name: 'Jade', bg: '#07221E', flower: '#FFBA33', flowerDeep: '#A85F00', stem: '#68E28D', line: '#FFF6D4', text: '#F4FCF9', vein: '#0C4727' },
  { id: 'sage', name: 'Sage', bg: '#D7E6DC', flower: '#BD2556', flowerDeep: '#6B0C2C', stem: '#236145', line: '#FFE6F0', text: '#0E1F17', vein: '#0C2E1E' },
  { id: 'paper', name: 'Paper', bg: '#F5EFE4', flower: '#E63B24', flowerDeep: '#941509', stem: '#243AA6', line: '#FFDDD1', text: '#141312', vein: '#0D174D' },
  { id: 'velvet', name: 'Velvet', bg: '#110716', flower: '#FF4B84', flowerDeep: '#9C0D40', stem: '#34C298', line: '#FFD9E6', text: '#FCF7FA', vein: '#0D4032' },
  { id: 'botanica', name: 'Botanica', bg: '#061511', flower: '#FF6173', flowerDeep: '#A6172E', stem: '#5ED68E', line: '#FFE6C4', text: '#F8F5ED', vein: '#0F3B26' },
  { id: 'midnight', name: 'Midnight', bg: '#0A153A', flower: '#FF6357', flowerDeep: '#A81E17', stem: '#8CA8FF', line: '#FFE3DE', text: '#FFFFFF', vein: '#152766' },
  { id: 'twilight', name: 'Twilight', bg: '#110C26', flower: '#E370FF', flowerDeep: '#7D1FAB', stem: '#7DA0FF', line: '#F8E3FF', text: '#FAF7FF', vein: '#1D2966' },
  { id: 'sakura', name: 'Sakura', bg: '#170F16', flower: '#FFB3CC', flowerDeep: '#C75880', stem: '#7ECC99', line: '#FFF2F7', text: '#FEF8FB', vein: '#1E4A2F' },
  { id: 'gilded', name: 'Gilded', bg: '#090C0B', flower: '#F7A81B', flowerDeep: '#994F00', stem: '#2EB5A7', line: '#FFF3CC', text: '#FFFDF5', vein: '#0C403B' },
  { id: 'terracotta', name: 'Terracotta', bg: '#1D120D', flower: '#FF7042', flowerDeep: '#A62B0C', stem: '#8BB86A', line: '#FFE8CC', text: '#FCF3EB', vein: '#273B1A' },
  { id: 'moonlight', name: 'Moonlight', bg: '#07101F', flower: '#61E5EB', flowerDeep: '#107380', stem: '#5294F0', line: '#E6FCFF', text: '#F6FBFF', vein: '#112D57' },
  { id: 'amethyst', name: 'Amethyst', bg: '#150824', flower: '#E552FF', flowerDeep: '#7D129C', stem: '#35CCB7', line: '#FCDDFF', text: '#FFFFFF', vein: '#0E4A42' },
  { id: 'moss', name: 'Moss', bg: '#0D2B20', flower: '#FFBCD0', flowerDeep: '#BA5B74', stem: '#7FD998', line: '#FFF8FA', text: '#F9F5EC', vein: '#12452B' },
  { id: 'celadon', name: 'Celadon', bg: '#EDF4EF', flower: '#DF4637', flowerDeep: '#8C1A12', stem: '#256E4D', line: '#FFE5D9', text: '#11241C', vein: '#0C3020' },
  { id: 'porcelain', name: 'Porcelain', bg: '#EFF3F8', flower: '#244AEB', flowerDeep: '#0F207A', stem: '#298C69', line: '#E0EAFF', text: '#0F1524', vein: '#0D3627' },
  { id: 'saffron', name: 'Saffron', bg: '#FCF6E8', flower: '#E68A12', flowerDeep: '#964704', stem: '#366E4A', line: '#FFF5D6', text: '#1C1710', vein: '#15331F' },
  { id: 'butter', name: 'Butter', bg: '#FCEAB6', flower: '#D90E35', flowerDeep: '#7A041B', stem: '#13613E', line: '#FFD4DC', text: '#191713', vein: '#082E1C' },
  { id: 'blush', name: 'Blush', bg: '#F8DBE0', flower: '#C41233', flowerDeep: '#73051B', stem: '#294994', line: '#FFECF0', text: '#191315', vein: '#0F204A' },
  { id: 'mono', name: 'Mono', bg: '#070709', flower: '#F2F2F5', flowerDeep: '#8F8F99', stem: '#848490', line: '#141418', text: '#FFFFFF', vein: '#222228' },
  { id: 'pine', name: 'Pine', bg: '#04120B', flower: '#FF704D', flowerDeep: '#A32812', stem: '#30CF7B', line: '#FFE9E0', text: '#F5FAF4', vein: '#094527' },
  { id: 'mint', name: 'Mint', bg: '#E0F5ED', flower: '#D61E4A', flowerDeep: '#7B0A26', stem: '#167057', line: '#FFE6EE', text: '#0D231C', vein: '#09382B' },
  { id: 'pistachio', name: 'Pistachio', bg: '#E9F0D8', flower: '#A3295E', flowerDeep: '#590E32', stem: '#3B733A', line: '#FFE6F2', text: '#162313', vein: '#1B3A1A' },
  { id: 'cypress', name: 'Cypress', bg: '#061C1B', flower: '#FFB947', flowerDeep: '#A65E00', stem: '#40DEB7', line: '#FFF5D9', text: '#F3FBF9', vein: '#0D473A' },
  { id: 'verdant', name: 'Verdant', bg: '#081E10', flower: '#FF54DC', flowerDeep: '#94127A', stem: '#50E373', line: '#FFE3FA', text: '#F5FCF3', vein: '#0F471E' },
  { id: 'indigo', name: 'Indigo', bg: '#080B24', flower: '#FF7D38', flowerDeep: '#A83908', stem: '#6E90FF', line: '#FFEBD9', text: '#F7F8FF', vein: '#192A6E' },
  { id: 'bordeaux', name: 'Bordeaux', bg: '#1B070E', flower: '#FFB8CA', flowerDeep: '#B34D6B', stem: '#58BF90', line: '#FFF2F6', text: '#FEF6F8', vein: '#164732' },
  { id: 'ochre', name: 'Ochre', bg: '#F2E6D0', flower: '#C9441A', flowerDeep: '#781E07', stem: '#254F94', line: '#FFEAE0', text: '#1D150F', vein: '#0F2347' },
  { id: 'cobalt', name: 'Cobalt', bg: '#0B23A8', flower: '#FF5736', flowerDeep: '#A61E0A', stem: '#8EEBD7', line: '#FFF2E8', text: '#FFFFFF', vein: '#1A5C51' },
  { id: 'obsidian', name: 'Obsidian', bg: '#0C0F14', flower: '#BDF748', flowerDeep: '#5C8C0A', stem: '#5EC9AD', line: '#F6FFE3', text: '#F7F9FB', vein: '#16473C' },
];

export const MOTION_PRESETS: MotionPreset[] = [
  { id: 'breathe', label: 'Breathe', sub: 'Fluid sway · 3s', durationMs: 3000 },
  { id: 'grow', label: 'Grow & wither', sub: 'Bloom, then curl · 6s', durationMs: 6000 },
  { id: 'typed', label: 'Typed', sub: 'Type, cut, repeat · 5s', durationMs: 5000 },
  { id: 'wind', label: 'Gust', sub: 'Wind ripples across · 4s', durationMs: 4000 },
  { id: 'reach', label: 'Reach', sub: 'Stems follow light · 6s', durationMs: 6000 },
  { id: 'scatter', label: 'Scatter', sub: 'Staggered bloom · 6s', durationMs: 6000 },
  { id: 'visit', label: 'Visitor', sub: 'Butterfly visits · 7s', durationMs: 7000 },
  { id: 'drift', label: 'Petal drift', sub: 'Swirling petals · 5s', durationMs: 5000 },
  { id: 'sunbeam', label: 'Sunbeam', sub: 'Golden bloom wave · 5s', durationMs: 5000 },
  { id: 'firefly', label: 'Fireflies', sub: 'Glowing dusk · 6s', durationMs: 6000 },
  { id: 'ripple', label: 'Bloom ripple', sub: 'Radial crest · 5s', durationMs: 5000 },
  { id: 'rain', label: 'Spring rain', sub: 'Shower & dew · 5s', durationMs: 5000 },
];

export const FLOWER_STYLES: Array<{
  id: FlowerStyle;
  label: string;
  desc: string;
  group: 'botanical' | 'doodle';
}> = [
  { id: 'rose', label: 'Rose', desc: 'Velvet spiral', group: 'botanical' },
  { id: 'sakura', label: 'Sakura', desc: 'Japanese petal', group: 'botanical' },
  { id: 'tulip', label: 'Tulip', desc: 'Layered silk', group: 'botanical' },
  { id: 'poppy', label: 'Silk Poppy', desc: 'Crinkled satin', group: 'botanical' },
  { id: 'cosmos', label: 'Cosmos', desc: 'Airy daisy', group: 'botanical' },
  { id: 'peony', label: 'Peony', desc: 'Ruffled bloom', group: 'botanical' },
  { id: 'camellia', label: 'Camellia', desc: 'Porcelain cup', group: 'botanical' },
  { id: 'lotus', label: 'Lotus', desc: 'Sacred crown', group: 'botanical' },
  { id: 'dahlia', label: 'Dahlia', desc: 'Pompon rosette', group: 'botanical' },
  { id: 'doodle', label: 'Ink Rose', desc: 'Sketch spiral', group: 'doodle' },
  { id: 'doodle-daisy', label: 'Sketch Daisy', desc: 'Loose ink', group: 'doodle' },
  { id: 'wildflower', label: 'Wild Mix', desc: 'All 11 flora', group: 'botanical' },
];

const rgbCache = new Map<string, { r: number; g: number; b: number }>();
const rgbaCache = new Map<string, string>();
const mixHexCache = new Map<string, string>();
const luminanceCache = new Map<string, number>();

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const cached = rgbCache.get(hex);
  if (cached) return cached;

  const clean = hex.charCodeAt(0) === 35 ? hex.slice(1) : hex;
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  const num = parseInt(full, 16);
  const rgb = {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
  if (rgbCache.size > 512) rgbCache.clear();
  rgbCache.set(hex, rgb);
  return rgb;
}

export function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

export function mixHex(hexA: string, hexB: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  if (k <= 0.002) return hexA;
  if (k >= 0.998) return hexB;

  const qk = Math.round(k * 200);
  const key = `${hexA}|${hexB}|${qk}`;
  const hit = mixHexCache.get(key);
  if (hit) return hit;

  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const ratio = qk / 200;
  const out = rgbToHex(
    a.r + (b.r - a.r) * ratio,
    a.g + (b.g - a.g) * ratio,
    a.b + (b.b - a.b) * ratio
  );
  if (mixHexCache.size > 1024) mixHexCache.clear();
  mixHexCache.set(key, out);
  return out;
}

export function rgba(hex: string, alpha: number): string {
  const a = Math.max(0, Math.min(1, alpha));
  const qa = Math.round(a * 1000) / 1000;
  const key = `${hex}|${qa}`;
  const hit = rgbaCache.get(key);
  if (hit) return hit;

  const { r, g, b } = hexToRgb(hex);
  const out = `rgba(${r}, ${g}, ${b}, ${qa})`;
  if (rgbaCache.size > 2048) rgbaCache.clear();
  rgbaCache.set(key, out);
  return out;
}

export function relativeLuminance(hex: string): number {
  const cached = luminanceCache.get(hex);
  if (cached !== undefined) return cached;

  const { r, g, b } = hexToRgb(hex);
  const toLinear = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  if (luminanceCache.size > 512) luminanceCache.clear();
  luminanceCache.set(hex, lum);
  return lum;
}

export function interpolatePalette(
  from: GardenPalette,
  to: GardenPalette,
  t: number
): GardenPalette {
  const k = Math.max(0, Math.min(1, t));
  if (k <= 0.002 || from === to) return from;
  if (k >= 0.998) return to;
  return {
    id: `${from.id}->${to.id}`,
    name: to.name,
    bg: mixHex(from.bg, to.bg, k),
    text: mixHex(from.text, to.text, k),
    stem: mixHex(from.stem, to.stem, k),
    vein: mixHex(from.vein, to.vein, k),
    flower: mixHex(from.flower, to.flower, k),
    flowerDeep: mixHex(from.flowerDeep, to.flowerDeep, k),
    line: mixHex(from.line, to.line, k),
  };
}

export function getGlassTheme(palette: GardenPalette): GlassThemeTokens {
  const lum = relativeLuminance(palette.bg);
  const isLightBg = lum > 0.36;
  const tintRim = rgba(mixHex(palette.flower, palette.stem, 0.5), isLightBg ? 0.16 : 0.24);

  if (isLightBg) {
    return {
      isLightBg: true,
      surface: 'rgba(255, 255, 255, 0.34)',
      surfaceHover: 'rgba(255, 255, 255, 0.22)',
      surfaceActive: 'rgba(20, 20, 22, 0.88)',
      border: 'rgba(20, 20, 22, 0.14)',
      borderStrong: 'rgba(20, 20, 22, 0.30)',
      highlight: 'rgba(255, 255, 255, 0.72)',
      edge: 'rgba(20, 20, 22, 0.08)',
      sheenTop: 'rgba(255, 255, 255, 0.28)',
      sheenBottom: 'rgba(255, 255, 255, 0.04)',
      tintRim,
      textPrimary: '#141416',
      textMuted: 'rgba(20, 20, 22, 0.62)',
      sliderTrack: 'rgba(20, 20, 22, 0.16)',
      sliderThumb: '#141416',
      auraOpacityA: 0.13,
      auraOpacityB: 0.09,
    };
  }

  return {
    isLightBg: false,
    surface: 'rgba(255, 255, 255, 0.055)',
    surfaceHover: 'rgba(255, 255, 255, 0.045)',
    surfaceActive: 'rgba(255, 255, 255, 0.90)',
    border: 'rgba(255, 255, 255, 0.15)',
    borderStrong: 'rgba(255, 255, 255, 0.36)',
    highlight: 'rgba(255, 255, 255, 0.24)',
    edge: 'rgba(255, 255, 255, 0.07)',
    sheenTop: 'rgba(255, 255, 255, 0.11)',
    sheenBottom: 'rgba(255, 255, 255, 0.02)',
    tintRim,
    textPrimary: '#FAFAFC',
    textMuted: 'rgba(250, 250, 252, 0.64)',
    sliderTrack: 'rgba(255, 255, 255, 0.18)',
    sliderThumb: '#FFFFFF',
    auraOpacityA: 0.22,
    auraOpacityB: 0.15,
  };
}
