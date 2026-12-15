import {
  DEFAULT_GARDEN_SETTINGS,
  type GardenLetter,
  type GardenSettings,
  type StampedFlower,
  addLetterToGarden,
  addSpaceToGarden,
  createInitialGardenState,
} from './gardenLogic';
import { GlyphContourCache } from './glyphSampler';
import {
  PALETTES,
  getFontOption,
  type FlowerStyle,
  type FontFamilyId,
  type TextRenderStyle,
} from './palettes';
import {
  type ExportFormatId,
  getExportFormatPreset,
} from './exportFormats';

export interface StandaloneHtmlOptions {
  text?: string;
  paletteIndex?: number;
  flowerStyle?: FlowerStyle;
  fontId?: FontFamilyId;
  textStyle?: TextRenderStyle;
  italic?: boolean;
  glow?: number;
  density?: number;
  vinesEnabled?: boolean;
  vineLength?: number;
  boil?: boolean;
  boilStrength?: number;
  formatId?: ExportFormatId;
  /** Optional live active letters snapshot so exported HTML preserves exact stem/flower placements & watering */
  letters?: GardenLetter[];
  /** Optional live double-tap/double-click stamped blooms snapshot */
  stampedFlowers?: StampedFlower[];
  /** Optional source canvas dimensions for mapping stamped flower relative positions */
  sourceWidth?: number;
  sourceHeight?: number;
  /** Optional deterministic seed offset for fallback garden generation (e.g. Poster regrow seed) */
  seedOffset?: number;
}

const r4 = (v: number): number => Math.round(v * 10000) / 10000;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

interface SerializedStem {
  id: number;
  a: { u: number; v: number };
  rx: number;
  ry: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  th: number;
  ly: 'f' | 'b';
  dl: number;
  dr: number;
  hf: 0 | 1;
  fs: number;
  rot: number;
  ph: number;
  sd: number;
  bsd: number;
  vr: string;
  wl: number;
  pid: number | null;
  pat: number;
  lvs: Array<{ t: number; s: number; sz: number; a: number; c: number; dw: 0 | 1 }>;
  tds: Array<{ t: number; s: number; sz: number; tr: number; a: number }>;
  bds: Array<{ t: number; s: number; sl: number; bs: number; a: number }>;
  sfs: Array<{ t: number; s: number; a: number; sz: number; rot: number; vr: string; sd: number; sl: number }>;
}

interface SerializedLetter {
  id: number;
  ch: string;
  stems: SerializedStem[];
}

interface SerializedStamp {
  rx: number;
  ry: number;
  sz: number;
  rot: number;
  vr: string;
  sd: number;
}

function serializeLetters(letters: GardenLetter[]): SerializedLetter[] {
  const active = letters.filter((l) => l.status === 'active');
  return active.map((l, idx) => ({
    id: l.id,
    ch: l.char,
    stems: l.stems
      .filter((s) => !s.cut)
      .map((s, si) => ({
        id: s.id,
        a: { u: r4(s.anchor.u), v: r4(s.anchor.v) },
        rx: r4(s.reachX),
        ry: r4(s.reachY),
        c1x: r4(s.ctrl1X),
        c1y: r4(s.ctrl1Y),
        c2x: r4(s.ctrl2X),
        c2y: r4(s.ctrl2Y),
        th: r4(s.thickness),
        ly: s.layer === 'front' ? 'f' : 'b',
        dl: Math.round(idx * 56 + Math.min(720, Math.max(0, s.growDelay * 0.45)) + si * 28),
        dr: Math.round(Math.max(380, Math.min(980, s.growDuration || 680))),
        hf: s.hasFlower ? 1 : 0,
        fs: r4(s.flowerSize),
        rot: r3(s.flowerRotation),
        ph: r3(s.swayPhase),
        sd: s.petalSeed,
        bsd: s.boilSeed,
        vr: s.flowerVariant,
        wl: r3(s.waterLevel ?? 0),
        pid: s.parentStemId ?? null,
        pat: r3(s.parentAttachT ?? 0.82),
        lvs: s.leaves.map((lf) => ({
          t: r3(lf.t),
          s: lf.side,
          sz: r4(lf.size),
          a: r3(lf.angle),
          c: r3(lf.curve),
          dw: lf.hasDewdrop ? 1 : 0,
        })),
        tds: s.tendrils.map((td) => ({
          t: r3(td.t),
          s: td.side,
          sz: r4(td.size),
          tr: r3(td.turns),
          a: r3(td.angle),
        })),
        bds: s.buds.map((bd) => ({
          t: r3(bd.t),
          s: bd.side,
          sl: r4(bd.stemLen),
          bs: r4(bd.budSize),
          a: r3(bd.angle),
        })),
        sfs: (s.sideFlowers ?? []).map((sf) => ({
          t: r3(sf.t),
          s: sf.side,
          a: r3(sf.angle),
          sz: r4(sf.size),
          rot: r3(sf.rotation),
          vr: sf.variant,
          sd: sf.petalSeed,
          sl: r4(sf.stalkLen),
        })),
      })),
  }));
}

function serializeStamps(
  stamps: StampedFlower[] | undefined,
  sourceLetters: GardenLetter[],
  sourceW: number,
  sourceH: number
): SerializedStamp[] {
  if (!stamps || stamps.length === 0) return [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < sourceLetters.length; i++) {
    const l = sourceLetters[i];
    if (l.status !== 'active' || l.char === ' ') continue;
    if (l.x < minX) minX = l.x;
    if (l.x + l.width > maxX) maxX = l.x + l.width;
    if (l.y < minY) minY = l.y;
    if (l.y > maxY) maxY = l.y;
  }
  const hasCenter = Number.isFinite(minX);
  const cx = hasCenter ? (minX + maxX) * 0.5 : sourceW * 0.5;
  const cy = hasCenter ? (minY + maxY) * 0.5 : sourceH * 0.5;
  const w = Math.max(1, sourceW);
  const h = Math.max(1, sourceH);

  return stamps
    .filter((sf) => sf.status === 'active')
    .map((sf) => ({
      rx: r4((sf.x - cx) / w),
      ry: r4((sf.y - cy) / h),
      sz: r3(sf.size),
      rot: r3(sf.rotation),
      vr: sf.flowerVariant,
      sd: sf.petalSeed,
    }));
}

function buildFallbackLetters(
  text: string,
  settings: GardenSettings,
  seedOffset = 0
): GardenLetter[] {
  let state = createInitialGardenState();
  const cache = new GlyphContourCache();
  try {
    for (const ch of text) {
      if (ch === ' ') {
        state = addSpaceToGarden(state, 0).state;
      } else {
        const anchors = cache.getAnchors(ch, settings.fontId, settings.italic);
        state = addLetterToGarden(state, ch, anchors, 0, settings, seedOffset).state;
      }
    }
    return state.letters;
  } finally {
    cache.dispose();
  }
}

/**
 * Builds a clean, zero-chrome, single-file embeddable HTML widget of the user's current
 * Type Garden composition: exact active garden placements (stems, leaves, buds, tendrils,
 * watered continuation branches, side blossoms, stamped blooms), all 11 faithful botanical
 * flower renderers, silky multi-layered chromatic ambient backdrop, smart multi-line aspect-ratio
 * fitting, line boil motion, and smooth pointer/touch breeze + double-tap blooms with NO sidebar.
 */
export function buildStandaloneHtml(
  paletteIndexOrOptions: number | StandaloneHtmlOptions = 0,
  legacyFlowerStyle: FlowerStyle = 'rose'
): string {
  const opts: StandaloneHtmlOptions =
    typeof paletteIndexOrOptions === 'number'
      ? { paletteIndex: paletteIndexOrOptions, flowerStyle: legacyFlowerStyle }
      : paletteIndexOrOptions;

  const palette = PALETTES[opts.paletteIndex ?? 0] ?? PALETTES[0];
  const flowerStyle: FlowerStyle = opts.flowerStyle ?? 'rose';
  const fontId: FontFamilyId = opts.fontId ?? 'cormorant';
  const fontOpt = getFontOption(fontId);
  const textStyle: TextRenderStyle = opts.textStyle ?? 'solid';
  const italic = Boolean(opts.italic);
  const glow = Math.max(0, Math.min(1.4, opts.glow ?? 0.6));
  const density = Math.max(0.5, Math.min(2.5, opts.density ?? 1.0));
  const vinesEnabled = opts.vinesEnabled ?? true;
  const vineLength = Math.max(0.5, Math.min(2.2, opts.vineLength ?? 1.0));
  const boil = opts.boil ?? true;
  const boilStrength = Math.max(0, Math.min(2.0, opts.boilStrength ?? 0.4));
  const formatId: ExportFormatId = opts.formatId ?? 'canvas';
  const formatPreset = getExportFormatPreset(formatId);
  const rawText = (opts.text ?? 'in bloom').trim() || 'in bloom';

  const resolvedSettings: GardenSettings = {
    ...DEFAULT_GARDEN_SETTINGS,
    flowerStyle,
    fontId,
    textStyle,
    italic,
    glow,
    density,
    vinesEnabled,
    vineLength,
    boil,
    boilStrength,
  };

  const sourceLetters =
    opts.letters && opts.letters.some((l) => l.status === 'active' && l.char !== ' ')
      ? opts.letters
      : buildFallbackLetters(rawText.slice(0, 96), resolvedSettings, opts.seedOffset ?? 0);

  const encodedLetters = serializeLetters(sourceLetters);
  const encodedStamps = serializeStamps(
    opts.stampedFlowers,
    sourceLetters,
    opts.sourceWidth ?? 1280,
    opts.sourceHeight ?? 800
  );

  const safeTitle = rawText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 48);

  const isFramedRatio = formatId !== 'canvas';
  const aspectCss = isFramedRatio
    ? `aspect-ratio: ${formatPreset.aspectW} / ${formatPreset.aspectH}; width: min(100vw, calc(100dvh * ${formatPreset.aspectW} / ${formatPreset.aspectH})); height: min(100dvh, calc(100vw * ${formatPreset.aspectH} / ${formatPreset.aspectW}));`
    : 'width: 100%; height: 100%;';

  const configJson = JSON.stringify({
    text: rawText.slice(0, 96),
    palette,
    flowerStyle,
    fontFamily: fontOpt.family,
    fontWeight: fontOpt.weight,
    italic,
    textStyle,
    glow,
    density,
    vinesEnabled,
    vineLength,
    boil,
    boilStrength,
    formatId,
    letters: encodedLetters,
    stamps: encodedStamps,
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — Type Garden Embed</title>
<!--
  Type Garden Interactive Embed — Format: ${formatPreset.label}
  Pure Botanical Typography + Exact Live Placements + 11 Botanical Flowers + Line Boil + Mouse/Touch Breeze.
  Zero UI chrome, zero text inputs. Drop into an <iframe> or embed #tg-embed directly.
-->
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=${fontOpt.googleSpec}&display=swap" rel="stylesheet" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    overflow: hidden; background: ${palette.bg};
    display: flex; align-items: center; justify-content: center;
    -webkit-user-select: none; user-select: none;
    touch-action: manipulation;
  }
  #tg-embed {
    position: relative; ${aspectCss}
    overflow: hidden; background: ${palette.bg};
  }
  .tg-ambient-wrap {
    position: absolute; inset: 0; overflow: hidden; pointer-events: none;
  }
  #tg-aura-mobile {
    position: absolute; inset: 0; display: none; pointer-events: none;
  }
  .tg-aura {
    position: absolute; border-radius: 9999px; pointer-events: none;
    will-change: transform;
  }
  #tg-aura-a {
    width: 82vmax; height: 82vmax; top: -24vmax; left: -18vmax;
    animation: tgDriftA 18s ease-in-out infinite;
  }
  #tg-aura-b {
    width: 80vmax; height: 80vmax; right: -18vmax; bottom: -24vmax;
    animation: tgDriftB 22s ease-in-out infinite;
  }
  #tg-aura-c {
    width: 74vmax; height: 70vmax; top: 10%; left: 14%;
    animation: tgDriftC 25s ease-in-out infinite;
  }
  #tg-aura-rim {
    position: absolute; inset: 0; pointer-events: none;
  }
  @keyframes tgDriftA {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
    50% { transform: translate3d(5%, 4%, 0) scale(1.07); }
  }
  @keyframes tgDriftB {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1.03); }
    50% { transform: translate3d(-5%, -4%, 0) scale(0.96); }
  }
  @keyframes tgDriftC {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
    50% { transform: translate3d(3%, -3%, 0) scale(1.05); }
  }
  @media (max-width: 639px), (pointer: coarse), (prefers-reduced-motion: reduce) {
    #tg-aura-desktop { display: none; }
    #tg-aura-mobile { display: block; }
  }
  canvas#garden {
    position: absolute; inset: 0; width: 100%; height: 100%; display: block;
  }
</style>
</head>
<body>
<div id="tg-embed" data-format="${formatPreset.id}">
  <div class="tg-ambient-wrap" aria-hidden="true">
    <div id="tg-aura-mobile"></div>
    <div id="tg-aura-desktop">
      <div id="tg-aura-a" class="tg-aura"></div>
      <div id="tg-aura-b" class="tg-aura"></div>
      <div id="tg-aura-c" class="tg-aura"></div>
      <div id="tg-aura-rim"></div>
    </div>
  </div>
  <canvas id="garden"></canvas>
</div>
<script>
(() => {
  const CFG = ${configJson};
  const PAL = CFG.palette;
  const WILD = ['rose', 'sakura', 'doodle', 'doodle-daisy', 'tulip', 'poppy', 'cosmos', 'peony', 'camellia', 'lotus', 'dahlia'];

  const wrap = document.getElementById('tg-embed');
  const cv = document.getElementById('garden');
  const ctx = cv.getContext('2d');
  const auraMobile = document.getElementById('tg-aura-mobile');
  const auraA = document.getElementById('tg-aura-a');
  const auraB = document.getElementById('tg-aura-b');
  const auraC = document.getElementById('tg-aura-c');
  const auraRim = document.getElementById('tg-aura-rim');

  const rgbC = new Map(), rgbaC = new Map(), mixC = new Map();
  function hexRgb(hex) {
    let c = rgbC.get(hex);
    if (c) return c;
    const n = parseInt(hex.replace('#', ''), 16);
    c = { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
    if (rgbC.size < 64) rgbC.set(hex, c);
    return c;
  }
  function rgba(hex, a) {
    const qa = Math.round(Math.max(0, Math.min(1, a)) * 200);
    const k = hex + '|' + qa;
    let out = rgbaC.get(k);
    if (out) return out;
    const c = hexRgb(hex);
    out = 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + (qa / 200).toFixed(3) + ')';
    if (rgbaC.size < 256) rgbaC.set(k, out);
    return out;
  }
  function mixHex(a, b, t) {
    const qt = Math.round(Math.max(0, Math.min(1, t)) * 100);
    const k = a + '|' + b + '|' + qt;
    let out = mixC.get(k);
    if (out) return out;
    const ca = hexRgb(a), cb = hexRgb(b), ft = qt / 100;
    const r = Math.round(ca.r + (cb.r - ca.r) * ft);
    const g = Math.round(ca.g + (cb.g - ca.g) * ft);
    const bl = Math.round(ca.b + (cb.b - ca.b) * ft);
    out = '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
    if (mixC.size < 256) mixC.set(k, out);
    return out;
  }
  function lum(hex) {
    const c = hexRgb(hex);
    return (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
  }
  const isLight = lum(PAL.bg) > 0.36;
  const stemSheen = mixHex(PAL.stem, '#FFFFFF', isLight ? 0.16 : 0.28);
  const stemInkColor = lum(PAL.stem) > 0.22 ? '#0B0B10' : PAL.vein;

  // Silky chromatic ambient lighting matching AmbientBackdrop.tsx (zero harsh mix-blend artifacts or clipped edges)
  const gScale = Math.max(0, Math.min(1.4, CFG.glow));
  if (gScale > 0.01) {
    const bridge = mixHex(PAL.flower, PAL.stem, 0.5);
    const warmMix = mixHex(PAL.flower, PAL.line, 0.36);
    const coolMix = mixHex(PAL.stem, PAL.line, 0.34);
    const harmonicMid = mixHex(warmMix, coolMix, 0.5);

    const p1 = (isLight ? 0.14 : 0.28) * gScale;
    const p2 = (isLight ? 0.13 : 0.25) * gScale;
    const br = (isLight ? 0.09 : 0.18) * gScale;
    const cr = (isLight ? 0.07 : 0.13) * gScale;

    auraA.style.background =
      'radial-gradient(circle at 46% 46%, ' + rgba(PAL.flower, p1) + ' 0%, ' + rgba(warmMix, p1 * 0.56) + ' 26%, ' + rgba(bridge, p1 * 0.22) + ' 52%, transparent 74%)';
    auraB.style.background =
      'radial-gradient(circle at 52% 52%, ' + rgba(PAL.stem, p2) + ' 0%, ' + rgba(coolMix, p2 * 0.54) + ' 28%, ' + rgba(bridge, p2 * 0.22) + ' 54%, transparent 76%)';
    auraC.style.background =
      'radial-gradient(ellipse at 50% 48%, ' + rgba(harmonicMid, br) + ' 0%, ' + rgba(PAL.line, cr) + ' 34%, ' + rgba(bridge, cr * 0.45) + ' 56%, transparent 74%)';
    auraRim.style.backgroundImage = [
      'radial-gradient(circle 44vw at 84% 16%, ' + rgba(warmMix, cr * 0.88) + ' 0%, transparent 72%)',
      'radial-gradient(circle 44vw at 16% 84%, ' + rgba(coolMix, cr * 0.88) + ' 0%, transparent 72%)'
    ].join(', ');
    auraMobile.style.backgroundImage = [
      'radial-gradient(circle 76vw at 16% 16%, ' + rgba(PAL.flower, p1 * 0.95) + ' 0%, ' + rgba(warmMix, p1 * 0.45) + ' 34%, ' + rgba(bridge, p1 * 0.16) + ' 58%, transparent 78%)',
      'radial-gradient(circle 74vw at 86% 84%, ' + rgba(PAL.stem, p2 * 0.95) + ' 0%, ' + rgba(coolMix, p2 * 0.42) + ' 36%, ' + rgba(bridge, p2 * 0.14) + ' 60%, transparent 78%)',
      'radial-gradient(ellipse 84vw 48vh at 50% 48%, ' + rgba(harmonicMid, br * 0.78) + ' 0%, transparent 72%)'
    ].join(', ');
  }

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const easeOutQuart = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
  const easeOutBack = (t) => {
    const c = clamp(t, 0, 1) - 1;
    return 1 + 2.70158 * c * c * c + 1.70158 * c * c;
  };
  const easeBotanicalGrow = (t) => {
    const c = clamp(t, 0, 1);
    if (c <= 0) return 0;
    if (c >= 1) return 1;
    const s = c * c * (3 - 2 * c);
    const oq = 1 - Math.pow(1 - c, 3.6);
    return s * 0.24 + oq * 0.76;
  };
  const easeFluidBloom = (t) => {
    const c = clamp(t, 0, 1);
    if (c <= 0) return 0;
    if (c >= 1) return 1;
    const q = 1 - Math.pow(1 - c, 4.2);
    const f = Math.sin(c * Math.PI * 1.08) * 0.085 * Math.pow(1 - c, 0.85);
    return Math.max(0, q + f);
  };
  const waterStretch = (wl) => (!wl || wl <= 0) ? 0 : Math.min(2.6, Math.log1p(wl * 1.45) * 0.62);

  function boilOff(seed, now, amp) {
    if (!CFG.boil || CFG.boilStrength <= 0.01) return { x: 0, y: 0 };
    const s = clamp(CFG.boilStrength, 0, 2.2);
    const tick = Math.floor(now / Math.max(48, 96 / (0.82 + s * 0.22)));
    const h1 = Math.sin(seed * 12.9898 + tick * 78.233) * 43758.5453;
    const h2 = Math.sin(seed * 39.346 + tick * 19.191) * 28461.1234;
    const ea = amp * s;
    return { x: ((h1 - Math.floor(h1)) - 0.5) * 2 * ea, y: ((h2 - Math.floor(h2)) - 0.5) * 2 * ea };
  }
  function bez(p0, p1, p2, p3, t) {
    const m = 1 - t;
    return {
      x: m*m*m*p0.x + 3*m*m*t*p1.x + 3*m*t*t*p2.x + t*t*t*p3.x,
      y: m*m*m*p0.y + 3*m*m*t*p1.y + 3*m*t*t*p2.y + t*t*t*p3.y
    };
  }
  function bezTan(p0, p1, p2, p3, t) {
    const m = 1 - t;
    return {
      x: 3*m*m*(p1.x-p0.x) + 6*m*t*(p2.x-p1.x) + 3*t*t*(p3.x-p2.x),
      y: 3*m*m*(p1.y-p0.y) + 6*m*t*(p2.y-p1.y) + 3*t*t*(p3.y-p2.y)
    };
  }
  function canvasFont(sz) {
    return (CFG.italic ? 'italic ' : '') + CFG.fontWeight + ' ' + sz + 'px ' + CFG.fontFamily;
  }

  let W = 800, H = 500, DPR = 1, fontSize = 128;
  const letters = CFG.letters.map((l) => ({ ...l, x: 0, y: 0, w: 0 }));
  const stamped = (CFG.stamps || []).map((st) => ({
    x: 0, y: 0, rx: st.rx, ry: st.ry, at: -900, sz: st.sz, rot: st.rot, variant: st.vr, seed: st.sd, fixed: true
  }));
  let motes = [], perches = [];
  let pointer = null, smoothPtr = null, startAt = performance.now();
  let lastTap = { time: 0, x: 0, y: 0 };

  function computeStaticBounds(fs) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    const inc = (x, y, pad) => {
      if (x - pad < minX) minX = x - pad;
      if (x + pad > maxX) maxX = x + pad;
      if (y - pad < minY) minY = y - pad;
      if (y + pad > maxY) maxY = y + pad;
    };
    const rootPts = new Map();
    letters.forEach((l) => {
      if (l.ch === ' ') return;
      inc(l.x, l.y - fs * 0.82, 0);
      inc(l.x + l.w, l.y + fs * 0.16, 0);
      rootPts.clear();
      l.stems.forEach((s) => {
        const vs = (CFG.vinesEnabled ? 1.0 : 0.84) * (1 + waterStretch(s.wl));
        let bx = l.x + s.a.u * l.w, by = l.y + s.a.v * fs;
        if (s.pid != null && rootPts.has(s.pid)) {
          const pp = rootPts.get(s.pid);
          const pt = bez(pp.p0, pp.p1, pp.p2, pp.p3, clamp(s.pat || 0.82, 0.25, 0.98));
          bx = pt.x; by = pt.y;
        }
        const p0 = { x: bx, y: by };
        const p1 = { x: bx + s.c1x * fs * vs, y: by + s.c1y * fs * vs };
        const p2 = { x: bx + s.c2x * fs * vs, y: by + s.c2y * fs * vs };
        const p3 = { x: bx + s.rx * fs * vs, y: by + s.ry * fs * vs };
        rootPts.set(s.id, { p0, p1, p2, p3 });
        [0.35, 0.7, 1.0].forEach((t) => {
          const pt = bez(p0, p1, p2, p3, t);
          inc(pt.x, pt.y, fs * 0.06);
        });
        inc(p3.x, p3.y, s.hf ? s.fs * fs * 1.18 : fs * 0.16);
      });
    });
    return Number.isFinite(minX) ? { minX, maxX, minY, maxY } : { minX: 0, maxX: W, minY: 0, maxY: H };
  }

  // Multi-line smart word-wrapping layout with full botanical visual-bounds centering across any aspect ratio
  function layout() {
    const aspect = W / Math.max(1, H);
    const padX = W * (aspect < 0.72 ? 0.115 : aspect > 1.85 ? 0.085 : 0.105);
    const padY = H * (aspect < 0.72 ? 0.14 : 0.14);
    const usableW = Math.max(160, W - padX * 2);
    const usableH = Math.max(140, H - padY * 2);

    const tokens = [];
    let cur = [];
    letters.forEach((l) => {
      if (l.ch === ' ') {
        if (cur.length) { tokens.push(cur); cur = []; }
        tokens.push([l]);
      } else cur.push(l);
    });
    if (cur.length) tokens.push(cur);

    const measureAt = (sz) => {
      ctx.font = canvasFont(sz);
      const widths = new Map();
      letters.forEach((l) => {
        widths.set(l.id, l.ch === ' ' ? sz * 0.30 : Math.max(sz * 0.18, ctx.measureText(l.ch).width));
      });
      const lines = [[]];
      let lw = 0;
      tokens.forEach((tok) => {
        const tw = tok.reduce((acc, l) => acc + (widths.get(l.id) || 0), 0);
        const isSp = tok.length === 1 && tok[0].ch === ' ';
        if (lines[lines.length - 1].length === 0 && isSp) return;
        if (lines[lines.length - 1].length > 0 && !isSp && lw + tw > usableW) {
          lines.push([...tok]);
          lw = tw;
        } else {
          lines[lines.length - 1].push(...tok);
          lw += tw;
        }
      });
      const lineWidths = lines.map((line) => {
        let end = line.length;
        while (end > 0 && line[end - 1].ch === ' ') end--;
        let s = 0;
        for (let i = 0; i < end; i++) s += widths.get(line[i].id) || 0;
        return s;
      });
      const widest = Math.max(0, ...lineWidths);
      const lh = sz * 1.24;
      return { lines, lineWidths, widths, widest, lh, totalH: lines.length * lh };
    };

    fontSize = clamp(Math.min(usableW * 0.24, usableH * 0.34), 30, 210);
    let m = measureAt(fontSize);
    let guard = 0;
    while ((m.widest > usableW || m.totalH > usableH * 0.68) && fontSize > 22 && guard < 32) {
      const sW = m.widest > usableW ? usableW / m.widest : 1;
      const sH = m.totalH > usableH * 0.68 ? (usableH * 0.68) / m.totalH : 1;
      fontSize = Math.max(22, fontSize * Math.min(sW, sH) * 0.94);
      m = measureAt(fontSize);
      guard++;
    }

    const startY = H * 0.5 - m.totalH * 0.5 + fontSize * 0.84;
    m.lines.forEach((line, li) => {
      let cx = (W - m.lineWidths[li]) * 0.5;
      const by = startY + li * m.lh;
      line.forEach((l) => {
        l.w = m.widths.get(l.id) || fontSize * 0.3;
        l.x = cx; l.y = by; cx += l.w;
      });
    });

    const vb = computeStaticBounds(fontSize);
    const avW = Math.max(120, W * 0.88), avH = Math.max(120, H * 0.88);
    const vW = Math.max(1, vb.maxX - vb.minX), vH = Math.max(1, vb.maxY - vb.minY);
    const ov = Math.min(1, avW / vW, avH / vH);
    if (ov < 0.985) {
      const sc = clamp(ov * 0.97, 0.45, 0.985);
      const ocx = (vb.minX + vb.maxX) * 0.5, ocy = (vb.minY + vb.maxY) * 0.5;
      fontSize = Math.max(22, fontSize * sc);
      letters.forEach((l) => {
        l.x = W * 0.5 + (l.x - ocx) * sc;
        l.y = H * 0.5 + (l.y - ocy) * sc;
        l.w *= sc;
      });
    } else {
      const vcx = (vb.minX + vb.maxX) * 0.5, vcy = (vb.minY + vb.maxY) * 0.5;
      const sx = clamp((W * 0.5 - vcx) * 0.72, -W * 0.08, W * 0.08);
      const sy = clamp((H * 0.5 - vcy) * 0.72, -H * 0.08, H * 0.08);
      letters.forEach((l) => { l.x += sx; l.y += sy; });
    }

    stamped.forEach((st) => {
      if (!st.fixed) return;
      st.x = clamp(W * 0.5 + st.rx * W * 0.92, W * 0.07, W * 0.93);
      st.y = clamp(H * 0.5 + st.ry * H * 0.92, H * 0.07, H * 0.93);
      st.r = clamp(st.sz * clamp(fontSize / 130, 0.72, 1.35), 11, 28);
    });
  }

  function drawGlow(x, y, rad, hex, a) {
    if (a <= 0.006 || rad <= 2) return;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(hex, a));
    g.addColorStop(0.42, rgba(hex, a * 0.36));
    g.addColorStop(1, rgba(hex, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }

  function drawPetalVeins(pr, spread, color, width) {
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pr * 0.14, 0); ctx.lineTo(pr * 0.80, 0);
    ctx.moveTo(pr * 0.18, 0); ctx.quadraticCurveTo(pr * 0.48, -pr * spread * 0.62, pr * 0.74, -pr * spread);
    ctx.moveTo(pr * 0.18, 0); ctx.quadraticCurveTo(pr * 0.48, pr * spread * 0.62, pr * 0.74, pr * spread);
    ctx.stroke();
  }

  // Exact 1-to-1 botanical flower renderers matching canvasRenderer.ts
  function drawFlower(r, variant, seed, glowBoost) {
    const gEff = glowBoost != null ? glowBoost : CFG.glow;
    if (gEff > 0.03 && r > 6) drawGlow(0, 0, r * (2.35 + gEff * 0.58), PAL.flower, (isLight ? 0.15 : 0.40) * gEff);
    const rr = rng(seed);
    const lw = Math.max(0.9, r * 0.046);

    if (variant === 'sakura') {
      const petalSilk = mixHex(PAL.flower, '#FFF5F8', isLight ? 0.24 : 0.40);
      const eyeDeep = mixHex(PAL.flowerDeep, '#9F1239', 0.32);
      const antherGold = mixHex('#FBBF24', PAL.line, 0.32);
      ctx.fillStyle = rgba(PAL.stem, 0.58);
      for (let s = 0; s < 5; s++) {
        ctx.save(); ctx.rotate((s / 5) * Math.PI * 2 + Math.PI / 5);
        const sr = r * 0.44;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sr * 0.55, -sr * 0.24, sr, 0); ctx.quadraticCurveTo(sr * 0.55, sr * 0.24, 0, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      for (let i = 0; i < 5; i++) {
        const pr = r * (0.98 + rr() * 0.08), pw = pr * (0.58 + rr() * 0.05);
        ctx.save(); ctx.rotate((i / 5) * Math.PI * 2 + (rr() - 0.5) * 0.07);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.26, -pw * 0.74, pr * 0.88, -pw * 0.94, pr * 1.02, -pw * 0.20);
        ctx.lineTo(pr * 0.84, 0); ctx.lineTo(pr * 1.02, pw * 0.20);
        ctx.bezierCurveTo(pr * 0.88, pw * 0.94, pr * 0.26, pw * 0.74, 0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? petalSilk : mixHex(petalSilk, PAL.flower, 0.38); ctx.fill();
        ctx.fillStyle = rgba(eyeDeep, 0.42);
        ctx.beginPath(); ctx.ellipse(pr * 0.24, 0, pr * 0.24, pw * 0.26, 0, 0, Math.PI * 2); ctx.fill();
        drawPetalVeins(pr * 0.86, 0.22, rgba(PAL.line, 0.30), Math.max(0.5, r * 0.018));
        ctx.strokeStyle = rgba(PAL.line, 0.84); ctx.lineWidth = lw * 0.92; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = eyeDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(PAL.line, 0.86); ctx.lineWidth = Math.max(0.6, r * 0.022);
      for (let k = 0; k < 14; k++) {
        const ka = (k / 14) * Math.PI * 2 + (rr() - 0.5) * 0.12, kr = r * (0.28 + (k % 2) * 0.07);
        const kx = Math.cos(ka) * kr, ky = Math.sin(ka) * kr;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(kx, ky); ctx.stroke();
        ctx.fillStyle = antherGold; ctx.beginPath(); ctx.arc(kx, ky, Math.max(1.0, r * 0.036), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = PAL.line; ctx.beginPath(); ctx.arc(0, 0, Math.max(1.2, r * 0.055), 0, Math.PI * 2); ctx.fill();
      return;
    }

    if (variant === 'tulip') {
      const h = r * 1.38, w = r * 0.98, silkHi = mixHex(PAL.flower, PAL.line, 0.32), silkRim = mixHex(PAL.flower, '#FFFFFF', 0.48);
      ctx.save(); ctx.rotate(Math.PI * 0.5 + (rr() - 0.5) * 0.14); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, h * 0.44);
        ctx.bezierCurveTo(s * w * 0.42, h * 0.10, s * w * 0.64, -h * 0.66, s * w * 0.24, -h);
        ctx.bezierCurveTo(s * w * 0.04, -h * 0.80, -s * w * 0.08, -h * 0.24, 0, h * 0.44);
        ctx.closePath();
        ctx.fillStyle = mixHex(PAL.flowerDeep, PAL.flower, s === -1 ? 0.28 : 0.42); ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.76); ctx.lineWidth = lw * 0.86; ctx.stroke();
      }
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, h * 0.48);
        ctx.bezierCurveTo(s * w * 1.12, h * 0.34, s * w * 1.18, -h * 0.52, s * w * 0.50, -h * 0.92);
        ctx.bezierCurveTo(s * w * 0.22, -h * 0.68, s * w * 0.04, -h * 0.18, 0, h * 0.48);
        ctx.closePath();
        ctx.fillStyle = s === -1 ? PAL.flower : silkHi; ctx.fill();
        ctx.fillStyle = rgba(silkRim, s === -1 ? 0.20 : 0.28);
        ctx.beginPath(); ctx.ellipse(s * w * 0.54, -h * 0.20, w * 0.16, h * 0.34, s * -0.28, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.88); ctx.lineWidth = lw; ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(0, h * 0.52);
      ctx.bezierCurveTo(-w * 0.72, h * 0.28, -w * 0.60, -h * 0.56, 0, -h * 0.86);
      ctx.bezierCurveTo(w * 0.60, -h * 0.56, w * 0.72, h * 0.28, 0, h * 0.52);
      ctx.closePath(); ctx.fillStyle = PAL.flower; ctx.fill();
      ctx.fillStyle = rgba(PAL.flowerDeep, 0.38); ctx.beginPath(); ctx.ellipse(0, h * 0.26, w * 0.34, h * 0.18, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = rgba(silkRim, 0.28); ctx.beginPath(); ctx.ellipse(-w * 0.10, -h * 0.32, w * 0.14, h * 0.24, -0.16, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.stroke();
      ctx.strokeStyle = rgba(PAL.line, 0.54); ctx.lineWidth = Math.max(0.6, lw * 0.56);
      ctx.beginPath();
      ctx.moveTo(0, h * 0.38); ctx.quadraticCurveTo(w * 0.04, -h * 0.16, 0, -h * 0.70);
      ctx.moveTo(-w * 0.14, h * 0.32); ctx.quadraticCurveTo(-w * 0.32, -h * 0.14, -w * 0.16, -h * 0.54);
      ctx.moveTo(w * 0.14, h * 0.32); ctx.quadraticCurveTo(w * 0.32, -h * 0.14, w * 0.16, -h * 0.54);
      ctx.stroke();
      ctx.fillStyle = PAL.stem;
      ctx.beginPath(); ctx.moveTo(-w * 0.38, h * 0.38); ctx.quadraticCurveTo(-w * 0.16, h * 0.60, 0, h * 0.65); ctx.quadraticCurveTo(w * 0.16, h * 0.60, w * 0.38, h * 0.38); ctx.quadraticCurveTo(0, h * 0.48, -w * 0.38, h * 0.38); ctx.closePath(); ctx.fill();
      ctx.restore();
      return;
    }

    if (variant === 'poppy') {
      const silkRim = mixHex(PAL.flower, '#FFFFFF', 0.38), blotch = mixHex(PAL.flowerDeep, '#140C10', 0.52);
      for (let i = 0; i < 5; i++) {
        const pr = r * (0.96 + rr() * 0.14), pw = pr * (0.76 + rr() * 0.10);
        ctx.save(); ctx.rotate((i / 5) * Math.PI * 2 + (rr() - 0.5) * 0.16);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.24, -pw * 0.78, pr * 0.74, -pw * 1.02, pr * 0.94, -pw * 0.42);
        ctx.quadraticCurveTo(pr * 1.06, -pw * 0.18, pr * 0.96, 0);
        ctx.quadraticCurveTo(pr * 1.06, pw * 0.18, pr * 0.94, pw * 0.42);
        ctx.bezierCurveTo(pr * 0.74, pw * 1.02, pr * 0.24, pw * 0.78, 0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? PAL.flower : mixHex(PAL.flower, silkRim, 0.16); ctx.fill();
        ctx.fillStyle = rgba(blotch, 0.48); ctx.beginPath(); ctx.ellipse(pr * 0.26, 0, pr * 0.20, pw * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = rgba(silkRim, 0.22); ctx.beginPath(); ctx.ellipse(pr * 0.74, -pw * 0.18, pr * 0.16, pw * 0.28, -0.25, 0, Math.PI * 2); ctx.fill();
        drawPetalVeins(pr * 0.92, 0.30, rgba(PAL.line, 0.32), Math.max(0.55, r * 0.02));
        ctx.strokeStyle = rgba(PAL.line, 0.82); ctx.lineWidth = lw * 0.95; ctx.stroke();
        ctx.restore();
      }
      ctx.lineWidth = Math.max(0.75, r * 0.026);
      for (let s = 0; s < 14; s++) {
        const sa = (s / 14) * Math.PI * 2 + 0.12, sr = r * (0.28 + (s % 2) * 0.06);
        const ex = Math.cos(sa) * sr, ey = Math.sin(sa) * sr;
        ctx.strokeStyle = rgba(blotch, 0.85); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.fillStyle = PAL.line; ctx.beginPath(); ctx.arc(ex, ey, Math.max(1.0, r * 0.032), 0, Math.PI * 2); ctx.fill();
      }
      const podR = r * 0.17;
      ctx.fillStyle = mixHex(PAL.stem, '#1B2E22', 0.26); ctx.beginPath(); ctx.arc(0, 0, podR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = Math.max(0.8, lw * 0.78); ctx.stroke();
      ctx.strokeStyle = rgba(PAL.line, 0.76); ctx.lineWidth = Math.max(0.65, r * 0.022);
      ctx.beginPath();
      for (let k = 0; k < 6; k++) { const ka = (k / 6) * Math.PI * 2; ctx.moveTo(0, 0); ctx.lineTo(Math.cos(ka) * podR * 0.78, Math.sin(ka) * podR * 0.78); }
      ctx.stroke();
      return;
    }

    if (variant === 'lotus') {
      const porcelain = mixHex(PAL.flower, PAL.line, 0.38), tipGlow = mixHex(PAL.flower, '#FFFFFF', 0.52), goldPod = mixHex('#F5C84B', PAL.line, 0.32);
      ctx.fillStyle = rgba(PAL.stem, 0.72);
      for (let s = 0; s < 6; s++) {
        const sr = r * 0.88; ctx.save(); ctx.rotate((s / 6) * Math.PI * 2 + Math.PI / 6);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(sr * 0.42, -sr * 0.22, sr * 0.78, -sr * 0.14, sr, 0); ctx.bezierCurveTo(sr * 0.78, sr * 0.14, sr * 0.42, sr * 0.22, 0, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      [[8, 1.15, 0.42, 0, PAL.flower, PAL.flowerDeep, porcelain], [8, 0.90, 0.40, Math.PI / 8, porcelain, PAL.flower, tipGlow], [6, 0.62, 0.38, 0.22, tipGlow, PAL.flower, '#FFFFFF']].forEach(([cnt, sc, pwF, rot, fill, cup, tip], t) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc * (0.95 + rr() * 0.08), pw = pr * pwF;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot + (rr() - 0.5) * 0.05);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.24, -pw * 0.98, pr * 0.74, -pw * 0.82, pr * 1.04, 0);
          ctx.bezierCurveTo(pr * 0.74, pw * 0.82, pr * 0.24, pw * 0.98, 0, 0);
          ctx.closePath();
          ctx.fillStyle = fill; ctx.fill();
          ctx.fillStyle = rgba(cup, 0.38); ctx.beginPath(); ctx.ellipse(pr * 0.28, 0, pr * 0.28, pw * 0.40, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = rgba(tip, 0.34); ctx.beginPath(); ctx.ellipse(pr * 0.74, 0, pr * 0.20, pw * 0.22, 0, 0, Math.PI * 2); ctx.fill();
          if (t <= 1 && r > 11) {
            ctx.strokeStyle = rgba(PAL.line, t === 0 ? 0.44 : 0.32); ctx.lineWidth = Math.max(0.5, r * 0.018);
            ctx.beginPath(); ctx.moveTo(pr * 0.10, 0); ctx.lineTo(pr * 0.94, 0);
            ctx.moveTo(pr * 0.16, 0); ctx.quadraticCurveTo(pr * 0.52, -pw * 0.44, pr * 0.84, -pw * 0.12);
            ctx.moveTo(pr * 0.16, 0); ctx.quadraticCurveTo(pr * 0.52, pw * 0.44, pr * 0.84, pw * 0.12); ctx.stroke();
          }
          ctx.strokeStyle = rgba(PAL.line, 0.88); ctx.lineWidth = lw * (1 - t * 0.15); ctx.stroke();
          ctx.restore();
        }
      });
      ctx.strokeStyle = rgba(goldPod, 0.85); ctx.lineWidth = Math.max(0.6, r * 0.022);
      for (let k = 0; k < 16; k++) {
        const ka = (k / 16) * Math.PI * 2, r0 = r * 0.15, r1 = r * 0.33 * (0.86 + (k % 2) * 0.18);
        ctx.beginPath(); ctx.moveTo(Math.cos(ka) * r0, Math.sin(ka) * r0); ctx.lineTo(Math.cos(ka) * r1, Math.sin(ka) * r1); ctx.stroke();
        ctx.fillStyle = k % 2 === 0 ? goldPod : PAL.line; ctx.beginPath(); ctx.arc(Math.cos(ka) * r1, Math.sin(ka) * r1, Math.max(1.0, r * 0.032), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = goldPod; ctx.beginPath(); ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(PAL.flowerDeep, 0.7); ctx.lineWidth = Math.max(0.7, r * 0.025); ctx.stroke();
      ctx.fillStyle = PAL.flowerDeep;
      for (let k = 0; k < 6; k++) { const ka = (k / 6) * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(ka) * r * 0.085, Math.sin(ka) * r * 0.085, Math.max(0.9, r * 0.024), 0, Math.PI * 2); ctx.fill(); }
      return;
    }

    if (variant === 'dahlia') {
      const midTint = mixHex(PAL.flower, PAL.line, 0.22), innerTint = mixHex(PAL.flower, PAL.line, 0.40), coreTint = mixHex(PAL.flower, '#FFFFFF', 0.28);
      [[16, 1.10, 0.24, 0, PAL.flower, PAL.flowerDeep], [14, 0.87, 0.26, Math.PI / 14, midTint, PAL.flowerDeep], [12, 0.64, 0.28, 0.26, innerTint, PAL.flower], [8, 0.41, 0.31, 0.54, coreTint, PAL.flowerDeep]].forEach(([cnt, sc, pwF, rot, fill, shadow], t) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc * (0.95 + rr() * 0.07), pw = pr * pwF;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot + (rr() - 0.5) * 0.035);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.30, -pw * 0.42, pr * 0.78, -pw * 1.18, pr * 0.96, -pw * 0.22);
          ctx.quadraticCurveTo(pr * 1.07, 0, pr * 0.96, pw * 0.22);
          ctx.bezierCurveTo(pr * 0.78, pw * 1.18, pr * 0.30, pw * 0.42, 0, 0);
          ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
          ctx.fillStyle = rgba(shadow, 0.42); ctx.beginPath(); ctx.ellipse(pr * 0.46, 0, pr * 0.30, pw * 0.34, 0, 0, Math.PI * 2); ctx.fill();
          if (t <= 2) {
            ctx.strokeStyle = rgba('#FFFFFF', 0.26); ctx.lineWidth = Math.max(0.45, r * 0.016);
            ctx.beginPath(); ctx.moveTo(pr * 0.34, -pw * 0.38); ctx.quadraticCurveTo(pr * 0.72, -pw * 0.62, pr * 0.96, -pw * 0.06); ctx.stroke();
          }
          ctx.strokeStyle = rgba(PAL.line, 0.80 - t * 0.07); ctx.lineWidth = Math.max(0.75, r * 0.036) * (1 - t * 0.11); ctx.stroke();
          ctx.restore();
        }
      });
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = mixHex(PAL.line, '#F5CE62', 0.42); ctx.lineWidth = Math.max(0.85, r * 0.036);
      ctx.beginPath();
      for (let i = 0; i <= 20; i++) { const f = i / 20, th = f * Math.PI * 3.6, sr = r * 0.16 * f; if (i === 0) ctx.moveTo(0, 0); else ctx.lineTo(Math.cos(th) * sr, Math.sin(th) * sr); }
      ctx.stroke();
      return;
    }

    if (variant === 'cosmos') {
      for (let i = 0; i < 8; i++) {
        const pr = r * (0.94 + rr() * 0.16), pw = pr * (0.31 + rr() * 0.06);
        ctx.save(); ctx.rotate((i / 8) * Math.PI * 2 + (rr() - 0.5) * 0.12);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.28, -pw * 0.62, pr * 0.76, -pw * 1.15, pr * 0.98, -pw * 0.42);
        ctx.quadraticCurveTo(pr * 0.90, -pw * 0.12, pr * 1.02, 0);
        ctx.quadraticCurveTo(pr * 0.90, pw * 0.12, pr * 0.98, pw * 0.42);
        ctx.bezierCurveTo(pr * 0.76, pw * 1.15, pr * 0.28, pw * 0.62, 0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? PAL.flower : mixHex(PAL.flower, PAL.line, 0.14); ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.86); ctx.lineWidth = lw; ctx.stroke();
        ctx.strokeStyle = rgba(PAL.line, 0.52); ctx.lineWidth = Math.max(0.6, lw * 0.62);
        ctx.beginPath(); ctx.moveTo(pr * 0.24, 0); ctx.lineTo(pr * 0.76, 0);
        ctx.moveTo(pr * 0.30, -pw * 0.18); ctx.lineTo(pr * 0.66, -pw * 0.32);
        ctx.moveTo(pr * 0.30, pw * 0.18); ctx.lineTo(pr * 0.66, pw * 0.32); ctx.stroke();
        ctx.restore();
      }
      const coreR = r * 0.26;
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, coreR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.stroke();
      ctx.fillStyle = PAL.line;
      for (let d = 0; d < 9; d++) {
        const da = (d / 9) * Math.PI * 2 + 0.3, dr = coreR * (d === 0 ? 0 : 0.56);
        ctx.beginPath(); ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, Math.max(1.0, r * 0.036), 0, Math.PI * 2); ctx.fill();
      }
      return;
    }

    if (variant === 'doodle-daisy') {
      const cnt = 9 + (seed % 3);
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 0; i < cnt; i++) {
        const pr = r * (0.90 + rr() * 0.22), pw = pr * (0.24 + rr() * 0.06);
        ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + (rr() - 0.5) * 0.18);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.30, -pw * 0.92, pr * 0.88, -pw * 0.88, pr, -pw * 0.05);
        ctx.quadraticCurveTo(pr * 1.07, pw * 0.04, pr * 0.98, pw * 0.14);
        ctx.bezierCurveTo(pr * 0.84, pw * 0.92, pr * 0.28, pw * 0.86, 0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? PAL.flower : mixHex(PAL.flower, PAL.line, 0.12); ctx.fill();
        ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 1.05; ctx.stroke();
        ctx.strokeStyle = rgba(PAL.line, 0.58); ctx.lineWidth = Math.max(0.65, lw * 0.65);
        ctx.beginPath(); ctx.moveTo(pr * 0.36, -pw * 0.56); ctx.quadraticCurveTo(pr * 0.94, -pw * 0.36, pr * 0.92, pw * 0.24);
        ctx.moveTo(pr * 0.28, 0); ctx.lineTo(pr * 0.66, (rr() - 0.5) * pw * 0.3); ctx.stroke();
        ctx.restore();
      }
      const coreR = r * 0.29;
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, coreR, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 1.1; ctx.stroke();
      ctx.lineWidth = Math.max(0.65, lw * 0.65);
      ctx.beginPath();
      for (let h = -1; h <= 1; h++) {
        const off = h * coreR * 0.42;
        ctx.moveTo(-coreR * 0.58, off - coreR * 0.18); ctx.lineTo(coreR * 0.58, off + coreR * 0.18);
        ctx.moveTo(off - coreR * 0.18, -coreR * 0.58); ctx.lineTo(off + coreR * 0.18, coreR * 0.58);
      }
      ctx.stroke();
      return;
    }

    if (variant === 'doodle') {
      const cnt = 5 + (seed % 2), dlw = Math.max(1.05, r * 0.056);
      for (let i = 0; i < cnt; i++) {
        const pr = r * (0.86 + rr() * 0.24), pw = pr * (0.62 + rr() * 0.14);
        ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + (rr() - 0.5) * 0.24);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.34, -pw * 0.85, pr * 0.98, -pw * 0.72, pr * 1.02, -pw * 0.06);
        ctx.quadraticCurveTo(pr * 1.12, pw * 0.05, pr * 0.96, pw * 0.16);
        ctx.bezierCurveTo(pr * 0.92, pw * 0.78, pr * 0.34, pw * 0.82, 0, 0);
        ctx.closePath(); ctx.fillStyle = PAL.flower; ctx.fill(); ctx.restore();
      }
      ctx.fillStyle = rgba(PAL.flowerDeep, 0.28); ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = dlw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 0; i < cnt; i++) {
        const pr = r * (0.78 + rr() * 0.18);
        ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + (rr() - 0.5) * 0.18);
        ctx.beginPath(); ctx.moveTo(pr * 0.38, -pr * 0.34);
        ctx.quadraticCurveTo(pr * 0.98, -pr * 0.18, pr * 0.88, pr * 0.18);
        ctx.quadraticCurveTo(pr * 0.72, pr * 0.40, pr * 0.36, pr * 0.30); ctx.stroke();
        ctx.lineWidth = Math.max(0.75, dlw * 0.7);
        ctx.beginPath(); ctx.moveTo(pr * 0.22, 0); ctx.quadraticCurveTo(pr * 0.46, -pr * 0.08, pr * 0.64, -pr * 0.02); ctx.stroke();
        ctx.lineWidth = dlw; ctx.restore();
      }
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const f = i / 28, th = f * 2.1 * Math.PI * 2 + 0.5, sr = r * 0.34 * f * (1 + Math.sin(th * 3) * 0.14);
        if (i === 0) ctx.moveTo(0, 0); else ctx.lineTo(Math.cos(th) * sr, Math.sin(th) * sr);
      }
      ctx.stroke();
      return;
    }

    if (variant === 'camellia') {
      const silkBlush = mixHex(PAL.flower, '#FFF5F7', isLight ? 0.22 : 0.36), goldHeart = mixHex('#F5C84B', PAL.line, 0.34);
      [[7, 1.04, 0, PAL.flower, PAL.flowerDeep], [7, 0.78, Math.PI / 7, mixHex(PAL.flower, silkBlush, 0.48), PAL.flowerDeep], [6, 0.52, 0.24, silkBlush, PAL.flower], [5, 0.30, 0.58, mixHex(PAL.flowerDeep, PAL.flower, 0.42), PAL.flowerDeep]].forEach(([cnt, sc, rot, fill, cup], t) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot + (rr() - 0.5) * 0.05);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.42, -pr * 0.56, pr * 1.05, -pr * 0.46, pr * 0.96, -pr * 0.06);
          ctx.lineTo(pr * 0.88, 0); ctx.lineTo(pr * 0.96, pr * 0.06);
          ctx.bezierCurveTo(pr * 1.05, pr * 0.46, pr * 0.42, pr * 0.56, 0, 0);
          ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
          ctx.fillStyle = rgba(cup, 0.28); ctx.beginPath(); ctx.ellipse(pr * 0.28, 0, pr * 0.24, pr * 0.24, 0, 0, Math.PI * 2); ctx.fill();
          if (t <= 1) drawPetalVeins(pr * 0.92, 0.18, rgba(PAL.line, 0.24), Math.max(0.55, r * 0.02));
          ctx.strokeStyle = rgba(PAL.line, 0.84 - t * 0.08); ctx.lineWidth = lw * (1 - t * 0.12); ctx.stroke();
          ctx.restore();
        }
      });
      ctx.fillStyle = rgba(goldHeart, 0.86);
      for (let k = 0; k < 8; k++) { const ka = (k / 8) * Math.PI * 2; ctx.beginPath(); ctx.arc(Math.cos(ka) * r * 0.12, Math.sin(ka) * r * 0.12, Math.max(0.95, r * 0.036), 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = PAL.line; ctx.beginPath(); ctx.arc(0, 0, r * 0.075, 0, Math.PI * 2); ctx.fill();
      return;
    }

    if (variant === 'peony') {
      const blushLight = mixHex(PAL.flower, PAL.line, 0.30), blushSoft = mixHex(PAL.flower, PAL.line, 0.48), goldHeart = mixHex('#F6CC5B', PAL.line, 0.36);
      ctx.fillStyle = rgba(PAL.stem, 0.64);
      for (let s = 0; s < 5; s++) {
        const sr = r * 0.86; ctx.save(); ctx.rotate((s / 5) * Math.PI * 2 + 0.4);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(sr * 0.62, -sr * 0.14, sr, 0); ctx.quadraticCurveTo(sr * 0.62, sr * 0.14, 0, 0); ctx.closePath(); ctx.fill(); ctx.restore();
      }
      [[6, 1.08, 0.68, PAL.flower, PAL.flowerDeep, 0], [6, 0.80, 0.62, blushLight, PAL.flower, 0.48], [5, 0.52, 0.56, blushSoft, PAL.flowerDeep, 0.24]].forEach(([cnt, sc, wf, fill, shadow, rot], l) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc * (0.91 + rr() * 0.15), pw = pr * wf, ruffle = (rr() - 0.5) * pw * 0.16;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot + (rr() - 0.5) * 0.22);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.26, -pw * 0.86, pr * 0.78, -pw * 0.96, pr * 0.92, -pw * 0.42);
          ctx.quadraticCurveTo(pr * 1.08, -pw * 0.18 + ruffle, pr * 0.94, 0);
          ctx.quadraticCurveTo(pr * 1.08, pw * 0.18 - ruffle, pr * 0.92, pw * 0.42);
          ctx.bezierCurveTo(pr * 0.78, pw * 0.96, pr * 0.26, pw * 0.86, 0, 0);
          ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
          if (l <= 1) { ctx.fillStyle = rgba(shadow, 0.34); ctx.beginPath(); ctx.ellipse(pr * 0.28, 0, pr * 0.28, pw * 0.38, 0, 0, Math.PI * 2); ctx.fill(); }
          if (l === 0 && r > 12) drawPetalVeins(pr * 0.86, 0.22, rgba(PAL.line, 0.28), Math.max(0.5, r * 0.018));
          ctx.strokeStyle = rgba(PAL.line, 0.86 - l * 0.08); ctx.lineWidth = lw * (1 - l * 0.10); ctx.stroke();
          ctx.restore();
        }
      });
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(goldHeart, 0.82); ctx.lineWidth = Math.max(0.6, r * 0.024);
      for (let d = 0; d < 14; d++) {
        const da = (d / 14) * Math.PI * 2 + (rr() - 0.5) * 0.18, dr = r * (0.14 + rr() * 0.15);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(da) * dr, Math.sin(da) * dr); ctx.stroke();
        ctx.fillStyle = d % 2 === 0 ? goldHeart : PAL.line; ctx.beginPath(); ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, Math.max(1.0, r * 0.044), 0, Math.PI * 2); ctx.fill();
      }
      return;
    }

    // Sculpted Rose (5 calyx sepals + multi-lobe asymmetric scalloped cloud + velvet cups + inner calligraphy + wave arcs)
    ctx.fillStyle = PAL.stem;
    for (let s = 0; s < 5; s++) {
      const sr = r * (0.86 + rr() * 0.14);
      ctx.save(); ctx.rotate((s / 5) * Math.PI * 2 + 0.35 + (rr() - 0.5) * 0.20);
      ctx.beginPath(); ctx.moveTo(sr * 0.42, -sr * 0.085); ctx.quadraticCurveTo(sr * 0.78, -sr * 0.095, sr * 1.02, sr * 0.03); ctx.quadraticCurveTo(sr * 0.76, sr * 0.095, sr * 0.42, sr * 0.085); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    const lobeCount = 6, squashY = 0.86 + rr() * 0.14, lobeR = [], lobeA = [];
    for (let i = 0; i < lobeCount; i++) {
      lobeA.push((i / lobeCount) * Math.PI * 2 + (rr() - 0.5) * 0.24);
      lobeR.push(r * (0.86 + rr() * 0.24));
    }
    ctx.save(); ctx.scale(1.06, squashY);
    ctx.beginPath();
    for (let i = 0; i < lobeCount; i++) {
      const a0 = lobeA[i], a1 = lobeA[(i + 1) % lobeCount] + (i === lobeCount - 1 ? Math.PI * 2 : 0);
      const r0 = lobeR[i], r1 = lobeR[(i + 1) % lobeCount];
      const valleyR = Math.min(r0, r1) * (0.72 + rr() * 0.08), crestR = Math.max(r0, r1) * (1.06 + rr() * 0.08);
      const sx = Math.cos(a0) * valleyR, sy = Math.sin(a0) * valleyR;
      const c1x = Math.cos(a0 + (a1 - a0) * 0.26) * crestR, c1y = Math.sin(a0 + (a1 - a0) * 0.26) * crestR;
      const c2x = Math.cos(a0 + (a1 - a0) * 0.74) * crestR, c2y = Math.sin(a0 + (a1 - a0) * 0.74) * crestR;
      const ex = Math.cos(a1) * valleyR, ey = Math.sin(a1) * valleyR;
      if (i === 0) ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
    }
    ctx.closePath(); ctx.fillStyle = PAL.flower; ctx.fill();
    ctx.fillStyle = rgba(PAL.flowerDeep, 0.34); ctx.beginPath(); ctx.ellipse(0, r * 0.14, r * 0.64, r * 0.46, 0.18, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba(PAL.flower, 0.66); ctx.beginPath(); ctx.ellipse(0, -r * 0.04, r * 0.52, r * 0.42, -0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba(mixHex(PAL.flower, '#FFFFFF', 0.48), 0.26); ctx.beginPath(); ctx.ellipse(-r * 0.20, -r * 0.46, r * 0.38, r * 0.16, -0.24, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = rgba(PAL.flowerDeep, 0.28); ctx.beginPath(); ctx.arc(0, -r * 0.04, r * 0.33, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = rgba(PAL.flowerDeep, 0.36); ctx.lineWidth = Math.max(0.7, r * 0.03); ctx.stroke();

    const rlw = Math.max(1.0, r * 0.056);
    ctx.strokeStyle = PAL.line; ctx.lineWidth = rlw; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= 38; i++) {
      const f = i / 38, th = f * 2.45 * Math.PI * 2 + 0.4, wb = 1 + Math.sin(th * 2.5 + seed) * 0.11;
      const x = Math.cos(th) * r * 0.46 * f * wb, y = -r * 0.08 + Math.sin(th) * r * 0.36 * f * wb;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.lineWidth = Math.max(0.85, rlw * 0.88);
    [[0.62, 0.32, 2.45, 3], [0.78, 2.35, 1.75, 2]].forEach(([rf, sA, spA, sc]) => {
      ctx.beginPath();
      for (let i = 0; i <= 22; i++) {
        const f = i / 22, th = sA + f * spA, rrA = r * rf + Math.sin(f * Math.PI * sc) * r * 0.075;
        const x = Math.cos(th) * rrA, y = Math.sin(th) * rrA * 0.88;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  function paintEmbedLeaf(x, y, ang, len, curve, variant, dew) {
    if (len < 2.2) return;
    const bendY = curve * len * 0.42;
    const rimStroke = rgba(PAL.vein, 0.54);
    const veinStroke = rgba(PAL.vein, 0.90);
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang);

    if (variant === 'lotus') {
      const pr = len * 0.56, cx = len * 0.52, cy = bendY * 0.32;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, pr, 0.24, Math.PI * 2 - 0.24); ctx.closePath();
      ctx.fillStyle = PAL.stem; ctx.fill();
      ctx.strokeStyle = rimStroke; ctx.lineWidth = Math.max(0.7, len * 0.032); ctx.stroke();
      if (CFG.vinesEnabled) {
        ctx.strokeStyle = veinStroke; ctx.lineWidth = Math.max(0.6, len * 0.028);
        for (let k = -2; k <= 2; k++) { const a = k * 0.52; ctx.beginPath(); ctx.moveTo(cx - pr * 0.18, cy); ctx.lineTo(cx + Math.cos(a) * pr * 0.82, cy + Math.sin(a) * pr * 0.82); ctx.stroke(); }
      }
      ctx.restore(); return;
    }

    if (variant === 'tulip') {
      const l = len * 1.38, w = len * 0.26;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(l * 0.24, -w * 1.05 + bendY * 0.3, l * 0.72, -w * 0.62 + bendY * 0.9, l, bendY * 0.85);
      ctx.bezierCurveTo(l * 0.70, w * 0.52 + bendY * 0.9, l * 0.24, w * 0.95 + bendY * 0.3, 0, 0);
      ctx.closePath(); ctx.fillStyle = PAL.stem; ctx.fill();
      ctx.strokeStyle = rimStroke; ctx.lineWidth = Math.max(0.65, len * 0.028); ctx.stroke();
      if (CFG.vinesEnabled) {
        ctx.strokeStyle = veinStroke; ctx.lineWidth = Math.max(0.6, len * 0.028);
        [-0.42, 0, 0.42].forEach((off) => {
          ctx.beginPath(); ctx.moveTo(l * 0.06, w * off * 0.3); ctx.quadraticCurveTo(l * 0.52, w * off * 0.56 + bendY * 0.58, l * 0.90, bendY * 0.80); ctx.stroke();
        });
      }
      ctx.restore(); return;
    }

    if (variant === 'poppy') {
      const l = len * 1.18, w = len * 0.46;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(l * 0.22, -w * 0.62); ctx.lineTo(l * 0.30, -w * 0.24);
      ctx.lineTo(l * 0.52, -w * 0.86 + bendY * 0.35); ctx.lineTo(l * 0.60, -w * 0.32 + bendY * 0.45);
      ctx.lineTo(l * 0.80, -w * 0.62 + bendY * 0.65); ctx.lineTo(l * 0.84, -w * 0.22 + bendY * 0.72);
      ctx.lineTo(l, bendY * 0.78);
      ctx.lineTo(l * 0.84, w * 0.22 + bendY * 0.72); ctx.lineTo(l * 0.80, w * 0.62 + bendY * 0.65);
      ctx.lineTo(l * 0.60, w * 0.32 + bendY * 0.45); ctx.lineTo(l * 0.52, w * 0.86 + bendY * 0.35);
      ctx.lineTo(l * 0.30, w * 0.24); ctx.lineTo(l * 0.22, w * 0.62); ctx.closePath();
      ctx.fillStyle = PAL.stem; ctx.fill();
      ctx.strokeStyle = rimStroke; ctx.lineWidth = Math.max(0.65, len * 0.03); ctx.lineJoin = 'round'; ctx.stroke();
      if (CFG.vinesEnabled) {
        ctx.beginPath(); ctx.moveTo(l * 0.04, 0); ctx.quadraticCurveTo(l * 0.5, bendY * 0.48, l * 0.92, bendY * 0.76);
        ctx.strokeStyle = veinStroke; ctx.lineWidth = Math.max(0.75, len * 0.04); ctx.stroke();
      }
      ctx.restore(); return;
    }

    if (variant === 'peony') {
      const lobe = (rot, sc) => {
        const l = len * sc, w = l * 0.40;
        ctx.save(); ctx.rotate(rot);
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(l * 0.28, -w, l * 0.74, -w * 0.68, l, 0); ctx.bezierCurveTo(l * 0.74, w * 0.68, l * 0.28, w, 0, 0); ctx.closePath();
        ctx.fillStyle = PAL.stem; ctx.fill(); ctx.strokeStyle = rimStroke; ctx.lineWidth = Math.max(0.65, len * 0.028); ctx.stroke();
        if (CFG.vinesEnabled) {
          ctx.beginPath(); ctx.moveTo(l * 0.06, 0); ctx.lineTo(l * 0.86, 0); ctx.strokeStyle = veinStroke; ctx.lineWidth = Math.max(0.65, len * 0.034); ctx.stroke();
        }
        ctx.restore();
      };
      lobe(-0.56, 0.72); lobe(0.56, 0.72); lobe(0, 1.04);
      ctx.restore(); return;
    }

    if (variant === 'doodle' || variant === 'doodle-daisy') {
      const isDaisy = variant === 'doodle-daisy', w = len * (isDaisy ? 0.50 : 0.44);
      ctx.beginPath(); ctx.moveTo(0, 0);
      if (isDaisy) {
        ctx.bezierCurveTo(len * 0.24, -w * 0.76 + bendY * 0.3, len * 0.68, -w * 1.08 + bendY * 0.8, len * 0.96, bendY * 0.70);
        ctx.quadraticCurveTo(len * 1.04, bendY * 0.74, len * 0.96, bendY * 0.78);
        ctx.bezierCurveTo(len * 0.68, w * 1.08 + bendY * 0.8, len * 0.24, w * 0.76 + bendY * 0.3, 0, 0);
      } else {
        ctx.bezierCurveTo(len * 0.30, -w * 1.02 + bendY * 0.45, len * 0.74, -w * 0.56 + bendY * 0.9, len, bendY * 0.74);
        ctx.bezierCurveTo(len * 0.72, w * 0.62 + bendY * 0.9, len * 0.30, w * 0.90 + bendY * 0.4, 0, 0);
      }
      ctx.closePath(); ctx.fillStyle = PAL.stem; ctx.fill();
      ctx.beginPath(); ctx.moveTo(len * 0.14, bendY * 0.08); ctx.quadraticCurveTo(len * 0.52, bendY * 0.54, len * 0.86, bendY * 0.70);
      ctx.strokeStyle = rgba(stemInkColor, 0.86); ctx.lineWidth = Math.max(1.15, len * 0.068); ctx.lineCap = 'round'; ctx.stroke();
      if (CFG.vinesEnabled && len > 10) {
        ctx.lineWidth = Math.max(0.78, len * 0.038); ctx.strokeStyle = rgba(stemInkColor, 0.72);
        ctx.beginPath();
        ctx.moveTo(len * 0.36, bendY * 0.28); ctx.lineTo(len * 0.54, bendY * 0.36 - w * 0.42);
        ctx.moveTo(len * 0.44, bendY * 0.36); ctx.lineTo(len * 0.62, bendY * 0.46 + w * 0.40);
        ctx.stroke();
      }
      ctx.restore(); return;
    }

    const wf = variant === 'camellia' ? 0.54 : variant === 'dahlia' ? 0.38 : variant === 'sakura' ? 0.45 : 0.48;
    const w = len * wf;
    if (variant === 'rose' || variant === 'dahlia') {
      const teeth = variant === 'rose' ? 4 : 3, ns = variant === 'rose' ? 0.82 : 0.74;
      ctx.beginPath(); ctx.moveTo(0, 0);
      for (let i = 1; i <= teeth; i++) {
        const f0 = (i - 0.55) / (teeth + 0.5), f1 = i / (teeth + 0.45);
        ctx.lineTo(len * f0, -w * Math.sin(f0 * Math.PI) * 1.06 + bendY * f0 * 0.78);
        ctx.lineTo(len * f1, -w * Math.sin(f1 * Math.PI) * ns + bendY * f1 * 0.78);
      }
      ctx.lineTo(len, bendY * 0.75);
      for (let i = teeth; i >= 1; i--) {
        const f0 = (i - 0.55) / (teeth + 0.5), f1 = i / (teeth + 0.45);
        ctx.lineTo(len * f1, w * Math.sin(f1 * Math.PI) * ns + bendY * f1 * 0.78);
        ctx.lineTo(len * f0, w * Math.sin(f0 * Math.PI) * 1.06 + bendY * f0 * 0.78);
      }
      ctx.closePath();
    } else {
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(len * 0.28, -w + bendY * 0.45, len * 0.74, -w * (variant === 'camellia' ? 0.78 : 0.52) + bendY, len, bendY * 0.75);
      ctx.bezierCurveTo(len * 0.72, w * (variant === 'camellia' ? 0.78 : 0.58) + bendY, len * 0.28, w * 0.92 + bendY * 0.4, 0, 0);
      ctx.closePath();
    }
    ctx.fillStyle = PAL.stem; ctx.fill();
    ctx.strokeStyle = rimStroke; ctx.lineWidth = Math.max(0.7, len * 0.032); ctx.lineJoin = 'round'; ctx.stroke();

    if (CFG.vinesEnabled) {
      ctx.beginPath(); ctx.moveTo(len * 0.05, 0); ctx.quadraticCurveTo(len * 0.5, bendY * 0.62, len * 0.90, bendY * 0.74);
      ctx.strokeStyle = veinStroke; ctx.lineWidth = Math.max(0.85, len * 0.048); ctx.lineCap = 'round'; ctx.stroke();
      if (len >= 8.5) {
        ctx.lineWidth = Math.max(0.55, len * 0.026); ctx.strokeStyle = rgba(PAL.vein, 0.54);
        const vp = variant === 'dahlia' ? 4 : 3;
        ctx.beginPath();
        for (let i = 1; i <= vp; i++) {
          const t = i * (0.72 / (vp + 0.4)), vx = len * t, vy = bendY * (t * 0.78), vl = w * (0.62 - i * 0.09);
          ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + vl * 0.48, vy - vl * 0.32, vx + vl * 0.86, vy - vl * 0.72);
          ctx.moveTo(vx, vy); ctx.quadraticCurveTo(vx + vl * 0.48, vy + vl * 0.32, vx + vl * 0.86, vy + vl * 0.72);
        }
        ctx.stroke();
      }
    }
    if (dew && len > 11) {
      const dx = len * 0.58, dy = bendY * 0.5 - w * 0.18, dr = Math.max(1.4, len * 0.075);
      ctx.fillStyle = rgba(PAL.line, 0.72); ctx.beginPath(); ctx.arc(dx, dy, dr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(dx - dr * 0.32, dy - dr * 0.32, dr * 0.36, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    W = Math.max(1, rect.width); H = Math.max(1, rect.height);
    const isCompact = W < 640;
    DPR = Math.min(isCompact ? 1.5 : 1.85, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout();
  }

  let prevNow = performance.now(), lastMote = 0, rafRunning = true;
  const backS = [], frontS = [], backF = [], frontF = [];
  const geomById = new Map();

  function frame(now) {
    if (document.hidden) { rafRunning = false; return; }
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.004, (now - prevNow) / 1000));
    prevNow = now;

    if (pointer) {
      if (!smoothPtr) smoothPtr = { x: pointer.x, y: pointer.y };
      else { smoothPtr.x += (pointer.x - smoothPtr.x) * 0.13; smoothPtr.y += (pointer.y - smoothPtr.y) * 0.13; }
    } else smoothPtr = null;

    ctx.clearRect(0, 0, W, H);
    if (smoothPtr && CFG.glow > 0.04) {
      drawGlow(smoothPtr.x, smoothPtr.y, Math.max(160, fontSize * 2.1), PAL.flower, (isLight ? 0.09 : 0.14) * CFG.glow);
      drawGlow(smoothPtr.x, smoothPtr.y, Math.max(115, fontSize * 1.45), PAL.line, (isLight ? 0.13 : 0.20) * CFG.glow);
    }

    backS.length = 0; frontS.length = 0; backF.length = 0; frontF.length = 0;
    perches.length = 0;
    const elapsed = now - startAt;
    const tSec = now * 0.001;

    letters.forEach((l) => {
      if (l.ch === ' ') return;
      geomById.clear();
      l.stems.forEach((s) => {
        const vineDur = Math.max(300, (s.dr || 680) * 0.88);
        let grow = easeBotanicalGrow(clamp((elapsed - s.dl) / vineDur, 0, 1));
        let bx = l.x + s.a.u * l.w, by = l.y + s.a.v * fontSize;
        if (s.pid != null && geomById.has(s.pid)) {
          const pg = geomById.get(s.pid);
          const pat = clamp(s.pat || 0.82, 0.25, 0.98);
          if (pg.grow < pat * 0.85) grow = 0;
          const pt = bez(pg.p0, pg.p1, pg.p2, pg.p3, clamp(Math.min(pat, pg.grow), 0, 1));
          bx = pt.x; by = pt.y;
        }
        if (grow <= 0.02) return;

        let swX = (Math.sin(tSec * 1.12 - bx * 0.0026 + s.ph * 0.35) + Math.sin(tSec * 0.64 + s.ph * 1.4) * 0.45) * fontSize * 0.028;
        let swY = Math.cos(tSec * 0.92 - bx * 0.002 + s.ph) * fontSize * 0.012;
        if (smoothPtr) {
          const tx = bx + s.rx * fontSize, ty = by + s.ry * fontSize;
          const dx = smoothPtr.x - tx, dy = smoothPtr.y - ty, d = Math.hypot(dx, dy);
          const rad = Math.max(210, fontSize * 2.3);
          if (d < rad && d > 1) {
            const pull = Math.pow(1 - d / rad, 1.8) * fontSize * 0.15;
            swX += (dx / d) * pull; swY += (dy / d) * pull * 0.72;
          }
        }
        const unroll = Math.pow(1 - grow, 1.4), uDir = s.id % 2 === 0 ? 1 : -1, uArc = Math.sin(grow * Math.PI);
        const ux = (unroll * 0.22 + uArc * 0.09) * fontSize * uDir, uy = (unroll * 0.16 - uArc * 0.06) * fontSize;
        const j1 = boilOff(s.bsd + 1, now, fontSize * 0.0052);
        const j2 = boilOff(s.bsd + 7, now, fontSize * 0.0076);
        const vs = (CFG.vinesEnabled ? 1.0 : 0.84) * (1 + waterStretch(s.wl));
        const p0 = { x: bx, y: by };
        const p1 = { x: bx + s.c1x * fontSize * vs + swX * 0.36 + ux * 0.55 + j1.x, y: by + s.c1y * fontSize * vs + swY * 0.36 + uy * 0.45 + j1.y };
        const p2 = { x: bx + s.c2x * fontSize * vs + swX * 0.78 + ux * 1.15 + j2.x, y: by + s.c2y * fontSize * vs + swY * 0.78 + uy + j2.y };
        const p3 = { x: bx + s.rx * fontSize * vs + swX + ux * 0.72 + j2.x, y: by + s.ry * fontSize * vs + swY + uy * 0.55 + j2.y };
        const item = { s, p0, p1, p2, p3, grow };
        geomById.set(s.id, item);
        (s.ly === 'f' ? frontS : backS).push(item);

        const rawBloom = clamp((elapsed - s.dl - vineDur * 0.72) / 440, 0, 1);
        if (s.hf && rawBloom > 0.02) {
          const tip = bez(p0, p1, p2, p3, grow);
          const tan = bezTan(p0, p1, p2, p3, grow);
          const bScale = easeFluidBloom(rawBloom) * (1 + Math.min(0.38, waterStretch(s.wl) * 0.42));
          const breath = 1 + Math.sin(tSec * 2.2 + s.id * 1.37) * 0.026 * rawBloom;
          const radius = s.fs * fontSize * bScale * breath;
          const twist = (1 - rawBloom) * (1 - rawBloom) * -0.45;
          const fItem = { tip, ang: Math.atan2(tan.y, tan.x) + s.rot + twist, r: radius, variant: s.vr, seed: s.sd, glow: CFG.glow + (s.wl || 0) * 0.22 };
          (s.ly === 'f' ? frontF : backF).push(fItem);
          if (rawBloom > 0.72) perches.push({ x: tip.x, y: tip.y, r: radius });
        }

        if (s.sfs && s.sfs.length) {
          s.sfs.forEach((sf) => {
            if (grow < sf.t) return;
            const bP = clamp((grow - sf.t) / 0.25, 0, 1);
            if (bP <= 0.05) return;
            const pt = bez(p0, p1, p2, p3, sf.t), tan = bezTan(p0, p1, p2, p3, sf.t);
            const stA = Math.atan2(tan.y, tan.x) + sf.a;
            const sl = sf.sl * fontSize * easeOutBack(bP);
            const fx = pt.x + Math.cos(stA) * sl, fy = pt.y + Math.sin(stA) * sl;
            const fR = sf.sz * fontSize * easeFluidBloom(bP) * (1 + Math.sin(tSec * 2.2 + sf.sd) * 0.025);
            const fItem = { tip: { x: fx, y: fy }, ang: stA + sf.rot, r: fR, variant: sf.vr, seed: sf.sd, stalkFrom: pt, glow: CFG.glow };
            (s.ly === 'f' ? frontF : backF).push(fItem);
          });
        }
      });
    });

    const paintStem = ({ s, p0, p1, p2, p3, grow }) => {
      const steps = W < 640 ? 16 : 24;
      const stemW = Math.max(1.8, (s.th || 0.015) * fontSize);
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const pt = bez(p0, p1, p2, p3, grow * (i / steps));
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = PAL.stem; ctx.lineWidth = stemW; ctx.lineCap = 'round'; ctx.stroke();
      if (CFG.vinesEnabled) {
        ctx.strokeStyle = rgba(stemSheen, 0.5); ctx.lineWidth = Math.max(0.75, stemW * 0.28); ctx.stroke();
      }

      if (s.vr === 'rose' || s.vr === 'doodle') {
        [0.28, 0.56].forEach((tt, ti) => {
          if (grow < tt + 0.05) return;
          const pt = bez(p0, p1, p2, p3, tt), tan = bezTan(p0, p1, p2, p3, tt);
          const tl = Math.hypot(tan.x, tan.y) || 1, tx = tan.x / tl, ty = tan.y / tl;
          const nx = -ty, ny = tx, side = ti % 2 === 0 ? 1 : -1, th = stemW * 1.6;
          ctx.beginPath();
          ctx.moveTo(pt.x - tx * th * 0.55, pt.y - ty * th * 0.55);
          ctx.quadraticCurveTo(pt.x + nx * th * 0.8 * side, pt.y + ny * th * 0.8 * side, pt.x + nx * th * 1.48 * side - tx * th * 0.58, pt.y + ny * th * 1.48 * side - ty * th * 0.58);
          ctx.quadraticCurveTo(pt.x + nx * th * 0.36 * side, pt.y + ny * th * 0.36 * side, pt.x + tx * th * 0.6, pt.y + ty * th * 0.6);
          ctx.closePath(); ctx.fillStyle = PAL.stem; ctx.fill();
        });
      }

      if (CFG.vinesEnabled && s.tds && s.tds.length) {
        s.tds.forEach((td) => {
          if (grow <= td.t) return;
          const prog = clamp((grow - td.t) / 0.34, 0, 1);
          const tp = bez(p0, p1, p2, p3, td.t), tt = bezTan(p0, p1, p2, p3, td.t);
          const sz = td.sz * fontSize;
          ctx.save(); ctx.translate(tp.x, tp.y); ctx.rotate(Math.atan2(tt.y, tt.x) + td.a);
          const maxK = Math.floor(24 * prog), split = Math.max(1, Math.floor(maxK * 0.55)), rw = Math.max(1.15, Math.min(3.0, sz * 0.088));
          const ptsX = [], ptsY = [];
          for (let k = 0; k <= maxK; k++) {
            const f = k / 24, cs = clamp((f - 0.34) / 0.66, 0, 1), sr = sz * 0.34 * (1 - cs * 0.70) * cs;
            const th = cs * cs * td.tr * Math.PI * 2 * td.s - Math.PI * 0.5 * td.s;
            ptsX.push(f * sz * 1.28 + (cs > 0 ? Math.cos(th) * sr : 0));
            ptsY.push(Math.sin(f * Math.PI) * sz * 0.24 * td.s + (cs > 0 ? Math.sin(th) * sr : 0));
          }
          ctx.strokeStyle = rgba(PAL.stem, 0.90); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); for (let k = 0; k <= split; k++) { if (k === 0) ctx.moveTo(ptsX[0], ptsY[0]); else ctx.lineTo(ptsX[k], ptsY[k]); }
          ctx.lineWidth = rw; ctx.stroke();
          if (split < maxK) {
            ctx.beginPath(); ctx.moveTo(ptsX[split], ptsY[split]);
            for (let k = split + 1; k <= maxK; k++) ctx.lineTo(ptsX[k], ptsY[k]);
            ctx.lineWidth = Math.max(0.85, rw * 0.66); ctx.stroke();
          }
          ctx.restore();
        });
      }

      if (s.bds && s.bds.length) {
        s.bds.forEach((bd) => {
          if (grow < bd.t) return;
          const bp = easeOutBack(clamp((grow - bd.t) / 0.30, 0, 1));
          if (bp <= 0.05) return;
          const pt = bez(p0, p1, p2, p3, bd.t), tan = bezTan(p0, p1, p2, p3, bd.t);
          const bl = bd.sl * fontSize * bp, br = bd.bs * fontSize * bp;
          ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(Math.atan2(tan.y, tan.x) + bd.a);
          ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(bl * 0.5, -bl * 0.16, bl, 0);
          ctx.strokeStyle = PAL.stem; ctx.lineWidth = Math.max(1.1, br * 0.24); ctx.lineCap = 'round'; ctx.stroke();
          ctx.translate(bl, 0);
          ctx.beginPath(); ctx.moveTo(-br * 0.2, 0); ctx.bezierCurveTo(br * 0.25, -br * 0.72, br * 1.05, -br * 0.42, br * 1.45, 0);
          ctx.bezierCurveTo(br * 1.05, br * 0.42, br * 0.25, br * 0.72, -br * 0.2, 0); ctx.closePath();
          ctx.fillStyle = PAL.flower; ctx.fill(); ctx.strokeStyle = PAL.line; ctx.lineWidth = Math.max(0.8, br * 0.14); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(-br * 0.25, 0); ctx.quadraticCurveTo(br * 0.35, -br * 0.5, br * 0.62, -br * 0.24); ctx.quadraticCurveTo(br * 0.2, 0, br * 0.62, br * 0.24); ctx.quadraticCurveTo(br * 0.35, br * 0.5, -br * 0.25, 0); ctx.closePath();
          ctx.fillStyle = PAL.stem; ctx.fill();
          ctx.restore();
        });
      }

      const lws = 1 + Math.min(0.42, waterStretch(s.wl) * 0.52);
      s.lvs.forEach((lf) => {
        if (grow < lf.t + 0.05) return;
        const lp = clamp((grow - lf.t) / 0.26, 0, 1);
        const lsc = easeOutBack(lp);
        if (lsc <= 0.04) return;
        const pt = bez(p0, p1, p2, p3, lf.t), tan = bezTan(p0, p1, p2, p3, lf.t);
        const unfoldA = lf.a * (0.28 + 0.72 * easeOutQuart(lp));
        paintEmbedLeaf(pt.x, pt.y, Math.atan2(tan.y, tan.x) + unfoldA, lf.sz * fontSize * lsc * lws, lf.c, s.vr, !!lf.dw);
      });

      if (!s.hf && grow > 0.34) {
        const tipScale = easeOutBack(clamp((grow - 0.34) / 0.56, 0, 1));
        if (tipScale > 0.05) {
          const tip = bez(p0, p1, p2, p3, grow), tan = bezTan(p0, p1, p2, p3, grow);
          const ang = Math.atan2(tan.y, tan.x);
          const baseLen = fontSize * (0.162 + (s.id % 5) * 0.012) * tipScale * lws;
          paintEmbedLeaf(tip.x, tip.y, ang - 0.50, baseLen * 1.02, -0.24, s.vr, s.id % 3 === 0);
          paintEmbedLeaf(tip.x, tip.y, ang + 0.53, baseLen * 0.90, 0.26, s.vr, false);
          if (s.vr === 'rose' || s.vr === 'peony' || s.vr === 'dahlia') {
            paintEmbedLeaf(tip.x, tip.y, ang + 0.04 * (s.id % 2 === 0 ? 1 : -1), baseLen * 0.78, 0.10, s.vr, false);
          }
        }
      }
    };

    const paintFl = (fl) => {
      if (fl.stalkFrom) {
        ctx.beginPath(); ctx.moveTo(fl.stalkFrom.x, fl.stalkFrom.y); ctx.lineTo(fl.tip.x, fl.tip.y);
        ctx.strokeStyle = PAL.stem; ctx.lineWidth = Math.max(1.3, fontSize * 0.011); ctx.lineCap = 'round'; ctx.stroke();
      }
      ctx.save(); ctx.translate(fl.tip.x, fl.tip.y); ctx.rotate(fl.ang);
      drawFlower(fl.r, fl.variant, fl.seed, fl.glow); ctx.restore();
    };

    backS.forEach(paintStem); backF.forEach(paintFl);

    // Typography
    ctx.save();
    ctx.font = canvasFont(fontSize); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    const sw = Math.max(1.5, fontSize * 0.022);
    letters.forEach((l) => {
      if (l.ch === ' ') return;
      if (CFG.textStyle === 'outline') {
        ctx.strokeStyle = PAL.text; ctx.lineWidth = sw; ctx.strokeText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'prism') {
        const sh = Math.max(1.6, fontSize * 0.017);
        ctx.lineWidth = Math.max(1.2, fontSize * 0.016);
        ctx.strokeStyle = rgba('#38BDF8', isLight ? 0.55 : 0.72); ctx.strokeText(l.ch, l.x - sh, l.y - sh * 0.35);
        ctx.strokeStyle = rgba(PAL.flower, isLight ? 0.55 : 0.72); ctx.strokeText(l.ch, l.x + sh, l.y + sh * 0.35);
        const g = ctx.createLinearGradient(l.x, l.y - fontSize * 0.82, l.x + Math.max(fontSize * 0.44, l.w), l.y + fontSize * 0.12);
        g.addColorStop(0, mixHex('#A5F3FC', PAL.text, isLight ? 0.35 : 0.18)); g.addColorStop(0.42, '#FFFFFF');
        g.addColorStop(0.68, mixHex('#F9A8D4', PAL.flower, 0.35)); g.addColorStop(1, mixHex('#C4B5FD', PAL.line, 0.4));
        ctx.fillStyle = g; ctx.fillText(l.ch, l.x, l.y);
        ctx.strokeStyle = rgba('#FFFFFF', 0.72); ctx.lineWidth = Math.max(0.85, fontSize * 0.01); ctx.strokeText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'chrome') {
        const g = ctx.createLinearGradient(l.x, l.y - fontSize * 0.84, l.x, l.y + fontSize * 0.14);
        g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.24, mixHex(PAL.line, '#E2E8F0', 0.62));
        g.addColorStop(0.45, isLight ? '#334155' : '#1E293B'); g.addColorStop(0.54, '#FFFFFF');
        g.addColorStop(0.76, mixHex(PAL.flower, '#CBD5E1', 0.58)); g.addColorStop(1, mixHex(PAL.stem, '#FFFFFF', 0.45));
        ctx.fillStyle = g; ctx.fillText(l.ch, l.x, l.y);
        ctx.lineWidth = Math.max(1.1, fontSize * 0.014);
        ctx.strokeStyle = rgba('#FFFFFF', isLight ? 0.75 : 0.84); ctx.strokeText(l.ch, l.x - 0.6, l.y - 0.6);
      } else if (CFG.textStyle === 'emboss') {
        const dp = Math.max(1.8, fontSize * 0.019);
        ctx.fillStyle = rgba('#FFFFFF', isLight ? 0.92 : 0.34); ctx.fillText(l.ch, l.x - dp, l.y - dp);
        ctx.fillStyle = rgba(isLight ? '#0F172A' : '#000000', isLight ? 0.24 : 0.72); ctx.fillText(l.ch, l.x + dp, l.y + dp);
        ctx.fillStyle = mixHex(PAL.bg, PAL.text, isLight ? 0.16 : 0.22); ctx.fillText(l.ch, l.x, l.y);
        ctx.strokeStyle = rgba(PAL.text, isLight ? 0.24 : 0.34); ctx.lineWidth = Math.max(0.8, fontSize * 0.009); ctx.strokeText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'glow') {
        const hc = isLight ? PAL.flower : PAL.line;
        drawGlow(l.x + l.w * 0.5, l.y - fontSize * 0.34, fontSize * 0.72, hc, (isLight ? 0.22 : 0.38) * Math.max(0.4, CFG.glow));
        ctx.strokeStyle = rgba(hc, isLight ? 0.30 : 0.46); ctx.lineWidth = Math.max(2.6, fontSize * 0.036); ctx.strokeText(l.ch, l.x, l.y);
        ctx.strokeStyle = rgba(PAL.flower, isLight ? 0.55 : 0.72); ctx.lineWidth = Math.max(1.4, fontSize * 0.017); ctx.strokeText(l.ch, l.x, l.y);
        ctx.fillStyle = isLight ? PAL.text : mixHex(PAL.text, '#FFFFFF', 0.45); ctx.fillText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'duotone') {
        ctx.fillStyle = rgba(PAL.text, isLight ? 0.14 : 0.16); ctx.fillText(l.ch, l.x, l.y);
        ctx.strokeStyle = PAL.text; ctx.lineWidth = sw * 0.92; ctx.strokeText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'shadow') {
        const off = Math.max(2.5, fontSize * 0.032);
        ctx.fillStyle = rgba(PAL.stem, isLight ? 0.34 : 0.48); ctx.fillText(l.ch, l.x + off, l.y + off * 0.85);
        ctx.fillStyle = PAL.text; ctx.fillText(l.ch, l.x, l.y);
      } else {
        ctx.fillStyle = PAL.text; ctx.fillText(l.ch, l.x, l.y);
      }
    });
    ctx.restore();

    frontS.forEach(paintStem); frontF.forEach(paintFl);

    // Preserved & interactive double-click / double-tap stamped flowers
    stamped.forEach((sf) => {
      const p = clamp((now - sf.at) / 480, 0, 1);
      const sc = easeFluidBloom(p) * (1 + Math.sin(tSec * 2.2 + sf.seed) * 0.032);
      ctx.save(); ctx.translate(sf.x, sf.y); ctx.rotate(sf.rot + (1 - p) * -0.45);
      drawFlower(sf.r * sc, sf.variant, sf.seed, CFG.glow);
      ctx.restore();
    });

    // Floating bokeh pollen
    if (perches.length && CFG.glow > 0.08 && now - lastMote > 220 && motes.length < 22) {
      lastMote = now;
      const pk = perches[Math.floor(Math.random() * perches.length)];
      motes.push({
        x: pk.x + (Math.random() - 0.5) * pk.r * 1.4,
        y: pk.y + (Math.random() - 0.5) * pk.r * 1.2,
        vx: (Math.random() - 0.5) * 0.25, vy: -0.25 - Math.random() * 0.35,
        r: 1.3 + Math.random() * 1.6, ph: Math.random() * 6, life: 0, max: 120 + Math.random() * 60,
        c: Math.random() < 0.6 ? PAL.line : PAL.flower
      });
    }
    let mw = 0;
    for (let mi = 0; mi < motes.length; mi++) {
      const m = motes[mi];
      m.life++; m.x += m.vx + Math.sin(m.life * 0.04 + m.ph) * 0.25; m.y += m.vy;
      const a = Math.sin((m.life / m.max) * Math.PI) * (isLight ? 0.42 : 0.72) * CFG.glow;
      drawGlow(m.x, m.y, m.r * 3.8, m.c, a * 0.45);
      ctx.fillStyle = rgba(m.c, a); ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 0.8, 0, Math.PI * 2); ctx.fill();
      if (m.life < m.max) motes[mw++] = m;
    }
    motes.length = mw;
    void dt;
  }

  function spawnStamp(x, y) {
    if (stamped.length >= 24) stamped.shift();
    const seed = Math.floor(Math.random() * 99999);
    const variant = CFG.flowerStyle === 'wildflower' ? WILD[seed % WILD.length] : CFG.flowerStyle;
    stamped.push({
      x, y, at: performance.now(), fixed: false,
      r: clamp(fontSize * (0.12 + Math.random() * 0.05), 12, 26),
      rot: Math.random() * Math.PI * 2, variant, seed
    });
  }

  wrap.addEventListener('pointerdown', (e) => {
    const r = wrap.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const now = performance.now();
    if (now - lastTap.time < 340 && Math.hypot(x - lastTap.x, y - lastTap.y) < 42) {
      spawnStamp(x, y);
      lastTap.time = 0;
    } else {
      lastTap = { time: now, x, y };
    }
  });
  wrap.addEventListener('pointermove', (e) => {
    const r = wrap.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (pointer && CFG.glow > 0.06 && motes.length < 26 && Math.hypot(x - pointer.x, y - pointer.y) > 12 && Math.random() < 0.28) {
      motes.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: (x - pointer.x) * 0.025, vy: -0.22 - Math.random() * 0.3,
        r: 1.2 + Math.random() * 1.5, ph: Math.random() * 6, life: 0, max: 70 + Math.random() * 40,
        c: Math.random() < 0.55 ? PAL.line : PAL.flower
      });
    }
    pointer = { x, y };
  });
  wrap.addEventListener('pointerleave', () => { pointer = null; });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !rafRunning) { rafRunning = true; prevNow = performance.now(); requestAnimationFrame(frame); }
  });
  window.addEventListener('resize', resize);

  const boot = () => { resize(); requestAnimationFrame(frame); };
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { layout(); }).catch(() => {});
  }
  boot();
})();
</script>
</body>
</html>`;
}
