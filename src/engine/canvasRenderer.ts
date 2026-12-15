import {
  type Butterfly,
  type FallingPetal,
  type GardenLetter,
  type GardenSettings,
  type PerchPoint,
  type PollenMote,
  type RoseHole,
  type ShearSpark,
  type StampedFlower,
  type StemNode,
  type Vec2,
  type WaterDrop,
  type WaterSplash,
  type WateringToolState,
  type WitherAshParticle,
  CLEAR_DURATION_MS,
  ROSE_HOLE_OFFSETS,
  WATER_GRAVITY,
  WATER_JET_SPEED,
  WITHER_DURATION_MS,
  clamp,
  computeWaterVineStretch,
  createRng,
  easeInOutCubic,
  easeInOutSine,
  easeOutBack,
  easeOutCubic,
  easeOutQuart,
  evalCubicBezier,
  evalCubicBezierTangent,
  evalCubicBezierTangentTo,
  evalCubicBezierTo,
  getWateringCanPose,
  getWateringCanRoseHoles,
} from './gardenLogic';
import {
  type GardenPalette,
  type MotionPresetId,
  getCanvasFont,
  getFontOption,
  mixHex,
  relativeLuminance,
  rgba,
} from './palettes';

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  now: number;
  fontSize: number;
  letters: GardenLetter[];
  palette: GardenPalette;
  settings: GardenSettings;
  pointer: { x: number; y: number } | null;
  petals: FallingPetal[];
  motes: PollenMote[];
  sparks: ShearSpark[];
  butterflies: Butterfly[];
  stampedFlowers?: StampedFlower[];
  witherAsh?: WitherAshParticle[];
  waterDrops?: WaterDrop[];
  waterSplashes?: WaterSplash[];
  wateringTool?: WateringToolState | null;
  celebrateAt?: number;
  posterMotion?: {
    preset: MotionPresetId;
    phase: number;
    lightPos?: Vec2 | null;
  };
  perchesOut?: PerchPoint[];
  paintBackground?: boolean;
  disableAmbientBg?: boolean;
  isPaletteTransitioning?: boolean;
  backdropTransition?: {
    from: GardenPalette;
    to: GardenPalette;
    progress: number;
  };
}

interface ComputedStemGeometry {
  p0: Vec2;
  p1: Vec2;
  p2: Vec2;
  p3: Vec2;
  growth: number;
  witherProgress: number;
  bloomScale: number;
  bloomProgress: number;
  startT: number;
  cutFloatOffset: Vec2;
  alpha: number;
}

/** Silky botanical bloom unfurl easing: smooth velvety rise with delicate natural settle */
function easeFluidBloom(t: number): number {
  const c = clamp(t, 0, 1);
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  const quint = 1 - Math.pow(1 - c, 4.2);
  const flare = Math.sin(c * Math.PI * 1.08) * 0.085 * Math.pow(1 - c, 0.85);
  return Math.max(0, quint + flare);
}

/** Organic climbing vine easing: gentle living launch out of the anchor tapering into a velvety reach */
function easeBotanicalGrow(t: number): number {
  const c = clamp(t, 0, 1);
  if (c <= 0) return 0;
  if (c >= 1) return 1;
  const sCurve = c * c * (3 - 2 * c);
  const outQuint = 1 - Math.pow(1 - c, 3.6);
  return sCurve * 0.24 + outQuint * 0.76;
}

interface PaletteMixCache {
  isLightBg: boolean;
  bridge: string;
  warmMix: string;
  coolMix: string;
  auraCore: string;
  stemWithered: string;
  leafWithered: string;
  silkHighlight: string;
  chromeMidA: string;
  chromeBot: string;
  prismTopDark: string;
  prismTopLight: string;
  prismPink: string;
  prismViolet: string;
  embossLightFill: string;
  embossDarkFill: string;
  neonCore: string;
  roseRim: string;
  peonyBlushLight: string;
  peonyBlushSoft: string;
  peonyGold: string;
  lotusPorcelain: string;
  lotusTipGlow: string;
  lotusGoldPod: string;
  camelliaSilkDark: string;
  camelliaSilkLight: string;
  camelliaGold: string;
  camelliaMidDark: string;
  camelliaMidLight: string;
  camelliaInner: string;
  dahliaMid: string;
  dahliaInner: string;
  dahliaCore: string;
  dahliaGold: string;
  tulipHighlight: string;
  tulipRim: string;
  tulipInnerL: string;
  tulipInnerR: string;
  sakuraSilkDark: string;
  sakuraSilkLight: string;
  sakuraSilkAltDark: string;
  sakuraSilkAltLight: string;
  sakuraEye: string;
  sakuraAnther: string;
  cosmosAlt: string;
  doodleDaisyAlt: string;
  poppySilkRim: string;
  poppyAlt: string;
  poppyBlotch: string;
  poppyPod: string;
  butterflyAntennaDark: string;
  butterflyHindWash: string;
  butterflyInkLine: string;
  butterflyAccentDot: string;
  stemInkColor: string;
  waterDropCore: string;
  waterRingCol: string;
  waterCanBodyBase: string;
  waterCanBodyLight: string;
  waterCanBodyDark: string;
  waterCanBodyDeep: string;
  waterCanBrass: string;
  waterCanOutline: string;
}

const paletteMixCache = new WeakMap<GardenPalette, PaletteMixCache>();

function getPaletteMix(palette: GardenPalette): PaletteMixCache {
  let cached = paletteMixCache.get(palette);
  if (cached) return cached;
  const isLightBg = relativeLuminance(palette.bg) > 0.36;
  const bridge = mixHex(palette.flower, palette.stem, 0.5);
  const warmMix = mixHex(palette.flower, palette.line, 0.36);
  const coolMix = mixHex(palette.stem, palette.line, 0.34);
  const camelliaSilkDark = mixHex(palette.flower, '#FFF5F7', 0.36);
  const camelliaSilkLight = mixHex(palette.flower, '#FFF5F7', 0.22);
  const sakuraSilkDark = mixHex(palette.flower, '#FFF5F8', 0.40);
  const sakuraSilkLight = mixHex(palette.flower, '#FFF5F8', 0.24);
  const poppySilkRim = mixHex(palette.flower, '#FFFFFF', 0.38);
  const waterDropCore = isLightBg ? '#0EA5E9' : '#7DD3FC';
  const waterCanBodyBase = isLightBg
    ? mixHex('#3D7A6E', palette.stem, 0.34)
    : mixHex('#58A699', palette.stem, 0.28);
  const waterCanBodyDark = mixHex(waterCanBodyBase, '#0D1B1E', 0.46);

  cached = {
    isLightBg,
    bridge,
    warmMix,
    coolMix,
    auraCore: mixHex(warmMix, coolMix, 0.5),
    stemWithered: mixHex(palette.stem, '#6D5B47', 0.74),
    leafWithered: mixHex(palette.stem, '#7D664A', 0.78),
    silkHighlight: mixHex(palette.flower, '#FFFFFF', 0.42),
    chromeMidA: mixHex(palette.line, '#E2E8F0', 0.62),
    chromeBot: mixHex(palette.stem, '#FFFFFF', 0.45),
    prismTopDark: mixHex('#A5F3FC', palette.text, 0.18),
    prismTopLight: mixHex('#A5F3FC', palette.text, 0.35),
    prismPink: mixHex('#F9A8D4', palette.flower, 0.35),
    prismViolet: mixHex('#C4B5FD', palette.line, 0.4),
    embossLightFill: mixHex(palette.bg, palette.text, 0.16),
    embossDarkFill: mixHex(palette.bg, palette.text, 0.22),
    neonCore: mixHex(palette.text, '#FFFFFF', 0.45),
    roseRim: mixHex(palette.flower, '#FFFFFF', 0.44),
    peonyBlushLight: mixHex(palette.flower, palette.line, 0.30),
    peonyBlushSoft: mixHex(palette.flower, palette.line, 0.48),
    peonyGold: mixHex('#F6CC5B', palette.line, 0.36),
    lotusPorcelain: mixHex(palette.flower, palette.line, 0.38),
    lotusTipGlow: mixHex(palette.flower, '#FFFFFF', 0.52),
    lotusGoldPod: mixHex('#F5C84B', palette.line, 0.32),
    camelliaSilkDark,
    camelliaSilkLight,
    camelliaGold: mixHex('#F5C84B', palette.line, 0.34),
    camelliaMidDark: mixHex(palette.flower, camelliaSilkDark, 0.48),
    camelliaMidLight: mixHex(palette.flower, camelliaSilkLight, 0.48),
    camelliaInner: mixHex(palette.flowerDeep, palette.flower, 0.42),
    dahliaMid: mixHex(palette.flower, palette.line, 0.22),
    dahliaInner: mixHex(palette.flower, palette.line, 0.40),
    dahliaCore: mixHex(palette.flower, '#FFFFFF', 0.28),
    dahliaGold: mixHex(palette.line, '#F5CE62', 0.42),
    tulipHighlight: mixHex(palette.flower, palette.line, 0.32),
    tulipRim: mixHex(palette.flower, '#FFFFFF', 0.48),
    tulipInnerL: mixHex(palette.flowerDeep, palette.flower, 0.28),
    tulipInnerR: mixHex(palette.flowerDeep, palette.flower, 0.42),
    sakuraSilkDark,
    sakuraSilkLight,
    sakuraSilkAltDark: mixHex(sakuraSilkDark, palette.flower, 0.38),
    sakuraSilkAltLight: mixHex(sakuraSilkLight, palette.flower, 0.38),
    sakuraEye: mixHex(palette.flowerDeep, '#9F1239', 0.32),
    sakuraAnther: mixHex('#FBBF24', palette.line, 0.32),
    cosmosAlt: mixHex(palette.flower, palette.line, 0.14),
    doodleDaisyAlt: mixHex(palette.flower, palette.line, 0.12),
    poppySilkRim,
    poppyAlt: mixHex(palette.flower, poppySilkRim, 0.16),
    poppyBlotch: mixHex(palette.flowerDeep, '#140C10', 0.52),
    poppyPod: mixHex(palette.stem, '#1B2E22', 0.26),
    butterflyAntennaDark: mixHex(palette.text, '#FFFFFF', 0.45),
    butterflyHindWash: mixHex(palette.flower, palette.line, 0.32),
    butterflyInkLine: isLightBg ? '#14141C' : palette.line,
    butterflyAccentDot: isLightBg ? palette.flowerDeep : '#FFFFFF',
    stemInkColor: relativeLuminance(palette.stem) > 0.22 ? '#0B0B10' : palette.vein,
    waterDropCore,
    waterRingCol: mixHex(waterDropCore, palette.line, 0.22),
    waterCanBodyBase,
    waterCanBodyLight: mixHex(waterCanBodyBase, '#FFFFFF', 0.42),
    waterCanBodyDark,
    waterCanBodyDeep: mixHex(waterCanBodyDark, '#000000', 0.25),
    waterCanBrass: isLightBg ? '#C28B38' : '#E7BC6B',
    waterCanOutline: isLightBg ? rgba('#0F172A', 0.62) : rgba('#FFFFFF', 0.36),
  };
  paletteMixCache.set(palette, cached);
  return cached;
}

const ZERO_VEC: Vec2 = { x: 0, y: 0 };
const BOIL_J1: Vec2 = { x: 0, y: 0 };
const BOIL_J2: Vec2 = { x: 0, y: 0 };
const BOIL_FL: Vec2 = { x: 0, y: 0 };
const BOIL_SF: Vec2 = { x: 0, y: 0 };
const BOIL_LF: Vec2 = { x: 0, y: 0 };
const SCRATCH_PARENT_PT: Vec2 = { x: 0, y: 0 };
const SCRATCH_BZ_PT: Vec2 = { x: 0, y: 0 };
const SCRATCH_BZ_TAN: Vec2 = { x: 0, y: 0 };
const REUSABLE_ROSE_HOLES: RoseHole[] = [];

function boilJitter(
  boilEnabled: boolean,
  seed: number,
  now: number,
  amp: number,
  strength = 1,
  out?: Vec2
): Vec2 {
  if (!boilEnabled || strength <= 0.01) {
    if (out) {
      out.x = 0;
      out.y = 0;
      return out;
    }
    return ZERO_VEC;
  }
  const s = clamp(strength, 0, 2.5);
  const frameMs = Math.max(46, 96 / (0.82 + s * 0.22));
  const tick = Math.floor(now / frameMs);
  const h1 = Math.sin(seed * 12.9898 + tick * 78.233) * 43758.5453;
  const h2 = Math.sin(seed * 39.346 + tick * 19.191) * 28461.1234;
  const effAmp = amp * s;
  const x = ((h1 - Math.floor(h1)) - 0.5) * 2 * effAmp;
  const y = ((h2 - Math.floor(h2)) - 0.5) * 2 * effAmp;
  if (out) {
    out.x = x;
    out.y = y;
    return out;
  }
  return { x, y };
}

export function computeStemGeometry(
  letter: GardenLetter,
  stem: StemNode,
  fontSize: number,
  now: number,
  settings: GardenSettings,
  pointer: { x: number; y: number } | null,
  posterMotion?: RenderFrameOptions['posterMotion'],
  parentGeomMap?: Map<number, ComputedStemGeometry>,
  depth = 0
): ComputedStemGeometry {
  let baseX = letter.x + letter.recoilX + stem.anchor.u * letter.width;
  let baseY = letter.y + letter.recoilY + stem.anchor.v * fontSize;
  let parentGeom: ComputedStemGeometry | undefined;
  let parentAttachT = 0.82;

  if (stem.parentStemId != null && depth < 16) {
    parentGeom = parentGeomMap?.get(stem.parentStemId);
    if (!parentGeom) {
      const parentStem = letter.stems.find((s) => s.id === stem.parentStemId);
      if (parentStem) {
        parentGeom = computeStemGeometry(
          letter,
          parentStem,
          fontSize,
          now,
          settings,
          pointer,
          posterMotion,
          parentGeomMap,
          depth + 1
        );
      }
    }
    if (parentGeom) {
      parentAttachT = clamp(stem.parentAttachT ?? 0.82, 0.25, 0.98);
      const evalT = clamp(Math.min(parentAttachT, parentGeom.growth), 0, 1);
      evalCubicBezierTo(parentGeom.p0, parentGeom.p1, parentGeom.p2, parentGeom.p3, evalT, SCRATCH_PARENT_PT);
      baseX = SCRATCH_PARENT_PT.x;
      baseY = SCRATCH_PARENT_PT.y;
    }
  }

  let growth = 1;
  let witherProgress = 0;
  let alpha = 1;
  let cutFloatOffset: Vec2 = ZERO_VEC;
  let startT = 0;
  let liveRawBloom = 1;

  if (posterMotion) {
    const p = posterMotion.phase;
    if (posterMotion.preset === 'grow') {
      const stagger = stem.scatterPhase * 0.14;
      if (p < 0.45) {
        growth = easeOutQuart(clamp((p - stagger) / 0.30, 0, 1));
      } else if (p < 0.62) {
        growth = 1;
      } else {
        const wp = clamp((p - 0.62 - stagger * 0.5) / 0.28, 0, 1);
        witherProgress = wp;
        growth = Math.max(0, 1 - easeInOutCubic(wp));
      }
    } else if (posterMotion.preset === 'typed') {
      const idxNorm = clamp(letter.id * 0.085, 0, 0.58);
      if (p < 0.78) {
        growth = easeOutQuart(clamp((p - idxNorm) / 0.18, 0, 1));
      } else {
        const wp = clamp((p - 0.78) / 0.18, 0, 1);
        witherProgress = wp;
        growth = Math.max(0, 1 - easeInOutCubic(wp));
      }
      if (p > 0.56 && p < 0.78) {
        startT = 0.12 * easeOutCubic((p - 0.56) / 0.08);
        cutFloatOffset = { x: 0, y: -fontSize * 0.032 * easeOutCubic((p - 0.56) / 0.1) };
      }
    } else if (posterMotion.preset === 'scatter') {
      const localP = (p + stem.scatterPhase) % 1;
      if (localP < 0.32) {
        growth = easeOutQuart(localP / 0.32);
      } else if (localP < 0.66) {
        growth = 1;
      } else if (localP < 0.90) {
        const wp = (localP - 0.66) / 0.24;
        witherProgress = wp;
        growth = Math.max(0, 1 - easeInOutCubic(wp));
      } else {
        growth = 0;
      }
    } else {
      growth = 1;
    }
    liveRawBloom = clamp((growth - 0.72) / 0.28, 0, 1);
  } else {
    // Choreographed 3-stage bloom: sinuous vine extends first, leaves pop mid-climb, petals unfurl in a lush flare
    const elapsed = now - letter.createdAt - stem.growDelay;
    const vineDur = Math.max(300, stem.growDuration * 0.88);
    growth = easeBotanicalGrow(clamp(elapsed / vineDur, 0, 1));
    const bloomStart = vineDur * 0.72;
    liveRawBloom = stem.bloomUnlockedAt
      ? clamp((now - stem.bloomUnlockedAt) / 500, 0, 1)
      : clamp((elapsed - bloomStart) / 440, 0, 1);

    if (letter.status === 'withering') {
      witherProgress = clamp((now - letter.witherAt) / WITHER_DURATION_MS, 0, 1);
      // Calm, organic wilt: bloom softens and stem glides smoothly back into its root
      const retract = easeInOutCubic(clamp((witherProgress - 0.14) / 0.86, 0, 1));
      growth = Math.max(0, growth * (1 - retract));
      alpha = 1 - easeInOutCubic(clamp((witherProgress - 0.40) / 0.60, 0, 1));
    } else if (letter.status === 'clearing') {
      const cp = clamp((now - letter.clearAt) / CLEAR_DURATION_MS, 0, 1);
      witherProgress = cp;
      const retract = easeInOutCubic(clamp((cp - 0.14) / 0.86, 0, 1));
      growth = Math.max(0, growth * (1 - retract));
      alpha = 1 - easeInOutCubic(clamp((cp - 0.40) / 0.60, 0, 1));
    }

    if (stem.cut) {
      const cutElapsed = clamp((now - stem.cutAt) / 300, 0, 1);
      const easeCut = easeOutCubic(cutElapsed);
      startT = 0.13 * easeCut;
      cutFloatOffset = {
        x: Math.sin(now * 0.0014 + stem.swayPhase) * fontSize * 0.011 * easeCut,
        y: -fontSize * 0.028 * easeCut + Math.cos(now * 0.0012 + stem.swayPhase) * fontSize * 0.009 * easeCut,
      };
    }
  }

  // Keep continuation branches smoothly synchronized with their parent stem's growth & wither state
  if (parentGeom) {
    if (parentGeom.growth < parentAttachT * 0.85) {
      growth = 0;
    }
    alpha = Math.min(alpha, parentGeom.alpha);
    witherProgress = Math.max(witherProgress, parentGeom.witherProgress);
  }

  // Fluid multi-harmonic breeze traveling spatially across the garden
  const timeSec = now * 0.001;
  const spatialWave = Math.sin(timeSec * 1.12 - baseX * 0.0026 + stem.swayPhase * 0.35);
  const subHarmonic = Math.sin(timeSec * 0.64 + stem.swayPhase * 1.4) * 0.45;
  let swayX = (spatialWave + subHarmonic) * fontSize * 0.028;
  let swayY = Math.cos(timeSec * 0.92 - baseX * 0.002 + stem.swayPhase) * fontSize * 0.012;

  if (posterMotion) {
    const angle = posterMotion.phase * Math.PI * 2;
    if (posterMotion.preset === 'breathe') {
      swayX = Math.sin(angle - baseX * 0.0025 + stem.swayPhase * 0.4) * fontSize * 0.05;
      swayY = Math.cos(angle + stem.swayPhase) * fontSize * 0.02;
    } else if (posterMotion.preset === 'wind') {
      const wave = Math.sin(angle - baseX * 0.0055 + stem.swayPhase * 0.25);
      const gust = Math.pow(Math.max(0, Math.sin(angle - baseX * 0.003)), 2);
      swayX = (wave * 0.055 + gust * 0.24) * fontSize;
      swayY = gust * 0.065 * fontSize;
    } else if (posterMotion.preset === 'reach' && posterMotion.lightPos) {
      const tipX = baseX + stem.reachX * fontSize;
      const tipY = baseY + stem.reachY * fontSize;
      const dx = posterMotion.lightPos.x - tipX;
      const dy = posterMotion.lightPos.y - tipY;
      const d = Math.hypot(dx, dy) + 90;
      swayX += (dx / d) * fontSize * 0.28;
      swayY += (dy / d) * fontSize * 0.22;
    } else if (posterMotion.preset === 'drift') {
      swayX = Math.sin(angle - baseX * 0.003 + stem.swayPhase * 0.6) * fontSize * 0.06;
      swayY = Math.cos(angle * 2 + stem.swayPhase) * fontSize * 0.022;
    } else if (posterMotion.preset === 'sunbeam') {
      const wave = Math.sin(angle - baseX * 0.0045);
      swayX = wave * fontSize * 0.04;
      swayY = -Math.max(0, wave) * fontSize * 0.045;
    } else if (posterMotion.preset === 'firefly') {
      swayX = Math.sin(angle - baseX * 0.0024 + stem.swayPhase * 0.6) * fontSize * 0.036;
      swayY = Math.cos(angle * 2 + stem.swayPhase * 0.8) * fontSize * 0.015;
    } else if (posterMotion.preset === 'ripple') {
      const dxC = baseX - 540;
      const dyC = baseY - 540;
      const distN = clamp(Math.hypot(dxC, dyC) / 560, 0, 1);
      const angC = Math.atan2(dyC, dxC);
      const w = Math.sin((posterMotion.phase - distN * 0.45) * Math.PI * 2);
      swayX = Math.cos(angC) * w * fontSize * 0.046;
      swayY = (Math.sin(angC) * w - Math.max(0, w) * 0.35) * fontSize * 0.042;
    } else if (posterMotion.preset === 'rain') {
      const tap = Math.sin(angle * 3 - baseX * 0.008 + stem.swayPhase);
      swayX = Math.sin(angle - baseX * 0.003) * fontSize * 0.032;
      swayY = (0.018 + Math.max(0, tap) * 0.036) * fontSize;
    } else {
      swayX = Math.sin(angle + stem.swayPhase) * fontSize * 0.036;
      swayY = Math.cos(angle + stem.swayPhase) * fontSize * 0.015;
    }
  } else {
    swayX += stem.swayOffset * fontSize * 0.42;
    if (pointer) {
      const tipX = baseX + stem.reachX * fontSize;
      const tipY = baseY + stem.reachY * fontSize;
      const dx = pointer.x - tipX;
      const dy = pointer.y - tipY;
      const dist = Math.hypot(dx, dy);
      const radius = Math.max(210, fontSize * 2.3);
      if (dist < radius && dist > 1) {
        const pull = Math.pow(1 - dist / radius, 1.8) * fontSize * 0.15;
        swayX += (dx / dist) * pull;
        swayY += (dy / dist) * pull * 0.72;
      }
    }
  }

  // Pronounced round vine unfurl curl while sweeping out before the flower pops open
  const unroll = Math.pow(1 - clamp(growth, 0, 1), 1.4);
  const unrollDir = stem.id % 2 === 0 ? 1 : -1;
  const unrollArc = Math.sin(clamp(growth, 0, 1) * Math.PI);
  const unrollCurlX = (unroll * 0.22 + unrollArc * 0.09) * fontSize * unrollDir;
  const unrollCurlY = (unroll * 0.16 - unrollArc * 0.06) * fontSize;

  // Calm natural gravity nod during withering (no abrupt bend or pop)
  const droopCurve = easeInOutCubic(witherProgress);
  const droopY = droopCurve * fontSize * 0.24;
  const curlSide = stem.reachX >= 0 ? 1 : -1;
  const droopX = droopCurve * curlSide * fontSize * 0.09;
  const inwardCoil = Math.sin(witherProgress * Math.PI) * fontSize * 0.055 * -curlSide;

  const boilStr = settings.boilStrength ?? 1;
  const j1 = boilJitter(settings.boil, stem.boilSeed + 1, now, fontSize * 0.0052, boilStr, BOIL_J1);
  const j2 = boilJitter(settings.boil, stem.boilSeed + 7, now, fontSize * 0.0076, boilStr, BOIL_J2);

  // Curated natural vine scale + continuous organic watering hydration elongation (no hard cap)
  const waterLevel = stem.waterLevel ?? 0;
  const waterStretch = computeWaterVineStretch(waterLevel);
  const vineScale = (settings.vinesEnabled ? 1.0 : 0.84) * (1 + waterStretch);
  const c1x = stem.ctrl1X * fontSize * vineScale;
  const c1y = stem.ctrl1Y * fontSize * vineScale;
  const c2x = stem.ctrl2X * fontSize * vineScale;
  const c2y = stem.ctrl2Y * fontSize * vineScale;
  const rx = stem.reachX * fontSize * vineScale;
  const ry = stem.reachY * fontSize * vineScale;

  const p0: Vec2 = { x: baseX, y: baseY };
  const p1: Vec2 = {
    x: baseX + c1x + swayX * 0.36 + inwardCoil * 0.45 + unrollCurlX * 0.55 + j1.x + cutFloatOffset.x * 0.5,
    y: baseY + c1y + swayY * 0.36 + droopY * 0.24 + unrollCurlY * 0.45 + j1.y + cutFloatOffset.y * 0.5,
  };
  const p2: Vec2 = {
    x: baseX + c2x + swayX * 0.78 + droopX * 0.68 + inwardCoil + unrollCurlX * 1.15 + j2.x + cutFloatOffset.x * 0.85,
    y: baseY + c2y + swayY * 0.78 + droopY * 0.76 + unrollCurlY + j2.y + cutFloatOffset.y * 0.85,
  };
  const p3: Vec2 = {
    x: baseX + rx + swayX + droopX + inwardCoil * 0.8 + unrollCurlX * 0.72 + j2.x + cutFloatOffset.x,
    y: baseY + ry + swayY + droopY + unrollCurlY * 0.55 + j2.y + cutFloatOffset.y,
  };

  const rawBloom = witherProgress > 0
    ? Math.min(liveRawBloom, clamp(growth * 1.35, 0, 1))
    : liveRawBloom;
  // Smooth continuous petal closing as bloom wilts, or lush bounded hydration swell when watered
  const waterBloomBoost = 1 + Math.min(0.38, waterStretch * 0.42);
  const bloomScale = witherProgress > 0
    ? Math.max(0, rawBloom * waterBloomBoost * (1 - easeInOutCubic(clamp((witherProgress - 0.08) / 0.92, 0, 1)) * 0.84))
    : easeFluidBloom(rawBloom) * waterBloomBoost;

  return {
    p0,
    p1,
    p2,
    p3,
    growth,
    witherProgress,
    bloomScale,
    bloomProgress: rawBloom,
    startT,
    cutFloatOffset,
    alpha,
  };
}

const RENDER_CACHE_VERSION = 'v7';
const glowSpriteCache = new Map<string, HTMLCanvasElement>();

function releaseCanvas(cv: HTMLCanvasElement | undefined | null): void {
  if (!cv) return;
  cv.width = 0;
  cv.height = 0;
}

function getGlowSprite(hexColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = `${RENDER_CACHE_VERSION}|${hexColor}`;
  const hit = glowSpriteCache.get(key);
  if (hit) {
    // Refresh LRU order on cache hit
    glowSpriteCache.delete(key);
    glowSpriteCache.set(key, hit);
    return hit;
  }

  const size = 128;
  const half = size / 2;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const g = cv.getContext('2d');
  if (!g) return null;

  const grad = g.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, rgba(hexColor, 0.86));
  grad.addColorStop(0.28, rgba(hexColor, 0.44));
  grad.addColorStop(0.58, rgba(hexColor, 0.13));
  grad.addColorStop(0.84, rgba(hexColor, 0.025));
  grad.addColorStop(1, rgba(hexColor, 0));

  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  if (glowSpriteCache.size >= 64) {
    const oldest = glowSpriteCache.keys().next().value;
    if (oldest !== undefined) {
      releaseCanvas(glowSpriteCache.get(oldest));
      glowSpriteCache.delete(oldest);
    }
  }
  glowSpriteCache.set(key, cv);
  return cv;
}

function drawSoftGlow(
  ctx: CanvasRenderingContext2D,
  radius: number,
  hexColor: string,
  alpha: number
): void {
  if (alpha <= 0.008 || radius <= 2) return;
  const sprite = getGlowSprite(hexColor);
  if (!sprite) return;
  const prevAlpha = ctx.globalAlpha;
  ctx.globalAlpha = prevAlpha * clamp(alpha, 0, 1);
  ctx.drawImage(sprite, -radius, -radius, radius * 2, radius * 2);
  ctx.globalAlpha = prevAlpha;
}

// Reusable typed buffers to eliminate per-stem array & object allocations every frame
const MAX_STEM_SAMPLES = 40;
const stemCenterX = new Float64Array(MAX_STEM_SAMPLES + 1);
const stemCenterY = new Float64Array(MAX_STEM_SAMPLES + 1);
const stemLeftX = new Float64Array(MAX_STEM_SAMPLES + 1);
const stemLeftY = new Float64Array(MAX_STEM_SAMPLES + 1);
const stemRightX = new Float64Array(MAX_STEM_SAMPLES + 1);
const stemRightY = new Float64Array(MAX_STEM_SAMPLES + 1);
const thornScratch: Array<{ x: number; y: number; nx: number; ny: number; tx: number; ty: number; side: number; kind: 'rose' | 'stipule' }> = [];

function drawTaperedStemSegment(
  ctx: CanvasRenderingContext2D,
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  tStart: number,
  tEnd: number,
  baseWidth: number,
  palette: GardenPalette,
  witherProgress: number,
  showSapVein: boolean,
  compact = false,
  variant: StemNode['flowerVariant'] = 'rose',
  hasFlower = true
): number {
  if (tEnd <= tStart + 0.012) return -1;
  const rawSteps = compact
    ? Math.max(12, Math.round(18 * (tEnd - tStart)))
    : Math.max(16, Math.round(28 * (tEnd - tStart)));
  const steps = Math.min(MAX_STEM_SAMPLES, rawSteps);
  thornScratch.length = 0;

  const isRoseStem = variant === 'rose' || variant === 'doodle';
  const thornIdx1 = Math.floor(steps * 0.26);
  const thornIdx2 = Math.floor(steps * 0.50);
  const thornIdx3 = Math.floor(steps * 0.74);
  const stipuleIdx = Math.floor(steps * 0.58);
  const needRoseThorns = isRoseStem && baseWidth >= 1.7 && witherProgress < 0.85;
  const needLeafyStipule = !hasFlower && !isRoseStem && baseWidth >= 1.6 && witherProgress < 0.85;

  for (let i = 0; i <= steps; i++) {
    const t = tStart + (tEnd - tStart) * (i / steps);
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    const a = mt2 * mt;
    const b = 3 * mt2 * t;
    const c = 3 * mt * t2;
    const d = t2 * t;
    const px = a * p0.x + b * p1.x + c * p2.x + d * p3.x;
    const py = a * p0.y + b * p1.y + c * p2.y + d * p3.y;

    const tanX = 3 * mt2 * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x);
    const tanY = 3 * mt2 * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y);
    const len = Math.hypot(tanX, tanY) || 1;
    const tx = tanX / len;
    const ty = tanY / len;
    const nx = -ty;
    const ny = tx;
    const organicWave = 1 + Math.sin(t * Math.PI * 3.0) * 0.08;
    const halfW =
      baseWidth *
      (0.56 * Math.pow(1 - t * 0.62, 1.15) + 0.09) *
      organicWave *
      (1 - witherProgress * 0.28);

    stemCenterX[i] = px;
    stemCenterY[i] = py;
    stemLeftX[i] = px + nx * halfW;
    stemLeftY[i] = py + ny * halfW;
    stemRightX[i] = px - nx * halfW;
    stemRightY[i] = py - ny * halfW;

    if (needRoseThorns) {
      if (i === thornIdx1) {
        thornScratch.push({ x: px, y: py, nx, ny, tx, ty, side: 1, kind: 'rose' });
      } else if (i === thornIdx2) {
        thornScratch.push({ x: px, y: py, nx, ny, tx, ty, side: -1, kind: 'rose' });
      } else if (!compact && i === thornIdx3 && tEnd > 0.78) {
        thornScratch.push({ x: px, y: py, nx, ny, tx, ty, side: 1, kind: 'rose' });
      }
    } else if (needLeafyStipule && i === stipuleIdx && tEnd > 0.62) {
      thornScratch.push({ x: px, y: py, nx, ny, tx, ty, side: 1, kind: 'stipule' });
    }
  }

  const stemFill = witherProgress > 0.02
    ? mixHex(palette.stem, '#6D5B47', clamp(witherProgress * 0.74, 0, 0.74))
    : palette.stem;

  ctx.beginPath();
  ctx.moveTo(stemLeftX[0], stemLeftY[0]);
  for (let i = 1; i <= steps; i++) ctx.lineTo(stemLeftX[i], stemLeftY[i]);
  for (let i = steps; i >= 0; i--) ctx.lineTo(stemRightX[i], stemRightY[i]);
  ctx.closePath();
  ctx.fillStyle = stemFill;
  ctx.fill();

  if (thornScratch.length > 0) {
    for (let i = 0; i < thornScratch.length; i++) {
      const th = thornScratch[i];
      if (th.kind === 'stipule') {
        // Charming V-shaped vine node stipule (like hand-inked botanical leafy shoots)
        const stLen = baseWidth * 1.65 * (1 - witherProgress * 0.35);
        ctx.strokeStyle = stemFill;
        ctx.lineWidth = Math.max(1.2, baseWidth * 0.52);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(th.x, th.y);
        ctx.lineTo(
          th.x + (th.nx * 0.82 - th.tx * 0.56) * stLen,
          th.y + (th.ny * 0.82 - th.ty * 0.56) * stLen
        );
        ctx.moveTo(th.x, th.y);
        ctx.lineTo(
          th.x + (-th.nx * 0.78 - th.tx * 0.52) * stLen * 0.86,
          th.y + (-th.ny * 0.78 - th.ty * 0.52) * stLen * 0.86
        );
        ctx.stroke();
      } else {
        // Authentic curved hooked rose prickle thorn with crisp darkened spine edge
        const s = th.side;
        const thSize = baseWidth * (variant === 'rose' ? 1.72 : 1.38) * (1 - witherProgress * 0.25);
        const bx1 = th.x - th.tx * thSize * 0.62;
        const by1 = th.y - th.ty * thSize * 0.62;
        const tipX = th.x + th.nx * thSize * 1.58 * s - th.tx * thSize * 0.68;
        const tipY = th.y + th.ny * thSize * 1.58 * s - th.ty * thSize * 0.68;
        const bx2 = th.x + th.tx * thSize * 0.72;
        const by2 = th.y + th.ty * thSize * 0.72;

        ctx.beginPath();
        ctx.moveTo(bx1, by1);
        ctx.quadraticCurveTo(
          th.x + th.nx * thSize * 0.82 * s - th.tx * thSize * 0.12,
          th.y + th.ny * thSize * 0.82 * s - th.ty * thSize * 0.12,
          tipX,
          tipY
        );
        ctx.quadraticCurveTo(
          th.x + th.nx * thSize * 0.42 * s + th.tx * thSize * 0.28,
          th.y + th.ny * thSize * 0.42 * s + th.ty * thSize * 0.28,
          bx2,
          by2
        );
        ctx.closePath();
        ctx.fillStyle = stemFill;
        ctx.fill();

        // Crisp subtle dark thorn ridge for high legibility
        ctx.strokeStyle = rgba(palette.vein, 0.58 * (1 - witherProgress * 0.5));
        ctx.lineWidth = Math.max(0.65, baseWidth * 0.18);
        ctx.lineCap = 'round';
        ctx.stroke();
      }
    }
  }

  if (showSapVein) {
    ctx.beginPath();
    ctx.moveTo(stemCenterX[0], stemCenterY[0]);
    for (let i = 1; i <= steps; i++) ctx.lineTo(stemCenterX[i], stemCenterY[i]);
    const veinAlpha = !hasFlower ? 0.46 : 0.34;
    ctx.strokeStyle = rgba(palette.line, veinAlpha * (1 - witherProgress * 0.72));
    ctx.lineWidth = Math.max(0.75, baseWidth * (!hasFlower ? 0.21 : 0.17));
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  return steps;
}

function drawTaperedStem(
  ctx: CanvasRenderingContext2D,
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  tStart: number,
  tEnd: number,
  baseWidth: number,
  palette: GardenPalette,
  glowAmount: number,
  witherProgress = 0,
  showSapVein = true,
  hasArtBreak = false,
  compact = false,
  variant: StemNode['flowerVariant'] = 'rose',
  hasFlower = true
): void {
  if (tEnd <= tStart + 0.012) return;
  void hasArtBreak;
  // Always draw continuous, unbroken, smoothly tapered botanical veins
  const tipStep = drawTaperedStemSegment(
    ctx,
    p0,
    p1,
    p2,
    p3,
    tStart,
    tEnd,
    baseWidth,
    palette,
    witherProgress,
    showSapVein,
    compact,
    variant,
    hasFlower
  );

  // Luminous sap-flow pulse + tiny growing meristem bud bead traveling up actively extending stems
  if (tipStep >= 0 && tEnd < 0.96 && tEnd > 0.08 && witherProgress < 0.1) {
    ctx.save();
    ctx.translate(stemCenterX[tipStep], stemCenterY[tipStep]);
    if (glowAmount > 0.05 && !compact) {
      drawSoftGlow(ctx, baseWidth * 4.8, palette.line, 0.52 * glowAmount);
    }
    const budR = Math.max(1.3, baseWidth * (0.48 + (1 - tEnd) * 0.25));
    ctx.fillStyle = palette.line;
    ctx.beginPath();
    ctx.arc(0, 0, budR, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Species-specific botanical leaf renderer: every single flower species has its own
 * authentic foliage silhouette, margin geometry, and venation pattern.
 */
function drawLeaf(
  ctx: CanvasRenderingContext2D,
  origin: Vec2,
  stemAngle: number,
  leafAngleOffset: number,
  length: number,
  curve: number,
  hasDewdrop: boolean,
  witherFold: number,
  palette: GardenPalette,
  showVeins = true,
  variant: StemNode['flowerVariant'] = 'rose'
): void {
  if (length < 2.2) return;
  // Leaves fold gracefully inward & droop down as they wither
  const foldedOffset = leafAngleOffset * (1 - witherFold * 0.65) + witherFold * 0.35;

  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(stemAngle + foldedOffset);

  const bendY = curve * length * (0.32 + witherFold * 0.28);
  const leafColor = witherFold > 0.02
    ? mixHex(palette.stem, '#7D664A', clamp(witherFold * 0.78, 0, 0.78))
    : palette.stem;
  const veinStroke = rgba(palette.vein, 0.78);
  const rimStroke = rgba(palette.vein, 0.52);

  if (variant === 'cosmos') {
    // Delicate wispy fern-like feathery cosmos fronds
    const len = length * 1.16;
    ctx.strokeStyle = leafColor;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1.1, len * 0.068);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, bendY * 0.55, len, bendY * 0.75);
    ctx.stroke();

    const pairs = 4;
    ctx.lineWidth = Math.max(0.85, len * 0.048);
    for (let i = 1; i <= pairs; i++) {
      const f = i / (pairs + 0.6);
      const px = len * f;
      const py = bendY * f * 0.72;
      const frondLen = len * (0.42 - f * 0.16) * (1 - witherFold * 0.35);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(
          px + frondLen * 0.58,
          py + s * frondLen * 0.42,
          px + frondLen * 0.96,
          py + s * frondLen * 0.74
        );
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (variant === 'lotus') {
    // Rounded peltate notched lily-pad / lotus leaf with radiating spokes
    const padR = length * 0.48 * (1 - witherFold * 0.26);
    const petiole = length * 0.26;
    ctx.strokeStyle = leafColor;
    ctx.lineWidth = Math.max(1.1, length * 0.07);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(petiole, bendY * 0.22);
    ctx.stroke();

    const cx = petiole + padR * 0.82;
    const cy = bendY * 0.34;
    ctx.beginPath();
    ctx.moveTo(cx - padR * 0.36, cy);
    ctx.arc(cx, cy, padR, Math.PI + 0.34, Math.PI * 3 - 0.34);
    ctx.closePath();
    ctx.fillStyle = leafColor;
    ctx.fill();
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = Math.max(0.75, length * 0.032);
    ctx.stroke();

    if (showVeins) {
      ctx.strokeStyle = veinStroke;
      ctx.lineWidth = Math.max(0.6, length * 0.028);
      for (let k = -2; k <= 2; k++) {
        const a = k * 0.52;
        ctx.beginPath();
        ctx.moveTo(cx - padR * 0.18, cy);
        ctx.lineTo(cx + Math.cos(a) * padR * 0.82, cy + Math.sin(a) * padR * 0.82);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (variant === 'tulip') {
    // Sleek sweeping lance-shaped monocot ribbon leaf with parallel longitudinal veins
    const len = length * 1.38;
    const width = length * 0.26 * (1 - witherFold * 0.32);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(len * 0.24, -width * 1.05 + bendY * 0.3, len * 0.72, -width * 0.62 + bendY * 0.9, len, bendY * 0.85);
    ctx.bezierCurveTo(len * 0.70, width * 0.52 + bendY * 0.9, len * 0.24, width * 0.95 + bendY * 0.3, 0, 0);
    ctx.closePath();
    ctx.fillStyle = leafColor;
    ctx.fill();
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = Math.max(0.65, length * 0.028);
    ctx.stroke();

    if (showVeins) {
      ctx.strokeStyle = veinStroke;
      ctx.lineWidth = Math.max(0.6, length * 0.028);
      for (const off of [-0.42, 0, 0.42]) {
        ctx.beginPath();
        ctx.moveTo(len * 0.06, width * off * 0.3);
        ctx.quadraticCurveTo(len * 0.52, width * off * 0.56 + bendY * 0.58, len * 0.90, bendY * 0.80);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (variant === 'poppy') {
    // Deeply incised feathery pinnate lobed poppy leaf
    const len = length * 1.18;
    const w = length * 0.46 * (1 - witherFold * 0.30);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.22, -w * 0.62);
    ctx.lineTo(len * 0.30, -w * 0.24);
    ctx.lineTo(len * 0.52, -w * 0.86 + bendY * 0.35);
    ctx.lineTo(len * 0.60, -w * 0.32 + bendY * 0.45);
    ctx.lineTo(len * 0.80, -w * 0.62 + bendY * 0.65);
    ctx.lineTo(len * 0.84, -w * 0.22 + bendY * 0.72);
    ctx.lineTo(len, bendY * 0.78);
    ctx.lineTo(len * 0.84, w * 0.22 + bendY * 0.72);
    ctx.lineTo(len * 0.80, w * 0.62 + bendY * 0.65);
    ctx.lineTo(len * 0.60, w * 0.32 + bendY * 0.45);
    ctx.lineTo(len * 0.52, w * 0.86 + bendY * 0.35);
    ctx.lineTo(len * 0.30, w * 0.24);
    ctx.lineTo(len * 0.22, w * 0.62);
    ctx.closePath();
    ctx.fillStyle = leafColor;
    ctx.fill();
    ctx.strokeStyle = rimStroke;
    ctx.lineWidth = Math.max(0.65, length * 0.03);
    ctx.lineJoin = 'round';
    ctx.stroke();

    if (showVeins) {
      ctx.beginPath();
      ctx.moveTo(len * 0.04, 0);
      ctx.quadraticCurveTo(len * 0.5, bendY * 0.48, len * 0.92, bendY * 0.76);
      ctx.strokeStyle = veinStroke;
      ctx.lineWidth = Math.max(0.75, length * 0.04);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  if (variant === 'peony') {
    // Lush 3-lobed compound peony leaf (central blade + twin flanking side leaflets)
    const drawLobe = (rot: number, sc: number) => {
      const l = length * sc;
      const w = l * 0.40 * (1 - witherFold * 0.30);
      ctx.save();
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(l * 0.28, -w, l * 0.74, -w * 0.68, l, 0);
      ctx.bezierCurveTo(l * 0.74, w * 0.68, l * 0.28, w, 0, 0);
      ctx.closePath();
      ctx.fillStyle = leafColor;
      ctx.fill();
      ctx.strokeStyle = rimStroke;
      ctx.lineWidth = Math.max(0.65, length * 0.028);
      ctx.stroke();
      if (showVeins) {
        ctx.beginPath();
        ctx.moveTo(l * 0.06, 0);
        ctx.lineTo(l * 0.86, 0);
        ctx.strokeStyle = veinStroke;
        ctx.lineWidth = Math.max(0.65, length * 0.034);
        ctx.stroke();
        if (l >= 11) {
          ctx.lineWidth = Math.max(0.5, length * 0.022);
          ctx.strokeStyle = rgba(palette.vein, 0.50);
          ctx.beginPath();
          for (const vt of [0.34, 0.58]) {
            const vx = l * vt;
            const vw = w * (vt < 0.45 ? 0.58 : 0.46);
            ctx.moveTo(vx, 0);
            ctx.lineTo(vx + vw * 0.8, -vw * 0.72);
            ctx.moveTo(vx, 0);
            ctx.lineTo(vx + vw * 0.8, vw * 0.72);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
    };
    drawLobe(-0.56, 0.72);
    drawLobe(0.56, 0.72);
    drawLobe(0, 1.04);
    ctx.restore();
    return;
  }

  if (variant === 'doodle' || variant === 'doodle-daisy') {
    // Expressive hand-drawn sketchbook doodle leaf with bold crisp dark ink midrib (matching user's reference!)
    const isDaisy = variant === 'doodle-daisy';
    const width = length * (isDaisy ? 0.50 : 0.44) * (1 - witherFold * 0.30);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    if (isDaisy) {
      // Soft spoon-lobed playful daisy doodle silhouette
      ctx.bezierCurveTo(length * 0.24, -width * 0.76 + bendY * 0.3, length * 0.68, -width * 1.08 + bendY * 0.8, length * 0.96, bendY * 0.70);
      ctx.quadraticCurveTo(length * 1.04, bendY * 0.74, length * 0.96, bendY * 0.78);
      ctx.bezierCurveTo(length * 0.68, width * 1.08 + bendY * 0.8, length * 0.24, width * 0.76 + bendY * 0.3, 0, 0);
    } else {
      ctx.bezierCurveTo(length * 0.30, -width * 1.02 + bendY * 0.45, length * 0.74, -width * 0.56 + bendY * 0.9, length, bendY * 0.74);
      ctx.bezierCurveTo(length * 0.72, width * 0.62 + bendY * 0.9, length * 0.30, width * 0.90 + bendY * 0.4, 0, 0);
    }
    ctx.closePath();
    ctx.fillStyle = leafColor;
    ctx.fill();

    // Bold, clean dark ink central midrib stroke (just like the reference cobalt-blue vine leaf!)
    const inkColor = getPaletteMix(palette).stemInkColor;
    ctx.beginPath();
    ctx.moveTo(length * 0.14, bendY * 0.08);
    ctx.quadraticCurveTo(length * 0.52, bendY * 0.54, length * 0.86, bendY * 0.70);
    ctx.strokeStyle = rgba(inkColor, 0.86 * (1 - witherFold * 0.4));
    ctx.lineWidth = Math.max(1.15, length * 0.068);
    ctx.lineCap = 'round';
    ctx.stroke();

    if (showVeins && length > 10) {
      // Crisp sketch lateral rib veins for both doodle & doodle-daisy leaves
      ctx.lineWidth = Math.max(0.78, length * 0.038);
      ctx.strokeStyle = rgba(inkColor, 0.72 * (1 - witherFold * 0.4));
      ctx.beginPath();
      ctx.moveTo(length * 0.36, bendY * 0.28);
      ctx.lineTo(length * 0.54, bendY * 0.36 - width * 0.42);
      ctx.moveTo(length * 0.44, bendY * 0.36);
      ctx.lineTo(length * 0.62, bendY * 0.46 + width * 0.40);
      if (length > 14) {
        ctx.moveTo(length * 0.60, bendY * 0.50);
        ctx.lineTo(length * 0.75, bendY * 0.58 - width * 0.30);
      }
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // Serrated / sculpted ovate blades: Rose (serrated sawtooth), Sakura (toothed blush), Camellia (glossy), Dahlia (sharp diamond)
  const widthFactor =
    variant === 'camellia' ? 0.54 :
    variant === 'dahlia' ? 0.38 :
    variant === 'sakura' ? 0.45 :
    0.48; // rose
  const width = length * widthFactor * (1 - witherFold * 0.34);

  if (variant === 'rose' || variant === 'dahlia') {
    // Authentic serrated toothed rose / dahlia leaflet margin
    const teeth = variant === 'rose' ? 4 : 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let i = 1; i <= teeth; i++) {
      const f0 = (i - 0.55) / (teeth + 0.5);
      const f1 = i / (teeth + 0.45);
      const env0 = Math.sin(f0 * Math.PI);
      const env1 = Math.sin(f1 * Math.PI);
      const notchScale = variant === 'rose' ? 0.82 : 0.74;
      ctx.lineTo(length * f0, -width * env0 * 1.06 + bendY * f0 * 0.78);
      ctx.lineTo(length * f1, -width * env1 * notchScale + bendY * f1 * 0.78);
    }
    ctx.lineTo(length, bendY * 0.75);
    for (let i = teeth; i >= 1; i--) {
      const f0 = (i - 0.55) / (teeth + 0.5);
      const f1 = i / (teeth + 0.45);
      const env0 = Math.sin(f0 * Math.PI);
      const env1 = Math.sin(f1 * Math.PI);
      const notchScale = variant === 'rose' ? 0.82 : 0.74;
      ctx.lineTo(length * f1, width * env1 * notchScale + bendY * f1 * 0.78);
      ctx.lineTo(length * f0, width * env0 * 1.06 + bendY * f0 * 0.78);
    }
    ctx.closePath();
  } else {
    // Smooth elliptic-ovate blade (Sakura, Camellia)
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(
      length * 0.28,
      -width + bendY * 0.45,
      length * 0.74,
      -width * (variant === 'camellia' ? 0.78 : 0.52) + bendY,
      length,
      bendY * 0.75
    );
    ctx.bezierCurveTo(
      length * 0.72,
      width * (variant === 'camellia' ? 0.78 : 0.58) + bendY,
      length * 0.28,
      width * 0.92 + bendY * 0.4,
      0,
      0
    );
    ctx.closePath();
  }

  ctx.fillStyle = leafColor;
  ctx.fill();

  // Subtle species surface accents
  if (variant === 'sakura' && witherFold < 0.35) {
    // Delicate cherry-blush tip accent
    ctx.fillStyle = rgba(palette.flower, 0.24 * (1 - witherFold));
    ctx.beginPath();
    ctx.ellipse(length * 0.74, bendY * 0.62, length * 0.22, width * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'camellia' && witherFold < 0.35) {
    // Glossy waxy specular highlight crescent on camellia foliage
    ctx.fillStyle = rgba('#FFFFFF', 0.26 * (1 - witherFold));
    ctx.beginPath();
    ctx.ellipse(length * 0.46, -width * 0.34 + bendY * 0.35, length * 0.28, width * 0.16, -0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = rimStroke;
  ctx.lineWidth = Math.max(0.7, length * 0.032);
  ctx.lineJoin = 'round';
  ctx.stroke();

  if (showVeins) {
    // Prominent central midrib vein
    ctx.beginPath();
    ctx.moveTo(length * 0.05, 0);
    ctx.quadraticCurveTo(length * 0.5, bendY * 0.62, length * 0.90, bendY * 0.74);
    ctx.strokeStyle = veinStroke;
    ctx.lineWidth = Math.max(0.85, length * 0.048);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Delicate contrasting luminous vein highlight
    ctx.beginPath();
    ctx.moveTo(length * 0.08, -length * 0.015);
    ctx.quadraticCurveTo(length * 0.5, bendY * 0.59 - length * 0.015, length * 0.82, bendY * 0.70);
    ctx.strokeStyle = rgba(palette.line, 0.24 * (1 - witherFold * 0.7));
    ctx.lineWidth = Math.max(0.5, length * 0.02);
    ctx.stroke();

    // Branching lateral leaf veins (skip tiny sub-9px leaves to keep mobile crisp & fast)
    if (length >= 8.5) {
      ctx.lineWidth = Math.max(0.55, length * 0.026);
      ctx.strokeStyle = rgba(palette.vein, 0.54);
      const veinPairs = variant === 'dahlia' ? 4 : 3;
      ctx.beginPath();
      for (let i = 1; i <= veinPairs; i++) {
        const t = i * (0.72 / (veinPairs + 0.4));
        const vx = length * t;
        const vy = bendY * (t * 0.78);
        const vLen = width * (0.62 - i * 0.09);
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx + vLen * 0.48, vy - vLen * 0.32, vx + vLen * 0.86, vy - vLen * 0.72);
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx + vLen * 0.48, vy + vLen * 0.32, vx + vLen * 0.86, vy + vLen * 0.72);
      }
      ctx.stroke();
    }
  }

  // Glistening translucent dewdrop resting on the leaf blade
  if (hasDewdrop && length > 11 && witherFold < 0.22) {
    const dx = length * 0.58;
    const dy = bendY * 0.5 - width * 0.18;
    const dr = Math.max(1.4, length * 0.075);
    ctx.fillStyle = rgba(palette.line, 0.72);
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(dx - dr * 0.32, dy - dr * 0.32, dr * 0.36, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Forked terminal leaf cluster sprouting at the tips of pure leafy vine shoots (no flower),
 * giving words a lush, natural mix of blooming flowers and graceful twin/triple leaf sprays.
 */
function drawTerminalLeafCluster(
  ctx: CanvasRenderingContext2D,
  tip: Vec2,
  stemAngle: number,
  fontSize: number,
  scale: number,
  witherProgress: number,
  palette: GardenPalette,
  showVeins: boolean,
  variant: StemNode['flowerVariant'],
  seed: number
): void {
  if (scale <= 0.05) return;
  const baseLen = fontSize * (0.162 + (seed % 5) * 0.012) * scale;
  const spread = 0.50 * (1 - witherProgress * 0.42);
  // Forked twin leaf pair (iconic V-spray with crisp midrib & lateral veins)
  drawLeaf(
    ctx,
    tip,
    stemAngle,
    -spread,
    baseLen * 1.02,
    -0.24,
    seed % 3 === 0,
    witherProgress,
    palette,
    showVeins,
    variant
  );
  drawLeaf(
    ctx,
    tip,
    stemAngle,
    spread * 1.06,
    baseLen * 0.90,
    0.26,
    false,
    witherProgress,
    palette,
    showVeins,
    variant
  );
  // Compound botanical shoots (rose / peony / dahlia) sprout a petite central terminal leaflet too
  if (variant === 'rose' || variant === 'peony' || variant === 'dahlia') {
    drawLeaf(
      ctx,
      tip,
      stemAngle,
      0.04 * (seed % 2 === 0 ? 1 : -1),
      baseLen * 0.78,
      0.10,
      false,
      witherProgress,
      palette,
      showVeins,
      variant
    );
  }
}

const MAX_TENDRIL_SAMPLES = 48;
const tendrilBufX = new Float64Array(MAX_TENDRIL_SAMPLES + 1);
const tendrilBufY = new Float64Array(MAX_TENDRIL_SAMPLES + 1);

/** Organic curling spiral vine tendril sprouting off stem nodes (graceful sweeping S-loop + tight @ curl) */
function drawTendril(
  ctx: CanvasRenderingContext2D,
  origin: Vec2,
  stemAngle: number,
  angleOffset: number,
  size: number,
  turns: number,
  progress: number,
  side: -1 | 1,
  palette: GardenPalette,
  lengthMultiplier = 1.0,
  witherProgress = 0
): void {
  const scaledSize = size * lengthMultiplier;
  if (scaledSize < 3.5 || progress <= 0.04) return;
  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(stemAngle + angleOffset + witherProgress * side * 0.48);

  const effectiveTurns = turns * (0.76 + lengthMultiplier * 0.34) + witherProgress * 0.95;
  const stemColor = witherProgress > 0.02
    ? mixHex(palette.stem, '#6D5B47', clamp(witherProgress * 0.74, 0, 0.74))
    : palette.stem;

  const steps = Math.min(44, Math.max(20, Math.round(26 * lengthMultiplier)));
  const maxStep = Math.min(MAX_TENDRIL_SAMPLES, Math.floor(steps * clamp(progress, 0, 1)));

  for (let i = 0; i <= maxStep; i++) {
    const frac = i / steps;
    const sweepForward = frac * scaledSize * (1.28 - witherProgress * 0.38);
    const sweepArchY = Math.sin(frac * Math.PI) * scaledSize * 0.24 * side;
    const curlStart = clamp((frac - 0.34) / 0.66, 0, 1);
    const curlEase = curlStart * curlStart;
    const spiralR = scaledSize * 0.34 * (1 - curlStart * 0.70) * curlStart * (1 - witherProgress * 0.24);
    const theta = curlEase * effectiveTurns * Math.PI * 2 * side - Math.PI * 0.5 * side;
    tendrilBufX[i] = sweepForward + (curlStart > 0 ? Math.cos(theta) * spiralR : 0);
    tendrilBufY[i] = sweepArchY + (curlStart > 0 ? Math.sin(theta) * spiralR : 0) + witherProgress * frac * scaledSize * 0.24;
  }

  if (maxStep >= 1) {
    ctx.strokeStyle = rgba(stemColor, 0.92);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const split = Math.max(1, Math.floor((maxStep + 1) * 0.55));
    const rootW = Math.max(1.2, Math.min(3.1, size * 0.088));

    ctx.beginPath();
    ctx.moveTo(tendrilBufX[0], tendrilBufY[0]);
    for (let i = 1; i <= split; i++) ctx.lineTo(tendrilBufX[i], tendrilBufY[i]);
    ctx.lineWidth = rootW;
    ctx.stroke();

    if (split < maxStep) {
      ctx.beginPath();
      ctx.moveTo(tendrilBufX[split], tendrilBufY[split]);
      for (let i = split + 1; i <= maxStep; i++) ctx.lineTo(tendrilBufX[i], tendrilBufY[i]);
      ctx.lineWidth = Math.max(0.85, rootW * 0.66);
      ctx.stroke();
    }
  }

  ctx.restore();
}

/** Unopened secondary lateral flower bud */
function drawFlowerBud(
  ctx: CanvasRenderingContext2D,
  origin: Vec2,
  stemAngle: number,
  angleOffset: number,
  stemLen: number,
  budSize: number,
  progress: number,
  palette: GardenPalette
): void {
  if (progress <= 0.05 || budSize < 2) return;
  const p = easeOutBack(clamp(progress, 0, 1));
  const len = stemLen * p;
  const r = budSize * p;

  ctx.save();
  ctx.translate(origin.x, origin.y);
  ctx.rotate(stemAngle + angleOffset);

  // Thin lateral pedicel
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(len * 0.5, -len * 0.16, len, 0);
  ctx.strokeStyle = palette.stem;
  ctx.lineWidth = Math.max(1.1, r * 0.24);
  ctx.lineCap = 'round';
  ctx.stroke();

  // Pointed unopened bud petal
  ctx.translate(len, 0);
  ctx.beginPath();
  ctx.moveTo(-r * 0.2, 0);
  ctx.bezierCurveTo(r * 0.25, -r * 0.72, r * 1.05, -r * 0.42, r * 1.45, 0);
  ctx.bezierCurveTo(r * 1.05, r * 0.42, r * 0.25, r * 0.72, -r * 0.2, 0);
  ctx.closePath();
  ctx.fillStyle = palette.flower;
  ctx.fill();
  ctx.strokeStyle = palette.line;
  ctx.lineWidth = Math.max(0.8, r * 0.14);
  ctx.stroke();

  // Calyx base hugging bud
  ctx.beginPath();
  ctx.moveTo(-r * 0.25, 0);
  ctx.quadraticCurveTo(r * 0.35, -r * 0.5, r * 0.62, -r * 0.24);
  ctx.quadraticCurveTo(r * 0.2, 0, r * 0.62, r * 0.24);
  ctx.quadraticCurveTo(r * 0.35, r * 0.5, -r * 0.25, 0);
  ctx.closePath();
  ctx.fillStyle = palette.stem;
  ctx.fill();

  ctx.restore();
}

/** Shared delicate botanical petal veining helper */
function drawPetalVeins(
  ctx: CanvasRenderingContext2D,
  pr: number,
  spread: number,
  color: string,
  width: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  // Central vein
  ctx.moveTo(pr * 0.14, 0);
  ctx.lineTo(pr * 0.80, 0);
  // Two graceful curved flanking veins
  ctx.moveTo(pr * 0.18, 0);
  ctx.quadraticCurveTo(pr * 0.48, -pr * spread * 0.62, pr * 0.74, -pr * spread);
  ctx.moveTo(pr * 0.18, 0);
  ctx.quadraticCurveTo(pr * 0.48, pr * spread * 0.62, pr * 0.74, pr * spread);
  ctx.stroke();
}

/**
 * Organic Curvy Sculpted Rose: lush asymmetric multi-lobe scalloped silhouette
 * with soft inner velvet depth, flowing hand-drawn rose swirl & scalloped wave calligraphy.
 */
function drawRoseFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.36;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02) {
    drawSoftGlow(ctx, radius * (2.35 + effectiveGlow * 0.62), col.flower, (isLightBg ? 0.16 : 0.42) * effectiveGlow);
  }

  // Delicate curved calyx tips cradling the scalloped rose body
  ctx.fillStyle = witherProgress > 0.02
    ? mixHex(palette.stem, '#6D5B47', clamp(witherProgress * 0.74, 0, 0.74))
    : palette.stem;
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + 0.35 + (rng() - 0.5) * 0.20;
    const sr = radius * (0.86 + rng() * 0.14) * curl;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(sr * 0.42, -sr * 0.085);
    ctx.quadraticCurveTo(sr * 0.78, -sr * 0.095, sr * 1.02, sr * 0.03);
    ctx.quadraticCurveTo(sr * 0.76, sr * 0.095, sr * 0.42, sr * 0.085);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Sculpted asymmetric multi-lobe scalloped rose cloud silhouette
  const lobeCount = 6;
  const squashY = 0.86 + rng() * 0.14;
  const lobeRadii: number[] = [];
  const lobeAngles: number[] = [];
  for (let i = 0; i < lobeCount; i++) {
    lobeAngles.push((i / lobeCount) * Math.PI * 2 + (rng() - 0.5) * 0.24 + witherProgress * 0.18);
    lobeRadii.push(radius * (0.86 + rng() * 0.24) * curl);
  }

  ctx.save();
  ctx.scale(1.06, squashY);

  // Unified lush scalloped outer cloud (continuous curved bezier lobes)
  ctx.beginPath();
  for (let i = 0; i < lobeCount; i++) {
    const a0 = lobeAngles[i];
    const a1 = lobeAngles[(i + 1) % lobeCount] + (i === lobeCount - 1 ? Math.PI * 2 : 0);
    const aMid = (a0 + a1) * 0.5;
    const r0 = lobeRadii[i];
    const r1 = lobeRadii[(i + 1) % lobeCount];
    const valleyR = Math.min(r0, r1) * (0.72 + rng() * 0.08);
    const crestR = Math.max(r0, r1) * (1.06 + rng() * 0.08);

    const sx = Math.cos(a0) * valleyR;
    const sy = Math.sin(a0) * valleyR;
    const c1x = Math.cos(a0 + (a1 - a0) * 0.26) * crestR;
    const c1y = Math.sin(a0 + (a1 - a0) * 0.26) * crestR;
    const c2x = Math.cos(a0 + (a1 - a0) * 0.74) * crestR;
    const c2y = Math.sin(a0 + (a1 - a0) * 0.74) * crestR;
    const ex = Math.cos(a1) * valleyR;
    const ey = Math.sin(a1) * valleyR;

    if (i === 0) ctx.moveTo(sx, sy);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
    void aMid;
  }
  ctx.closePath();
  ctx.fillStyle = col.flower;
  ctx.fill();

  // Soft velvet cup shading inside the lower & inner curves of the bloom
  ctx.fillStyle = rgba(col.flowerDeep, 0.34);
  ctx.beginPath();
  ctx.ellipse(0, radius * 0.14 * curl, radius * 0.64 * curl, radius * 0.46 * curl, 0.18, 0, Math.PI * 2);
  ctx.fill();

  // Subtle overlapping inner petal depth halo for richer 3D bloom dimensionality
  ctx.fillStyle = rgba(col.flower, 0.66);
  ctx.beginPath();
  ctx.ellipse(0, -radius * 0.04 * curl, radius * 0.52 * curl, radius * 0.42 * curl, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Luminous upper silk crest rim highlight along sculpted outer scalloped lobes
  ctx.fillStyle = rgba(mixHex(col.flower, '#FFFFFF', 0.48), 0.26 * (1 - witherProgress * 0.7));
  ctx.beginPath();
  ctx.ellipse(-radius * 0.20 * curl, -radius * 0.46 * curl, radius * 0.38 * curl, radius * 0.16 * curl, -0.24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = rgba(col.flowerDeep, 0.28);
  ctx.beginPath();
  ctx.arc(0, -radius * 0.04 * curl, radius * 0.33 * curl, 0, Math.PI * 2);
  ctx.fill();

  // Delicate outer contour edge definition
  ctx.strokeStyle = rgba(col.flowerDeep, 0.36);
  ctx.lineWidth = Math.max(0.7, radius * 0.03);
  ctx.stroke();

  // Hand-drawn flowing botanical rose calligraphy: continuous inner spiral + scalloped wave arcs
  const lineW = Math.max(1.0, radius * 0.056);
  ctx.strokeStyle = col.line;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Inner organic elliptic rose swirl (offset slightly upward for natural 3/4 view)
  ctx.beginPath();
  const spiralSteps = 38;
  for (let i = 0; i <= spiralSteps; i++) {
    const frac = i / spiralSteps;
    const theta = frac * 2.45 * Math.PI * 2 + 0.4;
    const wobble = 1 + Math.sin(theta * 2.5 + petalSeed) * 0.11;
    const rx = radius * 0.46 * curl * frac * wobble;
    const ry = radius * 0.36 * curl * frac * wobble;
    const x = Math.cos(theta) * rx;
    const y = -radius * 0.08 * curl + Math.sin(theta) * ry;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Graceful scalloped wave arcs framing the lower/outer rose petals
  ctx.lineWidth = Math.max(0.85, lineW * 0.88);
  for (let arc = 0; arc < 2; arc++) {
    const arcR = radius * (arc === 0 ? 0.62 : 0.78) * curl;
    const startA = arc === 0 ? 0.32 : 2.35;
    const spanA = arc === 0 ? 2.45 : 1.75;
    const scallops = arc === 0 ? 3 : 2;
    ctx.beginPath();
    const segs = 22;
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const th = startA + f * spanA;
      const wave = Math.sin(f * Math.PI * scallops) * radius * 0.075 * curl;
      const rr = arcR + wave;
      const x = Math.cos(th) * rr;
      const y = Math.sin(th) * rr * 0.88;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Opulent Ruffled Garden Peony: lush scalloped wavy-edged guard petals, layered silk
 * inner ruffles with rich cup depth, delicate creases, and a warm golden tufted stamen heart.
 */
function drawPeonyFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.35;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02 && radius > 10) {
    drawSoftGlow(ctx, radius * (2.4 + effectiveGlow * 0.6), col.flower, (isLightBg ? 0.16 : 0.42) * effectiveGlow);
  }

  const blushLight = mixHex(col.flower, col.line, 0.30);
  const blushSoft = mixHex(col.flower, col.line, 0.48);
  const goldHeart = mixHex('#F6CC5B', col.line, 0.36);

  // Subtle green sepal tips behind outer guard petals
  ctx.fillStyle = rgba(palette.stem, 0.64);
  for (let s = 0; s < 5; s++) {
    const a = (s / 5) * Math.PI * 2 + 0.4;
    const sr = radius * 0.86 * curl;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sr * 0.62, -sr * 0.14, sr, 0);
    ctx.quadraticCurveTo(sr * 0.62, sr * 0.14, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const layers = [
    { count: 6, scale: 1.08, width: 0.68, fill: col.flower, shadow: col.flowerDeep, rot: 0 },
    { count: 6, scale: 0.80, width: 0.62, fill: blushLight, shadow: col.flower, rot: 0.48 },
    { count: 5, scale: 0.52, width: 0.56, fill: blushSoft, shadow: col.flowerDeep, rot: 0.24 },
  ];

  const lineW = Math.max(0.85, radius * 0.045);
  for (let l = 0; l < layers.length; l++) {
    const layer = layers[l];
    for (let i = 0; i < layer.count; i++) {
      const a = (i / layer.count) * Math.PI * 2 + layer.rot + (rng() - 0.5) * 0.22;
      const pr = radius * layer.scale * (0.91 + rng() * 0.15) * curl;
      const pw = pr * layer.width * (1 - witherProgress * 0.24);
      const ruffle = (rng() - 0.5) * pw * 0.16;
      ctx.save();
      ctx.rotate(a);

      // Ruffled 3-crest peony petal contour
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(pr * 0.26, -pw * 0.86, pr * 0.78, -pw * 0.96, pr * 0.92, -pw * 0.42);
      ctx.quadraticCurveTo(pr * 1.08, -pw * 0.18 + ruffle, pr * 0.94, 0);
      ctx.quadraticCurveTo(pr * 1.08, pw * 0.18 - ruffle, pr * 0.92, pw * 0.42);
      ctx.bezierCurveTo(pr * 0.78, pw * 0.96, pr * 0.26, pw * 0.86, 0, 0);
      ctx.closePath();
      ctx.fillStyle = layer.fill;
      ctx.fill();

      if (l <= 1) {
        // Rich cup shadow at the base of outer & middle ruffled petals
        ctx.fillStyle = rgba(layer.shadow, 0.34);
        ctx.beginPath();
        ctx.ellipse(pr * 0.28, 0, pr * 0.28, pw * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (l === 0 && radius > 12) {
        drawPetalVeins(ctx, pr * 0.86, 0.22, rgba(col.line, 0.28), Math.max(0.5, radius * 0.018));
      }

      ctx.strokeStyle = rgba(col.line, 0.86 - l * 0.08);
      ctx.lineWidth = lineW * (1 - l * 0.10);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Warm velvety core & tufted golden peony stamen crown
  ctx.fillStyle = col.flowerDeep;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.22 * curl, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = rgba(goldHeart, 0.82);
  ctx.lineWidth = Math.max(0.6, radius * 0.024);
  for (let d = 0; d < 14; d++) {
    const da = (d / 14) * Math.PI * 2 + (rng() - 0.5) * 0.18;
    const dr = radius * (0.14 + rng() * 0.15) * curl;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(da) * dr, Math.sin(da) * dr);
    ctx.stroke();
    ctx.fillStyle = d % 2 === 0 ? goldHeart : col.line;
    ctx.beginPath();
    ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, Math.max(1.0, radius * 0.044), 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Compute muted dried-botanical color shift during flower withering so blooms visibly
 * fade from vibrant living petals into warm muted dusk tones as they curl and droop.
 */
function getEffectiveFlowerColors(palette: GardenPalette, witherProgress: number) {
  if (witherProgress <= 0.01) {
    return {
      flower: palette.flower,
      flowerDeep: palette.flowerDeep,
      line: palette.line,
      glowScale: 1,
    };
  }
  const w = clamp(witherProgress, 0, 1);
  const driedTint = '#4A3632';
  return {
    flower: mixHex(palette.flower, mixHex(palette.flowerDeep, driedTint, 0.48), w * 0.85),
    flowerDeep: mixHex(palette.flowerDeep, driedTint, w * 0.72),
    line: mixHex(palette.line, palette.flowerDeep, w * 0.58),
    glowScale: Math.max(0, 1 - w * 1.45),
  };
}

/**
 * Iconic Sacred Sculpted Lotus: layered porcelain boat-petals with luminous pale tips,
 * delicate central rib + silk fan veining, radiating golden stamen crown, and dimpled lotus pod.
 */
function drawLotusFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.35;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02 && radius > 10) {
    drawSoftGlow(ctx, radius * (2.55 + effectiveGlow * 0.65), col.flower, (isLightBg ? 0.16 : 0.45) * effectiveGlow);
  }

  const lineW = Math.max(0.85, radius * 0.042);
  const petalPorcelain = mixHex(col.flower, col.line, 0.38);
  const petalTipGlow = mixHex(col.flower, '#FFFFFF', 0.52);
  const goldPod = mixHex('#F5C84B', col.line, 0.32);

  // Pointed sacred calyx sepals framing the lotus halo
  ctx.fillStyle = rgba(palette.stem, 0.72);
  for (let s = 0; s < 6; s++) {
    const a = (s / 6) * Math.PI * 2 + Math.PI / 6;
    const sr = radius * 0.88 * curl;
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(sr * 0.42, -sr * 0.22, sr * 0.78, -sr * 0.14, sr, 0);
    ctx.bezierCurveTo(sr * 0.78, sr * 0.14, sr * 0.42, sr * 0.22, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Three crisp concentric sacred lotus petal crowns with luminous tip blush
  const tiers = [
    { count: 8, len: 1.15, width: 0.42, rot: 0, fill: col.flower, cup: col.flowerDeep, tip: petalPorcelain },
    { count: 8, len: 0.90, width: 0.40, rot: Math.PI / 8, fill: petalPorcelain, cup: col.flower, tip: petalTipGlow },
    { count: 6, len: 0.62, width: 0.38, rot: 0.22, fill: petalTipGlow, cup: col.flower, tip: '#FFFFFF' },
  ];

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    for (let i = 0; i < tier.count; i++) {
      const jitter = (rng() - 0.5) * 0.05;
      const a = (i / tier.count) * Math.PI * 2 + tier.rot + jitter;
      const pr = radius * tier.len * (0.95 + rng() * 0.08) * curl;
      const pw = pr * tier.width * (1 - witherProgress * 0.24);

      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      // Graceful boat-cupped ogive lotus petal with crisp pointed tip
      ctx.bezierCurveTo(pr * 0.24, -pw * 0.98, pr * 0.74, -pw * 0.82, pr * 1.04, 0);
      ctx.bezierCurveTo(pr * 0.74, pw * 0.82, pr * 0.24, pw * 0.98, 0, 0);
      ctx.closePath();
      ctx.fillStyle = tier.fill;
      ctx.fill();

      // Sculpted inner chalice shadow + bright porcelain outer tip highlight
      ctx.fillStyle = rgba(tier.cup, 0.38);
      ctx.beginPath();
      ctx.ellipse(pr * 0.28, 0, pr * 0.28, pw * 0.40, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = rgba(tier.tip, 0.34);
      ctx.beginPath();
      ctx.ellipse(pr * 0.74, 0, pr * 0.20, pw * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();

      // Prominent lotus central rib & delicate translucent fan veins
      if (t <= 1 && radius > 11) {
        ctx.strokeStyle = rgba(col.line, t === 0 ? 0.44 : 0.32);
        ctx.lineWidth = Math.max(0.5, radius * 0.018);
        ctx.beginPath();
        ctx.moveTo(pr * 0.10, 0);
        ctx.lineTo(pr * 0.94, 0);
        ctx.moveTo(pr * 0.16, 0);
        ctx.quadraticCurveTo(pr * 0.52, -pw * 0.44, pr * 0.84, -pw * 0.12);
        ctx.moveTo(pr * 0.16, 0);
        ctx.quadraticCurveTo(pr * 0.52, pw * 0.44, pr * 0.84, pw * 0.12);
        ctx.stroke();
      }

      ctx.strokeStyle = rgba(col.line, 0.88);
      ctx.lineWidth = lineW * (1 - t * 0.15);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Radiating golden stamen crown
  const stamenR = radius * 0.33 * curl;
  ctx.strokeStyle = rgba(goldPod, 0.85);
  ctx.lineWidth = Math.max(0.6, radius * 0.022);
  for (let k = 0; k < 16; k++) {
    const ka = (k / 16) * Math.PI * 2;
    const r0 = radius * 0.15 * curl;
    const r1 = stamenR * (0.86 + (k % 2) * 0.18);
    ctx.beginPath();
    ctx.moveTo(Math.cos(ka) * r0, Math.sin(ka) * r0);
    ctx.lineTo(Math.cos(ka) * r1, Math.sin(ka) * r1);
    ctx.stroke();
    ctx.fillStyle = k % 2 === 0 ? goldPod : col.line;
    ctx.beginPath();
    ctx.arc(Math.cos(ka) * r1, Math.sin(ka) * r1, Math.max(1.0, radius * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted sacred lotus receptacle seed pod
  ctx.fillStyle = goldPod;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.17 * curl, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = rgba(col.flowerDeep, 0.7);
  ctx.lineWidth = Math.max(0.7, radius * 0.025);
  ctx.stroke();

  ctx.fillStyle = col.flowerDeep;
  for (let k = 0; k < 6; k++) {
    const ka = (k / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(ka) * radius * 0.085 * curl, Math.sin(ka) * radius * 0.085 * curl, Math.max(0.9, radius * 0.024), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCamelliaFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.34;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02) {
    drawSoftGlow(ctx, radius * (2.2 + effectiveGlow * 0.6), col.flower, (isLightBg ? 0.16 : 0.38) * effectiveGlow);
  }

  const lineW = Math.max(0.95, radius * 0.048);
  const silkBlush = mixHex(col.flower, '#FFF5F7', isLightBg ? 0.22 : 0.36);
  const goldHeart = mixHex('#F5C84B', col.line, 0.34);
  const tiers = [
    { count: 7, scale: 1.04, offset: 0, fill: col.flower, cup: col.flowerDeep },
    { count: 7, scale: 0.78, offset: Math.PI / 7, fill: mixHex(col.flower, silkBlush, 0.48), cup: col.flowerDeep },
    { count: 6, scale: 0.52, offset: 0.24, fill: silkBlush, cup: col.flower },
    { count: 5, scale: 0.30, offset: 0.58, fill: mixHex(col.flowerDeep, col.flower, 0.42), cup: col.flowerDeep },
  ];

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tier.offset + (rng() - 0.5) * 0.05;
      const pr = radius * tier.scale * curl;
      ctx.save();
      ctx.rotate(a);
      // Heart-notched porcelain camellia petal
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(pr * 0.42, -pr * 0.56, pr * 1.05, -pr * 0.46, pr * 0.96, -pr * 0.06);
      ctx.lineTo(pr * 0.88, 0);
      ctx.lineTo(pr * 0.96, pr * 0.06);
      ctx.bezierCurveTo(pr * 1.05, pr * 0.46, pr * 0.42, pr * 0.56, 0, 0);
      ctx.closePath();
      ctx.fillStyle = tier.fill;
      ctx.fill();

      // Soft porcelain throat shadow
      ctx.fillStyle = rgba(tier.cup, 0.28);
      ctx.beginPath();
      ctx.ellipse(pr * 0.28, 0, pr * 0.24, pr * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();

      if (t <= 1) {
        drawPetalVeins(ctx, pr * 0.92, 0.18, rgba(col.line, 0.24), Math.max(0.55, radius * 0.02));
      }
      ctx.strokeStyle = rgba(col.line, 0.84 - t * 0.08);
      ctx.lineWidth = lineW * (1 - t * 0.12);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Warm golden camellia stamen rosette heart
  ctx.fillStyle = rgba(goldHeart, 0.86);
  for (let k = 0; k < 8; k++) {
    const ka = (k / 8) * Math.PI * 2;
    const kr = radius * 0.12 * curl;
    ctx.beginPath();
    ctx.arc(Math.cos(ka) * kr, Math.sin(ka) * kr, Math.max(0.95, radius * 0.036), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = col.line;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.075 * curl, 0, Math.PI * 2);
  ctx.fill();
}


/**
 * Precision Geometric Pompon Dahlia:
 * 4 alternating concentric rosette tiers of fluted quill-cupped petals with shadowed
 * tubular throats, raised radial crest ridges, luminous frosted tips, and a swirling bud core.
 */
function drawDahliaFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.35;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02 && radius > 10) {
    drawSoftGlow(ctx, radius * (2.45 + effectiveGlow * 0.6), col.flower, (isLightBg ? 0.16 : 0.44) * effectiveGlow);
  }

  const lineW = Math.max(0.75, radius * 0.036);
  const pMix = witherProgress <= 0.01 ? getPaletteMix(palette) : null;
  const midTint = pMix ? pMix.dahliaMid : mixHex(col.flower, col.line, 0.22);
  const innerTint = pMix ? pMix.dahliaInner : mixHex(col.flower, col.line, 0.40);
  const coreTint = pMix ? pMix.dahliaCore : mixHex(col.flower, '#FFFFFF', 0.28);

  const tiers = [
    { count: 16, len: 1.10, width: 0.24, rot: 0, fill: col.flower, shadow: col.flowerDeep },
    { count: 14, len: 0.87, width: 0.26, rot: Math.PI / 14, fill: midTint, shadow: col.flowerDeep },
    { count: 12, len: 0.64, width: 0.28, rot: 0.26, fill: innerTint, shadow: col.flower },
    { count: 8, len: 0.41, width: 0.31, rot: 0.54, fill: coreTint, shadow: col.flowerDeep },
  ];

  for (let t = 0; t < tiers.length; t++) {
    const tier = tiers[t];
    for (let i = 0; i < tier.count; i++) {
      const a = (i / tier.count) * Math.PI * 2 + tier.rot + (rng() - 0.5) * 0.035;
      const pr = radius * tier.len * (0.95 + rng() * 0.07) * curl;
      const pw = pr * tier.width * (1 - witherProgress * 0.22);

      ctx.save();
      ctx.rotate(a);

      // Sculpted fluted quill-spoon dahlia petal
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(pr * 0.30, -pw * 0.42, pr * 0.78, -pw * 1.18, pr * 0.96, -pw * 0.22);
      ctx.quadraticCurveTo(pr * 1.07, 0, pr * 0.96, pw * 0.22);
      ctx.bezierCurveTo(pr * 0.78, pw * 1.18, pr * 0.30, pw * 0.42, 0, 0);
      ctx.closePath();
      ctx.fillStyle = tier.fill;
      ctx.fill();

      // Deep tubular throat shadow for unmistakable 3D geometric pompon layering
      ctx.fillStyle = rgba(tier.shadow, 0.42);
      ctx.beginPath();
      ctx.ellipse(pr * 0.46, 0, pr * 0.30, pw * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Luminous inner flute highlight along petal rim
      if (t <= 2) {
        ctx.strokeStyle = rgba('#FFFFFF', 0.26 * (1 - witherProgress * 0.7));
        ctx.lineWidth = Math.max(0.45, radius * 0.016);
        ctx.beginPath();
        ctx.moveTo(pr * 0.34, -pw * 0.38);
        ctx.quadraticCurveTo(pr * 0.72, -pw * 0.62, pr * 0.96, -pw * 0.06);
        ctx.stroke();
      }

      ctx.strokeStyle = rgba(col.line, 0.80 - t * 0.07);
      ctx.lineWidth = lineW * (1 - t * 0.11);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Tightly wound golden-rimmed dahlia rosette heart
  ctx.fillStyle = col.flowerDeep;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.19 * curl, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = pMix ? pMix.dahliaGold : mixHex(col.line, '#F5CE62', 0.42);
  ctx.lineWidth = Math.max(0.85, radius * 0.036);
  ctx.beginPath();
  for (let i = 0; i <= 20; i++) {
    const f = i / 20;
    const th = f * Math.PI * 3.6;
    const rr = radius * 0.16 * curl * f;
    if (i === 0) ctx.moveTo(0, 0);
    else ctx.lineTo(Math.cos(th) * rr, Math.sin(th) * rr);
  }
  ctx.stroke();
}

/**
 * Hand-Drawn Sketchbook Doodle Blossom: expressive loose scalloped flower cloud
 * in the signature doodle-rose spirit, with playful double ink contour loops,
 * asymmetric hand-drawn spiral whorl, and delicate petal flicks.
 */
function drawDoodleFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.34;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02) {
    drawSoftGlow(ctx, radius * (2.3 + effectiveGlow * 0.55), col.flower, (isLightBg ? 0.15 : 0.40) * effectiveGlow);
  }

  const petalCount = 5 + (petalSeed % 2);
  const lineW = Math.max(1.05, radius * 0.056);

  // Expressive loose filled doodle petals
  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2 + (rng() - 0.5) * 0.24;
    const pr = radius * (0.86 + rng() * 0.24) * curl;
    const pw = pr * (0.62 + rng() * 0.14);
    ctx.save();
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(pr * 0.34, -pw * 0.85, pr * 0.98, -pw * 0.72, pr * 1.02, -pw * 0.06);
    ctx.quadraticCurveTo(pr * 1.12, pw * 0.05, pr * 0.96, pw * 0.16);
    ctx.bezierCurveTo(pr * 0.92, pw * 0.78, pr * 0.34, pw * 0.82, 0, 0);
    ctx.closePath();
    ctx.fillStyle = col.flower;
    ctx.fill();
    ctx.restore();
  }

  // Soft ink-wash inner cup blush
  ctx.fillStyle = rgba(col.flowerDeep, 0.28);
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.44 * curl, 0, Math.PI * 2);
  ctx.fill();

  // Loose double-pass sketchbook ink lines & playful petal flicks
  ctx.strokeStyle = col.line;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2 + (rng() - 0.5) * 0.18;
    const pr = radius * (0.78 + rng() * 0.18) * curl;
    ctx.save();
    ctx.rotate(a);
    // Curved scalloped doodle arc along outer petal rim
    ctx.beginPath();
    ctx.moveTo(pr * 0.38, -pr * 0.34);
    ctx.quadraticCurveTo(pr * 0.98, -pr * 0.18, pr * 0.88, pr * 0.18);
    ctx.quadraticCurveTo(pr * 0.72, pr * 0.40, pr * 0.36, pr * 0.30);
    ctx.stroke();

    // Fine sketchy inner ray ticks
    ctx.lineWidth = Math.max(0.75, lineW * 0.7);
    ctx.beginPath();
    ctx.moveTo(pr * 0.22, 0);
    ctx.quadraticCurveTo(pr * 0.46, -pr * 0.08, pr * 0.64, -pr * 0.02);
    ctx.stroke();
    ctx.lineWidth = lineW;
    ctx.restore();
  }

  // Hand-drawn loose loop-de-loop doodle spiral center
  ctx.beginPath();
  for (let i = 0; i <= 28; i++) {
    const f = i / 28;
    const th = f * 2.1 * Math.PI * 2 + 0.5;
    const r = radius * 0.34 * curl * f * (1 + Math.sin(th * 3) * 0.14);
    const x = Math.cos(th) * r;
    const y = Math.sin(th) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * Sculptural Layered Silk Tulip: rich 5-petal botanical goblet featuring a 3-sepal base,
 * twin tucked inner back chalice petals with deep cup shading, graceful broad outer wing petals
 * with inward-curling crests & silk sheen, and a sculpted central cupped heart petal.
 */
function drawTulipFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.30;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02 && radius > 10) {
    drawSoftGlow(ctx, radius * (2.4 + effectiveGlow * 0.58), col.flower, (isLightBg ? 0.15 : 0.42) * effectiveGlow);
  }

  const h = radius * 1.38 * curl;
  const w = radius * 0.98 * curl * (1 - witherProgress * 0.15);
  const lineW = Math.max(0.95, radius * 0.045);
  const pMix = witherProgress <= 0.01 ? getPaletteMix(palette) : null;
  const silkHighlight = pMix ? pMix.tulipHighlight : mixHex(col.flower, col.line, 0.32);
  const silkRim = pMix ? pMix.tulipRim : mixHex(col.flower, '#FFFFFF', 0.48);
  const calyxCol = witherProgress > 0.02
    ? mixHex(palette.stem, '#6D5B47', clamp(witherProgress * 0.72, 0, 0.72))
    : palette.stem;

  ctx.save();
  ctx.rotate(Math.PI * 0.5 + (rng() - 0.5) * 0.14);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Twin inner back-pocket chalice petals peeking cleanly between the outer petals
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, h * 0.44);
    ctx.bezierCurveTo(
      side * w * 0.42,
      h * 0.10,
      side * w * 0.64,
      -h * 0.66,
      side * w * 0.24,
      -h * 1.00
    );
    ctx.bezierCurveTo(
      side * w * 0.04,
      -h * 0.80,
      -side * w * 0.08,
      -h * 0.24,
      0,
      h * 0.44
    );
    ctx.closePath();
    ctx.fillStyle = mixHex(col.flowerDeep, col.flower, side === -1 ? 0.28 : 0.42);
    ctx.fill();
    ctx.strokeStyle = rgba(col.line, 0.76);
    ctx.lineWidth = lineW * 0.86;
    ctx.stroke();
  }

  // 2. Broad outer curved wing petals flaring roundly and curling gently inward at tips
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(0, h * 0.48);
    ctx.bezierCurveTo(
      side * w * 1.12,
      h * 0.34,
      side * w * 1.18,
      -h * 0.52,
      side * w * 0.50,
      -h * 0.92
    );
    ctx.bezierCurveTo(
      side * w * 0.22,
      -h * 0.68,
      side * w * 0.04,
      -h * 0.18,
      0,
      h * 0.48
    );
    ctx.closePath();
    ctx.fillStyle = side === -1 ? col.flower : silkHighlight;
    ctx.fill();

    // Soft upper silk sheen along wing curve
    ctx.fillStyle = rgba(silkRim, side === -1 ? 0.20 : 0.28);
    ctx.beginPath();
    ctx.ellipse(side * w * 0.54, -h * 0.20, w * 0.16, h * 0.34, side * -0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = rgba(col.line, 0.88);
    ctx.lineWidth = lineW;
    ctx.stroke();
  }

  // 3. Sculpted central heart-teardrop front petal with velvety base cup & soft rim highlight
  ctx.beginPath();
  ctx.moveTo(0, h * 0.52);
  ctx.bezierCurveTo(-w * 0.72, h * 0.28, -w * 0.60, -h * 0.56, 0, -h * 0.86);
  ctx.bezierCurveTo(w * 0.60, -h * 0.56, w * 0.72, h * 0.28, 0, h * 0.52);
  ctx.closePath();
  ctx.fillStyle = col.flower;
  ctx.fill();

  // Velvet cup base shadow
  ctx.fillStyle = rgba(col.flowerDeep, 0.38);
  ctx.beginPath();
  ctx.ellipse(0, h * 0.26, w * 0.34, h * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Luminous upper silk crest highlight
  ctx.fillStyle = rgba(silkRim, 0.28);
  ctx.beginPath();
  ctx.ellipse(-w * 0.10, -h * 0.32, w * 0.14, h * 0.24, -0.16, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = col.line;
  ctx.lineWidth = lineW;
  ctx.stroke();

  // Converging delicate longitudinal petal veins
  ctx.strokeStyle = rgba(col.line, 0.54);
  ctx.lineWidth = Math.max(0.6, lineW * 0.56);
  ctx.beginPath();
  ctx.moveTo(0, h * 0.38);
  ctx.quadraticCurveTo(w * 0.04, -h * 0.16, 0, -h * 0.70);
  ctx.moveTo(-w * 0.14, h * 0.32);
  ctx.quadraticCurveTo(-w * 0.32, -h * 0.14, -w * 0.16, -h * 0.54);
  ctx.moveTo(w * 0.14, h * 0.32);
  ctx.quadraticCurveTo(w * 0.32, -h * 0.14, w * 0.16, -h * 0.54);
  ctx.stroke();

  // 4. Sculpted 3-sepal emerald receptacle cradle at goblet base
  ctx.fillStyle = calyxCol;
  ctx.beginPath();
  ctx.moveTo(-w * 0.38, h * 0.38);
  ctx.quadraticCurveTo(-w * 0.16, h * 0.60, 0, h * 0.65);
  ctx.quadraticCurveTo(w * 0.16, h * 0.60, w * 0.38, h * 0.38);
  ctx.quadraticCurveTo(0, h * 0.48, -w * 0.38, h * 0.38);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Iconic Japanese Cherry Blossom (Sakura):
 * 5 delicate heart-notched (apical cleft) pale-silk petals radiating softly around a warm
 * ruby-crimson blossom eye gradient, fine silk veins, luminous rim glow, and 14 crisp
 * filamentous stamens tipped with golden pollen anthers.
 */
function drawSakuraFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.34;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02 && radius > 10) {
    drawSoftGlow(ctx, radius * (2.45 + effectiveGlow * 0.60), col.flower, (isLightBg ? 0.15 : 0.42) * effectiveGlow);
  }

  const lineW = Math.max(0.85, radius * 0.042);
  const petalSilk = mixHex(col.flower, '#FFF5F8', isLightBg ? 0.24 : 0.40);
  const eyeDeep = mixHex(col.flowerDeep, '#9F1239', 0.32);
  const antherGold = mixHex('#FBBF24', col.line, 0.32);

  // Subtle green-bronze sakura calyx star behind cleft gaps
  ctx.fillStyle = rgba(palette.stem, 0.58);
  for (let s = 0; s < 5; s++) {
    const sa = (s / 5) * Math.PI * 2 + Math.PI / 5;
    const sr = radius * 0.44 * curl;
    ctx.save();
    ctx.rotate(sa);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(sr * 0.55, -sr * 0.24, sr, 0);
    ctx.quadraticCurveTo(sr * 0.55, sr * 0.24, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5 signature notched Japanese Sakura petals
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + (rng() - 0.5) * 0.07;
    const pr = radius * (0.98 + rng() * 0.08) * curl;
    const pw = pr * (0.58 + rng() * 0.05) * (1 - witherProgress * 0.18);

    ctx.save();
    ctx.rotate(a);

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(pr * 0.26, -pw * 0.74, pr * 0.88, -pw * 0.94, pr * 1.02, -pw * 0.20);
    // Iconic sakura heart-shaped apical V-cleft notch
    ctx.lineTo(pr * 0.84, 0);
    ctx.lineTo(pr * 1.02, pw * 0.20);
    ctx.bezierCurveTo(pr * 0.88, pw * 0.94, pr * 0.26, pw * 0.74, 0, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? petalSilk : mixHex(petalSilk, col.flower, 0.38);
    ctx.fill();

    // Warm crimson-rose sakura eye blush at petal throat
    ctx.fillStyle = rgba(eyeDeep, 0.42);
    ctx.beginPath();
    ctx.ellipse(pr * 0.24, 0, pr * 0.24, pw * 0.26, 0, 0, Math.PI * 2);
    ctx.fill();

    // Delicate radial sakura petal crease lines
    drawPetalVeins(ctx, pr * 0.86, 0.22, rgba(col.line, 0.30), Math.max(0.5, radius * 0.018));

    ctx.strokeStyle = rgba(col.line, 0.84);
    ctx.lineWidth = lineW;
    ctx.stroke();
    ctx.restore();
  }

  // Warm blossom eye core + 14 fine radiating stamens tipped with golden anthers
  ctx.fillStyle = eyeDeep;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.15 * curl, 0, Math.PI * 2);
  ctx.fill();

  const stamenCount = 14;
  ctx.strokeStyle = rgba(col.line, 0.86);
  ctx.lineWidth = Math.max(0.6, radius * 0.022);
  for (let k = 0; k < stamenCount; k++) {
    const ka = (k / stamenCount) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const kr = radius * (0.28 + (k % 2) * 0.07) * curl;
    const kx = Math.cos(ka) * kr;
    const ky = Math.sin(ka) * kr;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(kx, ky);
    ctx.stroke();

    ctx.fillStyle = antherGold;
    ctx.beginPath();
    ctx.arc(kx, ky, Math.max(1.0, radius * 0.036), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = col.line;
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.2, radius * 0.055) * curl, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Airy Hand-Drawn Cosmos / Daisy Doodle: 8 gently notched wide petals with
 * sketchy botanical vein lines and a stippled spiral heart.
 */
function drawCosmosFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.35;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02) {
    drawSoftGlow(ctx, radius * (2.35 + effectiveGlow * 0.58), col.flower, (isLightBg ? 0.15 : 0.40) * effectiveGlow);
  }

  const petalCount = 8;
  const lineW = Math.max(0.9, radius * 0.045);

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const pr = radius * (0.94 + rng() * 0.16) * curl;
    const pw = pr * (0.31 + rng() * 0.06) * (1 - witherProgress * 0.22);

    ctx.save();
    ctx.rotate(a);
    // Iconic softly notched cosmos petal
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(pr * 0.28, -pw * 0.62, pr * 0.76, -pw * 1.15, pr * 0.98, -pw * 0.42);
    ctx.quadraticCurveTo(pr * 0.90, -pw * 0.12, pr * 1.02, 0);
    ctx.quadraticCurveTo(pr * 0.90, pw * 0.12, pr * 0.98, pw * 0.42);
    ctx.bezierCurveTo(pr * 0.76, pw * 1.15, pr * 0.28, pw * 0.62, 0, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? col.flower : mixHex(col.flower, col.line, 0.14);
    ctx.fill();

    // Hand-sketched petal rim + airy center doodle lines
    ctx.strokeStyle = rgba(col.line, 0.86);
    ctx.lineWidth = lineW;
    ctx.stroke();

    ctx.strokeStyle = rgba(col.line, 0.52);
    ctx.lineWidth = Math.max(0.6, lineW * 0.62);
    ctx.beginPath();
    ctx.moveTo(pr * 0.24, 0);
    ctx.lineTo(pr * 0.76, 0);
    ctx.moveTo(pr * 0.30, -pw * 0.18);
    ctx.lineTo(pr * 0.66, -pw * 0.32);
    ctx.moveTo(pr * 0.30, pw * 0.18);
    ctx.lineTo(pr * 0.66, pw * 0.32);
    ctx.stroke();

    ctx.restore();
  }

  // Warm stippled botanical pollen heart
  const coreR = radius * 0.26 * curl;
  ctx.fillStyle = col.flowerDeep;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = col.line;
  ctx.lineWidth = lineW;
  ctx.stroke();

  ctx.fillStyle = col.line;
  for (let d = 0; d < 9; d++) {
    const da = (d / 9) * Math.PI * 2 + 0.3;
    const dr = coreR * (d === 0 ? 0 : 0.56);
    ctx.beginPath();
    ctx.arc(Math.cos(da) * dr, Math.sin(da) * dr, Math.max(1.0, radius * 0.036), 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Sketch Daisy (Doodle): playful expressive hand-drawn daisy with slightly
 * imperfect radiating petals, loose double-pass ink contour arcs, and a
 * stippled crosshatched doodle pollen button.
 */
function drawDoodleDaisyFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.35;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02) {
    drawSoftGlow(ctx, radius * (2.25 + effectiveGlow * 0.55), col.flower, (isLightBg ? 0.15 : 0.38) * effectiveGlow);
  }

  const petalCount = 9 + (petalSeed % 3);
  const lineW = Math.max(0.95, radius * 0.05);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2 + (rng() - 0.5) * 0.18;
    const pr = radius * (0.90 + rng() * 0.22) * curl;
    const pw = pr * (0.24 + rng() * 0.06) * (1 - witherProgress * 0.22);

    ctx.save();
    ctx.rotate(a);
    // Soft hand-filled oblong daisy petal
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(pr * 0.30, -pw * 0.92, pr * 0.88, -pw * 0.88, pr, -pw * 0.05);
    ctx.quadraticCurveTo(pr * 1.07, pw * 0.04, pr * 0.98, pw * 0.14);
    ctx.bezierCurveTo(pr * 0.84, pw * 0.92, pr * 0.28, pw * 0.86, 0, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? col.flower : mixHex(col.flower, col.line, 0.12);
    ctx.fill();

    // Loose double-pass sketchbook outline offset slightly for hand-drawn charm
    ctx.strokeStyle = col.line;
    ctx.lineWidth = lineW;
    ctx.stroke();

    ctx.strokeStyle = rgba(col.line, 0.58);
    ctx.lineWidth = Math.max(0.65, lineW * 0.65);
    ctx.beginPath();
    ctx.moveTo(pr * 0.36, -pw * 0.56);
    ctx.quadraticCurveTo(pr * 0.94, -pw * 0.36, pr * 0.92, pw * 0.24);
    ctx.moveTo(pr * 0.28, 0);
    ctx.lineTo(pr * 0.66, (rng() - 0.5) * pw * 0.3);
    ctx.stroke();
    ctx.restore();
  }

  // Stippled & crosshatched sketchy button core
  const coreR = radius * 0.29 * curl;
  ctx.fillStyle = col.flowerDeep;
  ctx.beginPath();
  ctx.arc(0, 0, coreR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = col.line;
  ctx.lineWidth = lineW * 1.05;
  ctx.stroke();

  // Loose sketch crosshatch inside core
  ctx.lineWidth = Math.max(0.65, lineW * 0.62);
  ctx.beginPath();
  for (let h = -1; h <= 1; h++) {
    const off = h * coreR * 0.42;
    ctx.moveTo(-coreR * 0.58, off - coreR * 0.18);
    ctx.lineTo(coreR * 0.58, off + coreR * 0.18);
    ctx.moveTo(off - coreR * 0.18, -coreR * 0.58);
    ctx.lineTo(off + coreR * 0.18, coreR * 0.58);
  }
  ctx.stroke();
}


/**
 * Silk Poppy (Botanical): 4–5 lush crinkled translucent silk petals with undulating
 * papery rims, delicate radial crinkle veins, deep velvety basal blotches, dark stamen
 * ring, and a sculptural emerald-rimmed seed pod heart.
 */
function drawSilkPoppyFlower(
  ctx: CanvasRenderingContext2D,
  radius: number,
  petalSeed: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean,
  witherProgress = 0
): void {
  const rng = createRng(petalSeed);
  const col = getEffectiveFlowerColors(palette, witherProgress);
  const curl = 1 - witherProgress * 0.35;
  const effectiveGlow = glowAmount * col.glowScale;

  if (effectiveGlow > 0.02) {
    drawSoftGlow(ctx, radius * (2.45 + effectiveGlow * 0.62), col.flower, (isLightBg ? 0.16 : 0.44) * effectiveGlow);
  }

  const petalCount = 5;
  const lineW = Math.max(0.9, radius * 0.044);
  const silkRim = mixHex(col.flower, '#FFFFFF', 0.38);
  const blotchCol = mixHex(col.flowerDeep, '#140C10', 0.52);

  for (let i = 0; i < petalCount; i++) {
    const a = (i / petalCount) * Math.PI * 2 + (rng() - 0.5) * 0.16;
    const pr = radius * (0.96 + rng() * 0.14) * curl;
    const pw = pr * (0.76 + rng() * 0.10) * (1 - witherProgress * 0.20);

    ctx.save();
    ctx.rotate(a);
    // Broad crinkled papery silk poppy petal with gently ruffled outer rim
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(pr * 0.24, -pw * 0.78, pr * 0.74, -pw * 1.02, pr * 0.94, -pw * 0.42);
    ctx.quadraticCurveTo(pr * 1.06, -pw * 0.18, pr * 0.96, 0);
    ctx.quadraticCurveTo(pr * 1.06, pw * 0.18, pr * 0.94, pw * 0.42);
    ctx.bezierCurveTo(pr * 0.74, pw * 1.02, pr * 0.24, pw * 0.78, 0, 0);
    ctx.closePath();
    ctx.fillStyle = i % 2 === 0 ? col.flower : mixHex(col.flower, silkRim, 0.16);
    ctx.fill();

    // Signature velvety dark basal poppy blotch
    ctx.fillStyle = rgba(blotchCol, 0.48 * (1 - witherProgress * 0.45));
    ctx.beginPath();
    ctx.ellipse(pr * 0.26, 0, pr * 0.20, pw * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();

    // Translucent silk crinkle highlight along outer edge
    ctx.fillStyle = rgba(silkRim, 0.22 * (1 - witherProgress * 0.7));
    ctx.beginPath();
    ctx.ellipse(pr * 0.74, -pw * 0.18, pr * 0.16, pw * 0.28, -0.25, 0, Math.PI * 2);
    ctx.fill();

    // Delicate radial silk crinkle veins
    drawPetalVeins(ctx, pr * 0.92, 0.30, rgba(col.line, 0.32), Math.max(0.55, radius * 0.02));

    ctx.strokeStyle = rgba(col.line, 0.82);
    ctx.lineWidth = lineW;
    ctx.stroke();
    ctx.restore();
  }

  // Dark velvety stamen crown with luminous pollen anther tips
  const stCount = 14;
  ctx.lineWidth = Math.max(0.75, radius * 0.026);
  for (let s = 0; s < stCount; s++) {
    const sa = (s / stCount) * Math.PI * 2 + 0.12;
    const sr = radius * (0.28 + (s % 2) * 0.06) * curl;
    const ex = Math.cos(sa) * sr;
    const ey = Math.sin(sa) * sr;
    ctx.strokeStyle = rgba(blotchCol, 0.85);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.fillStyle = col.line;
    ctx.beginPath();
    ctx.arc(ex, ey, Math.max(1.0, radius * 0.032), 0, Math.PI * 2);
    ctx.fill();
  }

  // Sculpted poppy seed pod heart with radial star stigma lines
  const podR = radius * 0.17 * curl;
  ctx.fillStyle = witherProgress > 0.02
    ? mixHex(palette.stem, '#6D5B47', clamp(witherProgress * 0.72, 0, 0.72))
    : mixHex(palette.stem, '#1B2E22', 0.26);
  ctx.beginPath();
  ctx.arc(0, 0, podR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = col.line;
  ctx.lineWidth = Math.max(0.8, lineW * 0.78);
  ctx.stroke();

  // Radial stigma star
  ctx.strokeStyle = rgba(col.line, 0.76);
  ctx.lineWidth = Math.max(0.65, radius * 0.022);
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const ka = (k / 6) * Math.PI * 2;
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ka) * podR * 0.78, Math.sin(ka) * podR * 0.78);
  }
  ctx.stroke();
}

/**
 * Hand-Drawn Sketchbook Doodle Butterfly:
 * Charming organic rounded-scalloped ink wings with slightly offset watercolor wash fill,
 * expressive double-stroke sketch outlines, playful inner doodle swirls & polka dots,
 * cute striped doodle capsule body, and bouncy curly spiral-tipped antennae.
 */
function drawButterfly(
  ctx: CanvasRenderingContext2D,
  b: Butterfly,
  palette: GardenPalette,
  pMix?: PaletteMixCache
): void {
  const flapFore = Math.cos(b.flapPhase);
  const flapHind = Math.cos(b.flapPhase - 0.34);
  const foreScale = 0.24 + Math.abs(flapFore) * 0.76;
  const hindScale = 0.28 + Math.abs(flapHind) * 0.72;
  const s = b.size * 1.24;

  const mix = pMix ?? getPaletteMix(palette);
  const isLightBg = mix.isLightBg;
  const wingWash = mixHex(b.hueTint, palette.flower, 0.34);
  const hindWash = mix.butterflyHindWash;
  const inkLine = mix.butterflyInkLine;
  const accentDot = mix.butterflyAccentDot;
  const strokeW = Math.max(1.25, s * 0.068);

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);

  // Soft warm doodle aura
  drawSoftGlow(ctx, s * 2.1, wingWash, isLightBg ? 0.14 : 0.28);

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (const side of [-1, 1]) {
    // ── 1. Rounded Doodle Hindwing ──
    ctx.save();
    ctx.scale(1, side * hindScale);

    // Slightly offset watercolor wash for hand-printed sketchbook charm
    ctx.beginPath();
    ctx.moveTo(-s * 0.04, -s * 0.02);
    ctx.bezierCurveTo(-s * 0.18, -s * 0.84, -s * 0.88, -s * 0.90, -s * 0.96, -s * 0.42);
    ctx.bezierCurveTo(-s * 1.00, -s * 0.14, -s * 0.64, -s * 0.02, -s * 0.04, -s * 0.02);
    ctx.closePath();
    ctx.fillStyle = rgba(hindWash, isLightBg ? 0.82 : 0.76);
    ctx.fill();

    // Primary hand-sketched ink outline
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = strokeW;
    ctx.stroke();

    // Subtle loose double-ink sketch echo along outer curve
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, -s * 0.16);
    ctx.bezierCurveTo(-s * 0.34, -s * 0.76, -s * 0.82, -s * 0.80, -s * 0.88, -s * 0.38);
    ctx.strokeStyle = rgba(inkLine, 0.44);
    ctx.lineWidth = strokeW * 0.56;
    ctx.stroke();

    // Playful doodle polka dot + tiny heart/teardrop accent inside hindwing
    ctx.fillStyle = rgba(accentDot, 0.88);
    ctx.beginPath();
    ctx.arc(-s * 0.56, -s * 0.44, Math.max(1.4, s * 0.105), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = strokeW * 0.55;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-s * 0.74, -s * 0.25, Math.max(0.95, s * 0.052), 0, Math.PI * 2);
    ctx.fillStyle = inkLine;
    ctx.fill();

    ctx.restore();

    // ── 2. Expressive Rounded Doodle Forewing ──
    ctx.save();
    ctx.scale(1, side * foreScale);

    // Offset painted wash silhouette
    ctx.beginPath();
    ctx.moveTo(s * 0.04, 0);
    ctx.bezierCurveTo(s * 0.18, -s * 1.02, s * 0.96, -s * 1.18, s * 1.16, -s * 0.60);
    ctx.bezierCurveTo(s * 1.24, -s * 0.28, s * 0.86, -s * 0.08, s * 0.04, 0);
    ctx.closePath();
    ctx.fillStyle = rgba(wingWash, isLightBg ? 0.86 : 0.82);
    ctx.fill();

    // Bold expressive hand-drawn ink outline
    ctx.strokeStyle = inkLine;
    ctx.lineWidth = strokeW;
    ctx.stroke();

    // Loose sketchy secondary accent arc
    ctx.beginPath();
    ctx.moveTo(s * 0.20, -s * 0.18);
    ctx.bezierCurveTo(s * 0.36, -s * 0.92, s * 0.90, -s * 1.04, s * 1.08, -s * 0.56);
    ctx.strokeStyle = rgba(inkLine, 0.45);
    ctx.lineWidth = strokeW * 0.54;
    ctx.stroke();

    // Charming hand-drawn spiral doodle swirl inside each forewing
    ctx.beginPath();
    const swCx = s * 0.64;
    const swCy = -s * 0.52;
    for (let i = 0; i <= 18; i++) {
      const f = i / 18;
      const th = f * 1.65 * Math.PI * 2 + 0.4;
      const rr = s * 0.22 * f;
      const sx = swCx + Math.cos(th) * rr;
      const sy = swCy + Math.sin(th) * rr * 0.85;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.strokeStyle = rgba(inkLine, 0.82);
    ctx.lineWidth = strokeW * 0.68;
    ctx.stroke();

    // Playful tiny doodle wing-tip dots
    ctx.fillStyle = accentDot;
    ctx.beginPath();
    ctx.arc(s * 0.94, -s * 0.62, Math.max(1.1, s * 0.068), 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s * 0.96, -s * 0.36, Math.max(0.9, s * 0.048), 0, Math.PI * 2);
    ctx.fill();

    // Short sketchy rib dashes radiating from wing root
    ctx.strokeStyle = rgba(inkLine, 0.62);
    ctx.lineWidth = strokeW * 0.52;
    ctx.beginPath();
    ctx.moveTo(s * 0.14, -s * 0.08);
    ctx.lineTo(s * 0.44, -s * 0.28);
    ctx.moveTo(s * 0.18, -s * 0.04);
    ctx.lineTo(s * 0.52, -s * 0.14);
    ctx.stroke();

    ctx.restore();
  }

  // ── 3. Cute Hand-Sketched Striped Body, Head & Curly Spiral Doodle Antennae ──
  ctx.fillStyle = isLightBg ? '#181820' : palette.flowerDeep;
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = strokeW * 0.85;

  // Plump tapered doodle capsule body
  ctx.beginPath();
  ctx.ellipse(-s * 0.10, 0, s * 0.40, s * 0.095, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cute doodle stripe ticks across abdomen
  ctx.strokeStyle = rgba(isLightBg ? '#FFFFFF' : palette.line, 0.72);
  ctx.lineWidth = strokeW * 0.48;
  for (const bx of [-0.30, -0.18, -0.06]) {
    ctx.beginPath();
    ctx.moveTo(s * bx, -s * 0.068);
    ctx.lineTo(s * bx, s * 0.068);
    ctx.stroke();
  }

  // Round doodle head
  ctx.fillStyle = isLightBg ? '#181820' : palette.flowerDeep;
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = strokeW * 0.85;
  ctx.beginPath();
  ctx.arc(s * 0.36, 0, s * 0.098, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bouncy curly spiral-tipped doodle antennae
  ctx.strokeStyle = inkLine;
  ctx.lineWidth = strokeW * 0.72;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 0.42, side * s * 0.036);
    ctx.bezierCurveTo(
      s * 0.62,
      side * s * 0.10,
      s * 0.76,
      side * s * 0.30,
      s * 0.68,
      side * s * 0.36
    );
    ctx.quadraticCurveTo(
      s * 0.59,
      side * s * 0.38,
      s * 0.63,
      side * s * 0.29
    );
    ctx.stroke();
  }

  ctx.restore();
}


/** Liquid Chrome metallic typography shader */
function drawChromeLetter(
  ctx: CanvasRenderingContext2D,
  char: string,
  drawX: number,
  drawY: number,
  fontSize: number,
  now: number,
  palette: GardenPalette,
  isLightBg: boolean,
  witherProgress: number,
  pMix: PaletteMixCache
): void {
  const topY = drawY - fontSize * 0.84;
  const botY = drawY + fontSize * 0.14;
  const fade = Math.max(0.2, 1 - witherProgress * 0.8);
  const shift = Math.sin(now * 0.0014 + drawX * 0.008) * 0.08;
  const midA = clamp(0.42 + shift, 0.2, 0.65);
  const midB = clamp(0.50 + shift, 0.28, 0.74);

  const grad = ctx.createLinearGradient(drawX, topY, drawX, botY);
  grad.addColorStop(0, '#FFFFFF');
  grad.addColorStop(0.24, pMix.chromeMidA);
  grad.addColorStop(midA, isLightBg ? '#334155' : '#1E293B');
  grad.addColorStop(midB, '#FFFFFF');
  grad.addColorStop(0.76, mixHex(palette.flower, '#CBD5E1', 0.58));
  grad.addColorStop(1, pMix.chromeBot);

  ctx.fillStyle = grad;
  ctx.fillText(char, drawX, drawY);

  ctx.lineWidth = Math.max(1.1, fontSize * 0.014);
  ctx.strokeStyle = rgba('#FFFFFF', (isLightBg ? 0.75 : 0.84) * fade);
  ctx.strokeText(char, drawX - 0.6, drawY - 0.6);
  ctx.strokeStyle = rgba(isLightBg ? '#0F172A' : palette.line, 0.45 * fade);
  ctx.strokeText(char, drawX + 0.6, drawY + 0.6);
}

/** Iridescent Holographic Prism typography shader */
function drawPrismLetter(
  ctx: CanvasRenderingContext2D,
  char: string,
  drawX: number,
  drawY: number,
  width: number,
  fontSize: number,
  now: number,
  palette: GardenPalette,
  isLightBg: boolean,
  witherProgress: number,
  pMix: PaletteMixCache
): void {
  const w = Math.max(fontSize * 0.44, width);
  const shift = Math.max(1.6, fontSize * 0.017);
  const fade = Math.max(0.2, 1 - witherProgress * 0.8);
  const shimmer = Math.sin(now * 0.002 + drawX * 0.012) * 0.5 + 0.5;

  ctx.lineWidth = Math.max(1.2, fontSize * 0.016);
  ctx.strokeStyle = rgba('#38BDF8', (isLightBg ? 0.55 : 0.72) * fade);
  ctx.strokeText(char, drawX - shift, drawY - shift * 0.35);

  ctx.strokeStyle = rgba(palette.flower, (isLightBg ? 0.55 : 0.72) * fade);
  ctx.strokeText(char, drawX + shift, drawY + shift * 0.35);

  const grad = ctx.createLinearGradient(drawX, drawY - fontSize * 0.82, drawX + w, drawY + fontSize * 0.12);
  grad.addColorStop(0, isLightBg ? pMix.prismTopLight : pMix.prismTopDark);
  grad.addColorStop(0.35 + shimmer * 0.15, '#FFFFFF');
  grad.addColorStop(0.68, pMix.prismPink);
  grad.addColorStop(1, pMix.prismViolet);

  ctx.fillStyle = grad;
  ctx.fillText(char, drawX, drawY);
  ctx.strokeStyle = rgba('#FFFFFF', 0.72 * fade);
  ctx.lineWidth = Math.max(0.85, fontSize * 0.01);
  ctx.strokeText(char, drawX, drawY);
}

/** Sculpted Blind-Emboss Letterpress typography shader */
function drawEmbossLetter(
  ctx: CanvasRenderingContext2D,
  char: string,
  drawX: number,
  drawY: number,
  fontSize: number,
  palette: GardenPalette,
  isLightBg: boolean,
  witherProgress: number,
  pMix: PaletteMixCache
): void {
  const depth = Math.max(1.8, fontSize * 0.019);
  const fade = Math.max(0.2, 1 - witherProgress * 0.75);

  ctx.fillStyle = isLightBg
    ? rgba('#FFFFFF', 0.92 * fade)
    : rgba('#FFFFFF', 0.34 * fade);
  ctx.fillText(char, drawX - depth, drawY - depth);

  ctx.fillStyle = isLightBg
    ? rgba('#0F172A', 0.24 * fade)
    : rgba('#000000', 0.72 * fade);
  ctx.fillText(char, drawX + depth, drawY + depth);

  ctx.fillStyle = isLightBg ? pMix.embossLightFill : pMix.embossDarkFill;
  ctx.fillText(char, drawX, drawY);

  ctx.strokeStyle = rgba(palette.text, (isLightBg ? 0.24 : 0.34) * fade);
  ctx.lineWidth = Math.max(0.8, fontSize * 0.009);
  ctx.strokeText(char, drawX, drawY);
}

/** Bioluminescent Neon Halo Glow typography shader */
function drawNeonGlowLetter(
  ctx: CanvasRenderingContext2D,
  char: string,
  drawX: number,
  drawY: number,
  width: number,
  fontSize: number,
  palette: GardenPalette,
  isLightBg: boolean,
  glowAmount: number,
  witherProgress: number,
  pMix: PaletteMixCache
): void {
  const w = Math.max(fontSize * 0.42, width);
  const fade = Math.max(0.15, 1 - witherProgress * 0.85);
  const haloColor = isLightBg ? palette.flower : palette.line;

  ctx.save();
  ctx.translate(drawX + w * 0.5, drawY - fontSize * 0.34);
  drawSoftGlow(ctx, fontSize * 0.72, haloColor, (isLightBg ? 0.22 : 0.38) * Math.max(0.4, glowAmount) * fade);
  ctx.restore();

  ctx.lineWidth = Math.max(2.6, fontSize * 0.036);
  ctx.strokeStyle = rgba(haloColor, (isLightBg ? 0.30 : 0.46) * fade);
  ctx.strokeText(char, drawX, drawY);

  ctx.lineWidth = Math.max(1.4, fontSize * 0.017);
  ctx.strokeStyle = rgba(palette.flower, (isLightBg ? 0.55 : 0.72) * fade);
  ctx.strokeText(char, drawX, drawY);

  ctx.fillStyle = isLightBg ? palette.text : pMix.neonCore;
  ctx.fillText(char, drawX, drawY);
}

// ── Offscreen Cached Ambient Radial Backdrop ──
const backdropCache = new Map<string, HTMLCanvasElement>();

function getBackdropCanvas(
  width: number,
  height: number,
  palette: GardenPalette,
  glow: number,
  disableAmbientBg: boolean | undefined,
  pMix: PaletteMixCache
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const qGlow = Math.round(glow * 100);
  const key = `${RENDER_CACHE_VERSION}|${width}x${height}|${palette.bg}|${palette.flower}|${palette.stem}|${palette.line}|${qGlow}|${disableAmbientBg ? 1 : 0}`;
  const hit = backdropCache.get(key);
  if (hit) {
    backdropCache.delete(key);
    backdropCache.set(key, hit);
    return hit;
  }

  const cv = document.createElement('canvas');
  cv.width = width;
  cv.height = height;
  const g = cv.getContext('2d');
  if (!g) return null;

  g.fillStyle = palette.bg;
  g.fillRect(0, 0, width, height);

  if (!disableAmbientBg && glow > 0.02) {
    const { isLightBg, bridge, warmMix, coolMix, auraCore } = pMix;
    const maxDim = Math.max(width, height);

    const g1 = g.createRadialGradient(width * 0.18, height * 0.18, 0, width * 0.18, height * 0.18, maxDim * 0.72);
    g1.addColorStop(0, rgba(palette.flower, (isLightBg ? 0.13 : 0.26) * glow));
    g1.addColorStop(0.32, rgba(warmMix, (isLightBg ? 0.08 : 0.15) * glow));
    g1.addColorStop(0.62, rgba(bridge, (isLightBg ? 0.03 : 0.06) * glow));
    g1.addColorStop(1, rgba(palette.flower, 0));
    g.fillStyle = g1;
    g.fillRect(0, 0, width, height);

    const g2 = g.createRadialGradient(width * 0.82, height * 0.82, 0, width * 0.82, height * 0.82, maxDim * 0.70);
    g2.addColorStop(0, rgba(palette.stem, (isLightBg ? 0.12 : 0.24) * glow));
    g2.addColorStop(0.34, rgba(coolMix, (isLightBg ? 0.07 : 0.14) * glow));
    g2.addColorStop(0.64, rgba(bridge, (isLightBg ? 0.03 : 0.05) * glow));
    g2.addColorStop(1, rgba(palette.stem, 0));
    g.fillStyle = g2;
    g.fillRect(0, 0, width, height);

    const g3 = g.createRadialGradient(width * 0.50, height * 0.48, 0, width * 0.50, height * 0.48, maxDim * 0.56);
    g3.addColorStop(0, rgba(auraCore, (isLightBg ? 0.08 : 0.16) * glow));
    g3.addColorStop(0.38, rgba(palette.line, (isLightBg ? 0.04 : 0.08) * glow));
    g3.addColorStop(1, rgba(bridge, 0));
    g.fillStyle = g3;
    g.fillRect(0, 0, width, height);
  }

  if (backdropCache.size >= 3) {
    const firstKey = backdropCache.keys().next().value;
    if (firstKey !== undefined) {
      releaseCanvas(backdropCache.get(firstKey));
      backdropCache.delete(firstKey);
    }
  }
  backdropCache.set(key, cv);
  return cv;
}

// ── 2x Supersampled Steady-State Flower Sprite Cache ──
interface FlowerHeadSprite {
  canvas: HTMLCanvasElement;
  half: number;
  baseR: number;
}

const flowerSpriteCache = new Map<string, FlowerHeadSprite>();

function paintVariantGlow(
  ctx: CanvasRenderingContext2D,
  variant: StemNode['flowerVariant'],
  r: number,
  palette: GardenPalette,
  glowBoost: number,
  isLightBg: boolean,
  witherProgress: number
): void {
  const glowScale = witherProgress <= 0.01 ? 1 : Math.max(0, 1 - clamp(witherProgress, 0, 1) * 1.45);
  const eff = glowBoost * glowScale;
  if (eff <= 0.02) return;

  const glowCol = witherProgress <= 0.01 ? palette.flower : getEffectiveFlowerColors(palette, witherProgress).flower;

  switch (variant) {
    case 'sakura':
      if (r > 10) drawSoftGlow(ctx, r * (2.45 + eff * 0.60), glowCol, (isLightBg ? 0.15 : 0.42) * eff);
      break;
    case 'doodle':
      drawSoftGlow(ctx, r * (2.3 + eff * 0.55), glowCol, (isLightBg ? 0.15 : 0.40) * eff);
      break;
    case 'doodle-daisy':
      drawSoftGlow(ctx, r * (2.25 + eff * 0.55), glowCol, (isLightBg ? 0.15 : 0.38) * eff);
      break;
    case 'tulip':
      if (r > 10) drawSoftGlow(ctx, r * (2.4 + eff * 0.58), glowCol, (isLightBg ? 0.15 : 0.42) * eff);
      break;
    case 'poppy':
      drawSoftGlow(ctx, r * (2.45 + eff * 0.62), glowCol, (isLightBg ? 0.16 : 0.44) * eff);
      break;
    case 'cosmos':
      drawSoftGlow(ctx, r * (2.35 + eff * 0.58), glowCol, (isLightBg ? 0.15 : 0.40) * eff);
      break;
    case 'peony':
      if (r > 10) drawSoftGlow(ctx, r * (2.4 + eff * 0.6), glowCol, (isLightBg ? 0.16 : 0.42) * eff);
      break;
    case 'lotus':
      if (r > 10) drawSoftGlow(ctx, r * (2.55 + eff * 0.65), glowCol, (isLightBg ? 0.16 : 0.45) * eff);
      break;
    case 'camellia':
      drawSoftGlow(ctx, r * (2.2 + eff * 0.6), glowCol, (isLightBg ? 0.16 : 0.38) * eff);
      break;
    case 'dahlia':
      if (r > 10) drawSoftGlow(ctx, r * (2.45 + eff * 0.6), glowCol, (isLightBg ? 0.16 : 0.44) * eff);
      break;
    default:
      drawSoftGlow(ctx, r * (2.35 + eff * 0.62), glowCol, (isLightBg ? 0.16 : 0.42) * eff);
      break;
  }
}

function drawFlowerBody(
  ctx: CanvasRenderingContext2D,
  variant: StemNode['flowerVariant'],
  r: number,
  petalSeed: number,
  palette: GardenPalette,
  isLightBg: boolean,
  witherProgress: number
): void {
  switch (variant) {
    case 'sakura':
      drawSakuraFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'doodle':
      drawDoodleFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'doodle-daisy':
      drawDoodleDaisyFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'tulip':
      drawTulipFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'poppy':
      drawSilkPoppyFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'cosmos':
      drawCosmosFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'peony':
      drawPeonyFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'lotus':
      drawLotusFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'camellia':
      drawCamelliaFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    case 'dahlia':
      drawDahliaFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
    default:
      drawRoseFlower(ctx, r, petalSeed, palette, 0, isLightBg, witherProgress);
      break;
  }
}

function getFlowerHeadSprite(
  variant: StemNode['flowerVariant'],
  baseRadius: number,
  petalSeed: number,
  palette: GardenPalette,
  isLightBg: boolean,
  compact = false
): FlowerHeadSprite | null {
  if (typeof document === 'undefined') return null;
  // Quantize sprite radius to 2px steps so dynamic typing font-scaling gets high cache hit rates
  const baseR = Math.max(6, Math.round(baseRadius / 2) * 2);
  const ss = compact ? 1.5 : 2;
  const key = `${RENDER_CACHE_VERSION}|${variant}|${palette.id}|${palette.flower}|${palette.flowerDeep}|${palette.stem}|${palette.line}|${petalSeed}|${baseR}|${isLightBg ? 1 : 0}|${ss}`;
  const hit = flowerSpriteCache.get(key);
  if (hit) {
    // Refresh LRU order so active blooms stay hot in cache
    flowerSpriteCache.delete(key);
    flowerSpriteCache.set(key, hit);
    return hit;
  }

  const half = Math.ceil(baseR * 1.65) + 6;
  const cv = document.createElement('canvas');
  cv.width = Math.round(half * 2 * ss);
  cv.height = Math.round(half * 2 * ss);
  const g = cv.getContext('2d');
  if (!g) return null;

  g.setTransform(ss, 0, 0, ss, half * ss, half * ss);
  drawFlowerBody(g, variant, baseR, petalSeed, palette, isLightBg, 0);

  const maxSprites = compact ? 84 : 150;
  if (flowerSpriteCache.size >= maxSprites) {
    const oldest = flowerSpriteCache.keys().next().value;
    if (oldest !== undefined) {
      releaseCanvas(flowerSpriteCache.get(oldest)?.canvas);
      flowerSpriteCache.delete(oldest);
    }
  }
  const entry: FlowerHeadSprite = { canvas: cv, half, baseR };
  flowerSpriteCache.set(key, entry);
  return entry;
}

/** Explicitly release offscreen GPU canvas caches (useful on memory pressure or unmount) */
export function clearRenderCaches(): void {
  for (const cv of glowSpriteCache.values()) releaseCanvas(cv);
  glowSpriteCache.clear();
  for (const cv of backdropCache.values()) releaseCanvas(cv);
  backdropCache.clear();
  for (const sp of flowerSpriteCache.values()) releaseCanvas(sp.canvas);
  flowerSpriteCache.clear();
}

type QueuedStem = {
  letter: GardenLetter;
  stem: StemNode;
  geom: ComputedStemGeometry;
};

type QueuedFlower = {
  tip: Vec2;
  angle: number;
  baseRadius: number;
  radius: number;
  variant: StemNode['flowerVariant'];
  petalSeed: number;
  id: number;
  alpha: number;
  witherProgress: number;
  bloomProgress: number;
  waterLevel?: number;
  lastWateredAt?: number;
};

/**
 * Render unified world-space parabolic liquid jets pouring from the 5 exact brass sprinkler rose holes,
 * shimmering water droplets with clamped liquid trails, and elliptical impact ripples.
 */
function drawWaterEffects(
  ctx: CanvasRenderingContext2D,
  waterDrops: WaterDrop[] | undefined,
  waterSplashes: WaterSplash[] | undefined,
  wateringTool: WateringToolState | null | undefined,
  palette: GardenPalette,
  pMix: PaletteMixCache,
  now: number
): void {
  const isLightBg = pMix.isLightBg;
  const dropCore = pMix.waterDropCore;
  const ringCol = pMix.waterRingCol;

  // 1. Coherent near-nozzle parabolic liquid jets computed in world space using exact droplet gravity
  if (wateringTool && wateringTool.visible) {
    const pose = getWateringCanPose(wateringTool, now);
    if (pose.pourBlend > 0.03) {
      const holes = getWateringCanRoseHoles(pose.x, pose.y, pose.tilt, pose.scale, REUSABLE_ROSE_HOLES);
      const center = holes[2];

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Soft translucent mist shimmer right outside the perforated brass face
      ctx.save();
      ctx.translate(center.x + center.dirX * 11 * pose.scale, center.y + center.dirY * 11 * pose.scale);
      drawSoftGlow(ctx, 16 * pose.pourBlend, dropCore, (isLightBg ? 0.14 : 0.24) * pose.pourBlend);
      ctx.restore();

      const steps = 6;
      const bodyStrokeBase = rgba(dropCore, (isLightBg ? 0.56 : 0.68) * pose.pourBlend);
      const tailStrokeBase = rgba(dropCore, (isLightBg ? 0.22 : 0.28) * pose.pourBlend);
      const hiStroke = rgba('#FFFFFF', 0.48 * pose.pourBlend);
      for (let hi = 0; hi < holes.length; hi++) {
        const h = holes[hi];
        const vx = h.dirX * WATER_JET_SPEED;
        const vy = h.dirY * WATER_JET_SPEED;
        const perpX = -h.dirY;
        const perpY = h.dirX;
        const maxT = (0.118 + (hi % 2) * 0.022) * pose.pourBlend;
        const midIdx = 4;
        const baseLW = (1.75 - Math.abs(h.slot) * 0.25) * pose.scale;

        // Upper coherent aqua stream (steps 0..4) — zero per-frame gradient allocations
        ctx.beginPath();
        ctx.moveTo(h.x, h.y);
        let splitX = h.x;
        let splitY = h.y;
        for (let s = 1; s <= midIdx; s++) {
          const frac = s / steps;
          const t = maxT * frac;
          const wave = Math.sin(now * 0.024 + hi * 1.55 + frac * 4.4) * 0.72 * frac;
          const px = h.x + vx * t + perpX * wave;
          const py = h.y + vy * t + 0.5 * WATER_GRAVITY * t * t + perpY * wave;
          ctx.lineTo(px, py);
          if (s === midIdx) {
            splitX = px;
            splitY = py;
          }
        }
        ctx.strokeStyle = bodyStrokeBase;
        ctx.lineWidth = baseLW;
        ctx.stroke();

        // Feathering lower jet tail (steps 4..6)
        ctx.beginPath();
        ctx.moveTo(splitX, splitY);
        for (let s = midIdx + 1; s <= steps; s++) {
          const frac = s / steps;
          const t = maxT * frac;
          const wave = Math.sin(now * 0.024 + hi * 1.55 + frac * 4.4) * 0.72 * frac;
          const px = h.x + vx * t + perpX * wave;
          const py = h.y + vy * t + 0.5 * WATER_GRAVITY * t * t + perpY * wave;
          ctx.lineTo(px, py);
        }
        ctx.strokeStyle = tailStrokeBase;
        ctx.lineWidth = baseLW * 0.76;
        ctx.stroke();

        // Inner bright specular liquid highlight filament along upper 62%
        const hiMaxT = maxT * 0.62;
        ctx.beginPath();
        ctx.moveTo(h.x, h.y);
        for (let s = 1; s <= 3; s++) {
          const frac = s / 3;
          const t = hiMaxT * frac;
          const wave = Math.sin(now * 0.024 + hi * 1.55 + frac * 2.9) * 0.42 * frac;
          const px = h.x + vx * t + perpX * wave;
          const py = h.y + vy * t + 0.5 * WATER_GRAVITY * t * t + perpY * wave;
          ctx.lineTo(px, py);
        }
        ctx.strokeStyle = hiStroke;
        ctx.lineWidth = 0.7 * pose.scale;
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2. Elliptical water impact ripples & bouncing micro-splash beads
  if (waterSplashes && waterSplashes.length > 0) {
    ctx.save();
    for (let i = 0; i < waterSplashes.length; i++) {
      const sp = waterSplashes[i];
      const frac = clamp(sp.life / sp.maxLife, 0, 1);
      const fade = (1 - frac) * (1 - frac);
      if (fade <= 0.015) continue;

      if (sp.kind === 'ring') {
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, sp.radius, sp.radius * 0.56, 0, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(ringCol, fade * (isLightBg ? 0.54 : 0.72));
        ctx.lineWidth = Math.max(0.75, (1 - frac) * 2.15);
        ctx.stroke();

        if (sp.radius > 7) {
          ctx.beginPath();
          ctx.ellipse(sp.x, sp.y, sp.radius * 0.58, sp.radius * 0.32, 0, 0, Math.PI * 2);
          ctx.strokeStyle = rgba('#FFFFFF', fade * (isLightBg ? 0.32 : 0.48));
          ctx.lineWidth = Math.max(0.55, (1 - frac) * 1.15);
          ctx.stroke();
        }
      } else {
        const r = Math.max(0.95, sp.radius * (1 - frac * 0.32));
        ctx.fillStyle = rgba(dropCore, fade * 0.82);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = rgba('#FFFFFF', fade * 0.88);
        ctx.beginPath();
        ctx.arc(sp.x - r * 0.25, sp.y - r * 0.25, r * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 3. Parabolic water droplets breaking smoothly off the coherent streams
  if (waterDrops && waterDrops.length > 0) {
    ctx.save();
    for (let i = 0; i < waterDrops.length; i++) {
      const d = waterDrops[i];
      const frac = clamp(d.life / d.maxLife, 0, 1);
      const fadeIn = clamp(frac * 9, 0, 1);
      const fadeOut = 1 - Math.pow(frac, 2.0);
      const alpha = d.alpha * fadeIn * fadeOut;
      if (alpha <= 0.02) continue;

      const angle = Math.atan2(d.vy, d.vx);
      const speed = Math.hypot(d.vx, d.vy);
      const len = d.radius * d.stretch * clamp(speed / 195, 0.92, 2.35);
      const wid = d.radius * 0.74;

      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(angle);

      // Soft aqua motion tail strictly clamped by droplet age so streaks never project backward behind the rose
      if (d.life > 0.045 && speed > 175) {
        const maxTail = (d.life - 0.03) * speed * 0.40;
        const tailLen = Math.min(len * 0.95, maxTail);
        if (tailLen > 1.8) {
          ctx.beginPath();
          ctx.moveTo(-len * 0.50, 0);
          ctx.lineTo(-len * 0.50 - tailLen, 0);
          ctx.strokeStyle = rgba(dropCore, alpha * (isLightBg ? 0.22 : 0.30));
          ctx.lineWidth = Math.max(0.75, wid * 0.62);
          ctx.lineCap = 'round';
          ctx.stroke();
        }
      }

      // Glistening teardrop silhouette aligned to parabolic velocity vector
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.quadraticCurveTo(len * 0.16, -wid * 1.15, -len * 0.80, 0);
      ctx.quadraticCurveTo(len * 0.16, wid * 1.15, len, 0);
      ctx.closePath();
      ctx.fillStyle = rgba(dropCore, alpha * (isLightBg ? 0.78 : 0.86));
      ctx.fill();

      // Bright translucent specular glint inside droplet
      ctx.fillStyle = rgba('#FFFFFF', alpha * 0.88);
      ctx.beginPath();
      ctx.ellipse(len * 0.24, -wid * 0.20, Math.max(0.75, len * 0.32), Math.max(0.5, wid * 0.28), 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
    ctx.restore();
  }
}

/**
 * Artisanal editorial botanical Watering Can model rendered smoothly at pointer/touch coordinates.
 * Shares exact pose & rose-hole geometry with getWateringCanPose() and getWateringCanRoseHoles().
 */
function drawWateringCan(
  ctx: CanvasRenderingContext2D,
  tool: WateringToolState,
  pMix: PaletteMixCache,
  now: number
): void {
  if (!tool.visible) return;
  const pose = getWateringCanPose(tool, now);
  const scale = pose.scale;
  const pourBlend = pose.pourBlend;
  const effectiveTilt = pose.tilt;

  const isLightBg = pMix.isLightBg;
  const bodyBase = pMix.waterCanBodyBase;
  const bodyLight = pMix.waterCanBodyLight;
  const bodyDark = pMix.waterCanBodyDark;
  const brass = pMix.waterCanBrass;
  const brassLight = '#FFF1C9';
  const brassDark = '#7D541C';
  const outlineCol = pMix.waterCanOutline;

  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(scale, scale);

  // Delicate ambient contact shadow only on light paper themes (never a dark floating blotch on dark backdrops)
  if (isLightBg) {
    ctx.save();
    ctx.translate(2, 23 - pose.idleBob * 0.35);
    ctx.fillStyle = 'rgba(15,23,42,0.08)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 19 - pourBlend * 2, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.rotate(effectiveTilt);

  // 1. Curved top & rear carry/pour handle
  ctx.save();
  ctx.strokeStyle = bodyDark;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-4, -12);
  ctx.bezierCurveTo(-1, -29, 24, -30, 28, -11);
  ctx.bezierCurveTo(32, 3, 27, 15, 16, 13);
  ctx.stroke();

  ctx.strokeStyle = bodyLight;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-3, -13);
  ctx.bezierCurveTo(0, -27.5, 22.5, -28.5, 26.5, -11);
  ctx.bezierCurveTo(30, 1.5, 26, 12.5, 17, 12);
  ctx.stroke();
  ctx.restore();

  // 2. Long tapered pouring spout (connects lower-left vessel belly to rose head at (-34.8, -9.8))
  const spoutGrad = ctx.createLinearGradient(-10, 12, -36, -12);
  spoutGrad.addColorStop(0, bodyDark);
  spoutGrad.addColorStop(0.45, bodyBase);
  spoutGrad.addColorStop(0.75, bodyLight);
  spoutGrad.addColorStop(1, bodyBase);

  ctx.beginPath();
  ctx.moveTo(-10, 12);
  ctx.lineTo(-34, -7.5);
  ctx.lineTo(-32.2, -12.2);
  ctx.lineTo(-8, 1.5);
  ctx.closePath();
  ctx.fillStyle = spoutGrad;
  ctx.fill();
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 1.05;
  ctx.stroke();

  // Subtle spout cross-brace strut
  ctx.strokeStyle = brass;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-19, -2.5);
  ctx.lineTo(-10, -8.5);
  ctx.stroke();

  // 3. Flared brass sprinkler rose head matching getWateringCanRoseHoles() exact local coordinates
  ctx.save();
  ctx.translate(-34.8, -9.8);
  ctx.rotate(-0.62);
  const roseGrad = ctx.createLinearGradient(0, -8, 0, 8);
  roseGrad.addColorStop(0, brassLight);
  roseGrad.addColorStop(0.45, brass);
  roseGrad.addColorStop(1, brassDark);

  ctx.beginPath();
  ctx.moveTo(2.5, -3.2);
  ctx.lineTo(-4.8, -8.6);
  ctx.quadraticCurveTo(-8.2, 0, -4.8, 8.6);
  ctx.lineTo(2.5, 3.2);
  ctx.closePath();
  ctx.fillStyle = roseGrad;
  ctx.fill();
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 0.95;
  ctx.stroke();

  // Perforated sprinkler face + 5 shimmering brass nozzle holes aligned with ROSE_HOLE_OFFSETS
  ctx.fillStyle = brassDark;
  ctx.beginPath();
  ctx.ellipse(-5.0, 0, 2.2, 8.2, 0, 0, Math.PI * 2);
  ctx.fill();

  const holeGlow = pourBlend > 0.15 ? '#BAE6FD' : brassLight;
  ctx.fillStyle = holeGlow;
  for (let hi = 0; hi < ROSE_HOLE_OFFSETS.length; hi++) {
    const hy = ROSE_HOLE_OFFSETS[hi];
    ctx.beginPath();
    ctx.arc(-5.2, hy, 0.98, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 4. Sculpted cylindrical-tapered watering can vessel body
  const bodyGrad = ctx.createLinearGradient(-15, -10, 19, 16);
  bodyGrad.addColorStop(0, bodyLight);
  bodyGrad.addColorStop(0.32, bodyBase);
  bodyGrad.addColorStop(0.78, bodyDark);
  bodyGrad.addColorStop(1, pMix.waterCanBodyDeep);

  ctx.beginPath();
  ctx.moveTo(-12.5, -11.5);
  ctx.lineTo(13.5, -11.5);
  ctx.quadraticCurveTo(17.5, 2, 16.2, 15.5);
  ctx.quadraticCurveTo(0.5, 20.5, -15.2, 15.5);
  ctx.quadraticCurveTo(-16.5, 2, -12.5, -11.5);
  ctx.closePath();
  ctx.fillStyle = bodyGrad;
  ctx.fill();
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 1.15;
  ctx.stroke();

  // Embossed decorative brass belly band + crisp specular highlight streak
  ctx.strokeStyle = rgba(brass, 0.72);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-14.2, 4.2);
  ctx.quadraticCurveTo(0.5, 7.6, 15.2, 4.2);
  ctx.stroke();

  ctx.fillStyle = rgba('#FFFFFF', 0.26);
  ctx.beginPath();
  ctx.ellipse(-6.5, 2, 2.8, 10.5, -0.08, 0, Math.PI * 2);
  ctx.fill();

  // 5. Top collar rim + live sloshing water meniscus inside the opening
  ctx.beginPath();
  ctx.ellipse(0.5, -11.5, 13.0, 4.1, 0, 0, Math.PI * 2);
  ctx.fillStyle = bodyDark;
  ctx.fill();
  ctx.strokeStyle = brass;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Animated sloshing aqua water meniscus inside can opening
  const sloshX = clamp(-effectiveTilt * 5.2 + Math.sin(now * 0.012) * (0.8 + pourBlend * 1.1), -4.2, 3.2);
  ctx.beginPath();
  ctx.ellipse(-1.0 + sloshX * 0.55, -11.3, 8.6 - pourBlend * 0.9, 2.35, -effectiveTilt * 0.18, 0, Math.PI * 2);
  ctx.fillStyle = rgba('#7DD3FC', 0.76);
  ctx.fill();
  // Specular water shimmer ripple inside opening
  ctx.strokeStyle = rgba('#FFFFFF', 0.55);
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(-5.2 + sloshX * 0.45, -11.5);
  ctx.quadraticCurveTo(-1.2 + sloshX * 0.5, -12.3 + Math.sin(now * 0.018) * 0.45, 2.8 + sloshX * 0.45, -11.4);
  ctx.stroke();

  // Half-hood splash shield on rear side of collar
  ctx.beginPath();
  ctx.ellipse(0.5, -11.5, 13.0, 4.1, 0, -Math.PI * 0.48, Math.PI * 0.48);
  ctx.lineTo(0.5, -11.5);
  ctx.closePath();
  ctx.fillStyle = bodyBase;
  ctx.fill();
  ctx.strokeStyle = outlineCol;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  ctx.restore();
}

const queuedBackStems: QueuedStem[] = [];
const queuedFrontStems: QueuedStem[] = [];
const queuedBackFlowers: QueuedFlower[] = [];
const queuedFrontFlowers: QueuedFlower[] = [];
const reusableStemGeomMap = new Map<number, ComputedStemGeometry>();

export function renderGardenFrame(opts: RenderFrameOptions): void {
  const {
    ctx,
    width,
    height,
    now,
    fontSize,
    letters,
    palette,
    settings,
    pointer,
    petals,
    motes,
    sparks,
    butterflies,
    stampedFlowers,
    witherAsh,
    waterDrops,
    waterSplashes,
    wateringTool,
    celebrateAt,
    posterMotion,
    perchesOut,
    paintBackground,
    disableAmbientBg,
    isPaletteTransitioning,
    backdropTransition,
  } = opts;

  const pMix = getPaletteMix(palette);
  const isLightBg = pMix.isLightBg;

  if (paintBackground) {
    if (backdropTransition && backdropTransition.progress > 0.005 && backdropTransition.progress < 0.995) {
      const fromMix = getPaletteMix(backdropTransition.from);
      const toMix = getPaletteMix(backdropTransition.to);
      const fromBg = getBackdropCanvas(width, height, backdropTransition.from, settings.glow, disableAmbientBg, fromMix);
      const toBg = getBackdropCanvas(width, height, backdropTransition.to, settings.glow, disableAmbientBg, toMix);
      if (fromBg && toBg) {
        ctx.drawImage(fromBg, 0, 0, width, height);
        const prevAlpha = ctx.globalAlpha;
        ctx.globalAlpha = prevAlpha * backdropTransition.progress;
        ctx.drawImage(toBg, 0, 0, width, height);
        ctx.globalAlpha = prevAlpha;
      } else {
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, width, height);
      }
    } else {
      const cachedBg = getBackdropCanvas(width, height, palette, settings.glow, disableAmbientBg, pMix);
      if (cachedBg) {
        ctx.drawImage(cachedBg, 0, 0, width, height);
      } else {
        ctx.fillStyle = palette.bg;
        ctx.fillRect(0, 0, width, height);
      }
    }
  } else {
    ctx.clearRect(0, 0, width, height);
  }

  // Interactive cursor ambient light orb (dual-layer chromatic bloom glow)
  const activeLight = posterMotion?.lightPos ?? pointer;
  if (activeLight && settings.glow > 0.02) {
    ctx.save();
    ctx.translate(activeLight.x, activeLight.y);
    drawSoftGlow(
      ctx,
      Math.max(160, fontSize * 2.1),
      palette.flower,
      (isLightBg ? 0.09 : 0.14) * settings.glow
    );
    drawSoftGlow(
      ctx,
      Math.max(115, fontSize * 1.45),
      palette.line,
      (isLightBg ? 0.13 : 0.20) * settings.glow
    );
    if (posterMotion?.preset === 'reach') {
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, Math.PI * 2);
      ctx.fillStyle = palette.line;
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle concentric botanical crest ring for Poster 'ripple' loop
  if (posterMotion?.preset === 'ripple') {
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.max(width, height) * 0.54;
    for (let ring = 0; ring < 2; ring++) {
      const rp = (posterMotion.phase + ring * 0.5) % 1;
      const fade = Math.sin(rp * Math.PI);
      if (fade <= 0.02) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * (0.08 + rp * 0.92), 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.line, fade * (isLightBg ? 0.14 : 0.22));
      ctx.lineWidth = Math.max(1.1, (1 - rp * 0.4) * 2.2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 1. Subtle keystroke luminous pulse rings
  for (const letter of letters) {
    if (letter.char === ' ' || letter.status !== 'active') continue;
    const rippleElapsed = now - letter.rippleAt;
    if (rippleElapsed >= 0 && rippleElapsed < 520 && !posterMotion) {
      const rp = rippleElapsed / 520;
      const rx = letter.x + letter.width * 0.5 + letter.recoilX;
      const ry = letter.y - fontSize * 0.34 + letter.recoilY;
      const rad = fontSize * (0.20 + easeOutQuart(rp) * 0.58);
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.line, (1 - rp) * (1 - rp) * 0.11 * Math.max(0.25, settings.glow));
      ctx.lineWidth = Math.max(0.8, (1 - rp) * 1.6);
      ctx.stroke();
    }
  }

  if (perchesOut) perchesOut.length = 0;

  const backStems = queuedBackStems;
  const frontStems = queuedFrontStems;
  const backFlowers = queuedBackFlowers;
  const frontFlowers = queuedFrontFlowers;
  backStems.length = 0;
  frontStems.length = 0;
  backFlowers.length = 0;
  frontFlowers.length = 0;

  const boilStr = settings.boilStrength ?? 1;
  const letterStemGeoms = reusableStemGeomMap;
  for (const letter of letters) {
    if (letter.char === ' ') continue;
    letterStemGeoms.clear();
    for (const stem of letter.stems) {
      const geom = computeStemGeometry(letter, stem, fontSize, now, settings, pointer, posterMotion, letterStemGeoms);
      letterStemGeoms.set(stem.id, geom);
      if (geom.growth <= 0.015 || geom.alpha <= 0.01) continue;

      const isFront = stem.layer === 'front';
      if (isFront) {
        frontStems.push({ letter, stem, geom });
      } else {
        backStems.push({ letter, stem, geom });
      }

      if (stem.hasFlower && geom.bloomScale > 0.03) {
        const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth, SCRATCH_BZ_TAN);
        const unfurlDir = stem.id % 2 === 0 ? 1 : -1;
        const unfurlTwist = Math.pow(1 - geom.bloomProgress, 2) * -0.52 * unfurlDir;
        const flBoil = boilJitter(settings.boil, stem.boilSeed + 31, now, 0.045, boilStr, BOIL_FL);
        const angle = Math.atan2(tan.y, tan.x) + stem.flowerRotation + unfurlTwist + flBoil.x;
        const baseRadius = stem.flowerSize * fontSize;
        const radius = baseRadius * geom.bloomScale;
        const perchId = `${letter.id}-${stem.id}`;

        const entry: QueuedFlower = {
          tip,
          angle,
          baseRadius,
          radius,
          variant: stem.flowerVariant,
          petalSeed: stem.petalSeed,
          id: stem.id,
          alpha: geom.alpha,
          witherProgress: geom.witherProgress,
          bloomProgress: geom.bloomProgress,
          waterLevel: stem.waterLevel,
          lastWateredAt: stem.lastWateredAt,
        };

        if (isFront) {
          frontFlowers.push(entry);
        } else {
          backFlowers.push(entry);
        }

        if (perchesOut && letter.status === 'active' && geom.bloomScale > 0.72) {
          perchesOut.push({ id: perchId, x: tip.x, y: tip.y, flowerSize: radius });
        }
      }

      // Watered side blossoms sprouting directly along stems & leaf axils
      if (stem.sideFlowers && stem.sideFlowers.length > 0) {
        for (let sfi = 0; sfi < stem.sideFlowers.length; sfi++) {
          const sf = stem.sideFlowers[sfi];
          if (sf.t < geom.startT + 0.04 || geom.growth < sf.t + 0.05) continue;
          const bornRaw = sf.bornAt ? clamp((now - sf.bornAt) / 480, 0, 1) : 1;
          const sfRaw = Math.min(clamp((geom.growth - sf.t) / 0.24, 0, 1), bornRaw);
          const sfScale = geom.witherProgress > 0
            ? Math.max(0, sfRaw * (1 - easeInOutCubic(clamp((geom.witherProgress - 0.08) / 0.92, 0, 1)) * 0.84))
            : easeFluidBloom(sfRaw);
          if (sfScale <= 0.03) continue;

          const pt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, sf.t, SCRATCH_BZ_PT);
          const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, sf.t, SCRATCH_BZ_TAN);
          const stemAng = Math.atan2(tan.y, tan.x);
          const petioleAng = stemAng + sf.angle * (0.38 + 0.62 * easeOutQuart(sfRaw));
          const stalkDist = sf.stalkLen * fontSize * (0.35 + 0.65 * easeOutCubic(sfRaw));
          const sfTip: Vec2 = {
            x: pt.x + Math.cos(petioleAng) * stalkDist,
            y: pt.y + Math.sin(petioleAng) * stalkDist,
          };
          const sfBoil = boilJitter(settings.boil, stem.boilSeed + 53 + sfi * 7, now, 0.05, boilStr, BOIL_SF);
          const sfTwist = Math.pow(1 - sfRaw, 2) * -0.46 * (sfi % 2 === 0 ? 1 : -1);
          const baseRadius = sf.size * fontSize;
          const entry: QueuedFlower = {
            tip: sfTip,
            angle: petioleAng + sf.rotation + sfTwist + sfBoil.x,
            baseRadius,
            radius: baseRadius * sfScale,
            variant: sf.variant,
            petalSeed: sf.petalSeed,
            id: stem.id * 17 + sfi + 1,
            alpha: geom.alpha,
            witherProgress: geom.witherProgress,
            bloomProgress: sfRaw,
            waterLevel: Math.min(1, stem.waterLevel ?? 0),
            lastWateredAt: sf.bornAt,
          };

          if (isFront) {
            frontFlowers.push(entry);
          } else {
            backFlowers.push(entry);
          }
        }
      }
    }
  }
  letterStemGeoms.clear();

  const isCompactCanvas = width < 640;
  const totalActiveStems = backStems.length + frontStems.length;
  const useLodCompact = isCompactCanvas || totalActiveStems > 48;

  const paintStemItem = ({ stem, geom }: QueuedStem) => {
    ctx.save();
    ctx.globalAlpha = geom.alpha;

    const depthTaper = Math.max(0.56, 1 - (stem.branchDepth ?? 0) * 0.13);
    const baseWidth = Math.max(1.75, stem.thickness * fontSize * depthTaper);

    if (geom.startT > 0.02) {
      drawTaperedStem(
        ctx,
        geom.p0,
        geom.p1,
        geom.p2,
        geom.p3,
        0,
        Math.min(0.055, geom.growth),
        baseWidth,
        palette,
        settings.glow,
        geom.witherProgress,
        settings.vinesEnabled,
        false,
        useLodCompact,
        stem.flowerVariant,
        stem.hasFlower
      );
    }
    drawTaperedStem(
      ctx,
      geom.p0,
      geom.p1,
      geom.p2,
      geom.p3,
      geom.startT,
      geom.growth,
      baseWidth,
      palette,
      settings.glow,
      geom.witherProgress,
      settings.vinesEnabled,
      stem.hasArtBreak,
      useLodCompact,
      stem.flowerVariant,
      stem.hasFlower
    );

    // Subtle luminous advancing shoot-tip bud while vine is actively extending
    if (geom.growth > 0.06 && geom.growth < 0.96 && geom.witherProgress < 0.02 && !posterMotion) {
      const tipPt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth, SCRATCH_BZ_PT);
      const tipFade = Math.sin(clamp((geom.growth - 0.06) / 0.90, 0, 1) * Math.PI);
      const budR = Math.max(1.5, baseWidth * 0.62);
      ctx.save();
      ctx.translate(tipPt.x, tipPt.y);
      if (!useLodCompact && settings.glow > 0.05) {
        drawSoftGlow(ctx, budR * 4.4, palette.line, tipFade * (isLightBg ? 0.16 : 0.34) * settings.glow);
      }
      ctx.fillStyle = rgba(palette.line, tipFade * 0.85);
      ctx.beginPath();
      ctx.arc(0, 0, budR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Curling vine tendrils (controlled by Vines On/Off; supports dynamic bornAt sprout animation)
    if (settings.vinesEnabled) {
      for (const td of stem.tendrils) {
        if (td.t < geom.startT + 0.04 || geom.growth < td.t + 0.04) continue;
        const bornP = td.bornAt ? easeOutCubic(clamp((now - td.bornAt) / 480, 0, 1)) : 1;
        const progress = clamp((geom.growth - td.t) / 0.28, 0, 1) * bornP * (1 - geom.witherProgress * 0.75);
        if (progress <= 0.02) continue;
        const pt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, td.t, SCRATCH_BZ_PT);
        const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, td.t, SCRATCH_BZ_TAN);
        drawTendril(
          ctx,
          pt,
          Math.atan2(tan.y, tan.x),
          td.angle,
          td.size * fontSize,
          td.turns,
          progress,
          td.side,
          palette,
          1.0,
          geom.witherProgress
        );
      }
    }

    // Secondary unopened flower buds
    for (const bd of stem.buds) {
      if (bd.t < geom.startT + 0.04 || geom.growth < bd.t + 0.06) continue;
      const progress = clamp((geom.growth - bd.t) / 0.28, 0, 1) * (1 - geom.witherProgress * 0.9);
      const pt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, bd.t, SCRATCH_BZ_PT);
      const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, bd.t, SCRATCH_BZ_TAN);
      drawFlowerBud(
        ctx,
        pt,
        Math.atan2(tan.y, tan.x),
        bd.angle,
        bd.stemLen * fontSize,
        bd.budSize * fontSize,
        progress,
        palette
      );
    }

    // Delicate connecting petioles for watered side flowers growing along stems & leaf axils
    if (stem.sideFlowers && stem.sideFlowers.length > 0) {
      const stalkCol = geom.witherProgress > 0.02 ? mixHex(palette.stem, pMix.stemWithered, geom.witherProgress) : palette.stem;
      ctx.strokeStyle = stalkCol;
      ctx.lineCap = 'round';
      for (let sfi = 0; sfi < stem.sideFlowers.length; sfi++) {
        const sf = stem.sideFlowers[sfi];
        if (sf.t < geom.startT + 0.04 || geom.growth < sf.t + 0.05) continue;
        const bornRaw = sf.bornAt ? clamp((now - sf.bornAt) / 480, 0, 1) : 1;
        const sfRaw = Math.min(clamp((geom.growth - sf.t) / 0.24, 0, 1), bornRaw);
        if (sfRaw <= 0.04) continue;
        const pt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, sf.t, SCRATCH_BZ_PT);
        const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, sf.t, SCRATCH_BZ_TAN);
        const stemAng = Math.atan2(tan.y, tan.x);
        const petioleAng = stemAng + sf.angle * (0.38 + 0.62 * easeOutQuart(sfRaw));
        const stalkDist = sf.stalkLen * fontSize * (0.35 + 0.65 * easeOutCubic(sfRaw));
        const endX = pt.x + Math.cos(petioleAng) * stalkDist;
        const endY = pt.y + Math.sin(petioleAng) * stalkDist;
        const midX = (pt.x + endX) * 0.5 + Math.cos(petioleAng + Math.PI * 0.5) * stalkDist * 0.16;
        const midY = (pt.y + endY) * 0.5 + Math.sin(petioleAng + Math.PI * 0.5) * stalkDist * 0.16;
        ctx.lineWidth = Math.max(1.25, baseWidth * 0.48);
        ctx.beginPath();
        ctx.moveTo(pt.x, pt.y);
        ctx.quadraticCurveTo(midX, midY, endX, endY);
        ctx.stroke();
      }
    }

    // Traveling luminous sap-vitality shimmer pulse racing up watered / freshly branching stems
    if (stem.growthPulseAt && geom.witherProgress < 0.04 && geom.growth > 0.12) {
      const pulseAge = (now - stem.growthPulseAt) / 760;
      if (pulseAge >= 0 && pulseAge < 1) {
        const pulseT = clamp(easeOutCubic(pulseAge) * geom.growth, geom.startT, geom.growth);
        const pulsePt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, pulseT, SCRATCH_BZ_PT);
        const pulseFade = Math.sin(pulseAge * Math.PI);
        ctx.save();
        ctx.translate(pulsePt.x, pulsePt.y);
        if (!useLodCompact) {
          drawSoftGlow(ctx, baseWidth * 5.2, '#7DD3FC', pulseFade * (isLightBg ? 0.24 : 0.44));
        }
        ctx.fillStyle = rgba('#E0F2FE', pulseFade * 0.92);
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(1.5, baseWidth * 0.62), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Delicate luminous bud-burst collar ring at the parent junction when a continuation branch first sprouts
    if (stem.parentStemId != null && geom.growth < 0.85 && geom.witherProgress < 0.04) {
      const jFade = (1 - geom.growth / 0.85) * (1 - geom.growth / 0.85);
      ctx.save();
      ctx.beginPath();
      ctx.arc(geom.p0.x, geom.p0.y, baseWidth * (1.2 + geom.growth * 3.0), 0, Math.PI * 2);
      ctx.strokeStyle = rgba('#7DD3FC', jFade * 0.56);
      ctx.lineWidth = Math.max(0.8, jFade * 1.6);
      ctx.stroke();
      ctx.restore();
    }

    // Species-specific veined leaves + glistening dewdrops (watered leaves plump smoothly with bounded swell)
    const leafWaterScale = 1 + Math.min(0.42, computeWaterVineStretch(stem.waterLevel ?? 0) * 0.52);
    for (let li = 0; li < stem.leaves.length; li++) {
      const leaf = stem.leaves[li];
      if (leaf.t < geom.startT + 0.04 || geom.growth < leaf.t + 0.05) continue;
      const bornP = leaf.bornAt ? clamp((now - leaf.bornAt) / 420, 0, 1) : 1;
      const leafProgress = Math.min(clamp((geom.growth - leaf.t) / 0.26, 0, 1), bornP);
      const leafScale = geom.witherProgress > 0
        ? leafProgress * (1 - easeInOutCubic(geom.witherProgress) * 0.72)
        : easeOutBack(leafProgress);
      if (leafScale <= 0.04) continue;

      const pt = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, leaf.t, SCRATCH_BZ_PT);
      const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, leaf.t, SCRATCH_BZ_TAN);
      const stemAng = Math.atan2(tan.y, tan.x);
      const leafBoil = boilJitter(settings.boil, stem.boilSeed + 19 + li * 5, now, 0.055, boilStr, BOIL_LF);
      // Organic unfolding splay: leaves begin tucked near the vine and swing outward gracefully as they open
      const unfoldAngle = leaf.angle * (0.28 + 0.72 * easeOutQuart(leafProgress)) + leafBoil.x;
      drawLeaf(
        ctx,
        pt,
        stemAng,
        unfoldAngle,
        leaf.size * fontSize * leafScale * leafWaterScale,
        leaf.curve,
        leaf.hasDewdrop && !useLodCompact,
        geom.witherProgress,
        palette,
        settings.vinesEnabled,
        stem.flowerVariant
      );

      // Subtle fresh aqua bud-burst glint right when a watered leaf unfurls on the vine
      if (leaf.bornAt && geom.witherProgress < 0.04) {
        const budAge = (now - leaf.bornAt) / 440;
        if (budAge >= 0 && budAge < 1) {
          const budFade = (1 - budAge) * (1 - budAge);
          ctx.save();
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, Math.max(2.2, fontSize * 0.02 + easeOutCubic(budAge) * fontSize * 0.065), 0, Math.PI * 2);
          ctx.strokeStyle = rgba('#7DD3FC', budFade * (isLightBg ? 0.36 : 0.56));
          ctx.lineWidth = Math.max(0.75, budFade * 1.45);
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    // Pure leafy shoots (or freshly unlocked shoots fading out terminal leaves) end in a graceful forked leaf spray
    const unlockFade = stem.bloomUnlockedAt ? clamp(1 - (now - stem.bloomUnlockedAt) / 360, 0, 1) : 1;
    if ((!stem.hasFlower || unlockFade > 0.02) && geom.growth > 0.34) {
      const tipProgress = clamp((geom.growth - 0.34) / 0.56, 0, 1);
      const tipScale = (geom.witherProgress > 0
        ? tipProgress * (1 - easeInOutCubic(geom.witherProgress) * 0.76)
        : easeOutBack(tipProgress)) * unlockFade;
      if (tipScale > 0.05) {
        const tip = evalCubicBezierTo(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth, SCRATCH_BZ_PT);
        const tan = evalCubicBezierTangentTo(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth, SCRATCH_BZ_TAN);
        drawTerminalLeafCluster(
          ctx,
          tip,
          Math.atan2(tan.y, tan.x),
          fontSize,
          tipScale * leafWaterScale,
          geom.witherProgress,
          palette,
          settings.vinesEnabled,
          stem.flowerVariant,
          stem.id
        );
      }
    }

    ctx.restore();
  };

  const paintQueuedFlower = (fl: QueuedFlower) => {
    let wavePulse = 0;
    if (celebrateAt && now - celebrateAt >= 0 && now - celebrateAt < 2500) {
      const xNorm = clamp(fl.tip.x / Math.max(1, width), 0, 1);
      const localElapsed = (now - celebrateAt) - xNorm * 950;
      if (localElapsed > 0 && localElapsed < 1150) {
        wavePulse = Math.sin((localElapsed / 1150) * Math.PI);
      }
    } else if (posterMotion?.preset === 'sunbeam') {
      const xNorm = clamp(fl.tip.x / Math.max(1, width), 0, 1);
      const beamDist = Math.abs((posterMotion.phase * 1.4 - 0.2) - xNorm);
      wavePulse = Math.max(0, 1 - beamDist * 3.4);
    } else if (posterMotion?.preset === 'ripple') {
      const rNorm = clamp(
        Math.hypot(fl.tip.x - width * 0.5, fl.tip.y - height * 0.5) / (Math.max(width, height) * 0.56),
        0,
        1
      );
      const waveDot = Math.cos((posterMotion.phase - rNorm * 0.55) * Math.PI * 2);
      wavePulse = Math.pow(Math.max(0, waveDot), 2.4);
    }

    // Gentle living petal breathing in sync with botanical sway
    const livingBreath =
      fl.witherProgress > 0.01
        ? 1
        : 1 + Math.sin(now * 0.0022 + fl.id * 1.37) * 0.026 * fl.bloomProgress;
    const r = fl.radius * livingBreath * (1 + wavePulse * 0.26);
    const fireflyShimmer =
      posterMotion?.preset === 'firefly'
        ? (0.5 + 0.5 * Math.sin(posterMotion.phase * Math.PI * 2 + fl.id * 1.1)) * 0.34
        : 0;
    const glowBoost = settings.glow + wavePulse * 0.75 + fireflyShimmer;
    // Gentle downward head-tilt during withering
    const witherTwist = fl.witherProgress * (fl.id % 2 === 0 ? 0.24 : -0.24);
    const witherDropY = easeInOutCubic(fl.witherProgress) * fl.radius * 0.26;

    ctx.save();
    ctx.globalAlpha = fl.alpha;
    ctx.translate(fl.tip.x, fl.tip.y + witherDropY);
    ctx.rotate(fl.angle + witherTwist);

    // Subtle luminous unfurl halo as flower opens (trimmed cleanly on compact mobile screens)
    if (fl.bloomProgress > 0.06 && fl.bloomProgress < 0.78 && fl.witherProgress < 0.02 && !posterMotion) {
      const popP = (fl.bloomProgress - 0.06) / 0.72;
      const popFade = (1 - popP) * (1 - popP);
      const ringR = r * (0.82 + easeOutQuart(popP) * 1.05);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.line, popFade * (isLightBg ? 0.28 : 0.42));
      ctx.lineWidth = Math.max(0.8, popFade * 1.6);
      ctx.stroke();

      if (!isCompactCanvas && popP < 0.62) {
        const innerFade = (1 - popP / 0.62) * (1 - popP / 0.62);
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.58 + easeOutCubic(popP / 0.62) * 0.74), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(palette.flower, innerFade * (isLightBg ? 0.20 : 0.32));
        ctx.lineWidth = Math.max(0.65, innerFade * 1.2);
        ctx.stroke();
      }

      // Delicate radiating micro-pollen droplets
      const dotCount = isCompactCanvas ? 4 : 6;
      ctx.fillStyle = rgba(palette.line, popFade * 0.68);
      for (let pd = 0; pd < dotCount; pd++) {
        const pa = (pd / dotCount) * Math.PI * 2 + fl.id * 0.8;
        const pDist = ringR * (0.94 + (pd % 2) * 0.18);
        ctx.beginPath();
        ctx.arc(Math.cos(pa) * pDist, Math.sin(pa) * pDist, Math.max(0.9, popFade * 1.9), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    if (wavePulse > 0.05) {
      drawSoftGlow(ctx, r * (2.6 + wavePulse * 1.4), '#FFE699', wavePulse * (isLightBg ? 0.26 : 0.46));
      ctx.beginPath();
      ctx.arc(0, 0, r * (1.15 + (1 - wavePulse) * 0.9), 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.line, wavePulse * 0.42);
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.stroke();
    }

    // Subtle fresh dew-shimmer pulse when actively watered or during Spring rain Poster loop
    if (posterMotion?.preset === 'rain' && fl.witherProgress < 0.02) {
      const dewCycle = (posterMotion.phase * 2 + (Math.abs(fl.id) % 7) * 0.142857) % 1;
      if (dewCycle < 0.45) {
        const wAge = dewCycle / 0.45;
        const wFade = (1 - wAge) * (1 - wAge);
        drawSoftGlow(ctx, r * (1.75 + wAge * 0.45), '#7DD3FC', wFade * (isLightBg ? 0.14 : 0.26));
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.92 + easeOutCubic(wAge) * 0.65), 0, Math.PI * 2);
        ctx.strokeStyle = rgba('#7DD3FC', wFade * 0.42);
        ctx.lineWidth = Math.max(0.85, wFade * 1.5);
        ctx.stroke();
      }
    } else if (fl.lastWateredAt && fl.witherProgress < 0.02) {
      const waterAge = (now - fl.lastWateredAt) / 680;
      if (waterAge >= 0 && waterAge < 1) {
        const wFade = (1 - waterAge) * (1 - waterAge);
        drawSoftGlow(ctx, r * (1.85 + waterAge * 0.5), '#7DD3FC', wFade * (isLightBg ? 0.16 : 0.30));
        ctx.beginPath();
        ctx.arc(0, 0, r * (0.95 + easeOutCubic(waterAge) * 0.72), 0, Math.PI * 2);
        ctx.strokeStyle = rgba('#7DD3FC', wFade * 0.44);
        ctx.lineWidth = Math.max(0.85, wFade * 1.6);
        ctx.stroke();
      }
    }

    paintVariantGlow(ctx, fl.variant, r, palette, glowBoost + (fl.waterLevel ?? 0) * 0.22, isLightBg, fl.witherProgress);

    // Use supersampled cached sprite for both unfurling and steady blooms (huge speedup on mobile & rapid typing)
    if (!isPaletteTransitioning && fl.witherProgress <= 0.005 && r >= 6) {
      const sprite = getFlowerHeadSprite(
        fl.variant,
        fl.baseRadius,
        fl.petalSeed,
        palette,
        isLightBg,
        isCompactCanvas
      );
      if (sprite) {
        const sc = r / sprite.baseR;
        ctx.drawImage(
          sprite.canvas,
          -sprite.half * sc,
          -sprite.half * sc,
          sprite.half * 2 * sc,
          sprite.half * 2 * sc
        );
      } else {
        drawFlowerBody(ctx, fl.variant, r, fl.petalSeed, palette, isLightBg, fl.witherProgress);
      }
    } else {
      drawFlowerBody(ctx, fl.variant, r, fl.petalSeed, palette, isLightBg, fl.witherProgress);
    }
    ctx.restore();
  };

  // PASS 2A: Back-layer intertwined stems, vines, leaves & blooms BEHIND letters
  for (let i = 0; i < backStems.length; i++) paintStemItem(backStems[i]);
  for (let i = 0; i < backFlowers.length; i++) paintQueuedFlower(backFlowers[i]);

  // PASS 3: Editorial Serif Typography (Solid, Liquid Glass, Outline, Tinted, Depth + Italic + Rich Text Withering)
  ctx.save();
  ctx.font = getCanvasFont(fontSize, settings.fontId, settings.italic);
  ctx.textBaseline = 'alphabetic';

  for (const letter of letters) {
    if (letter.char === ' ') continue;
    let letterAlpha = 1;
    let letterScaleX = 1;
    let letterScaleY = 1;
    let witherDriftX = 0;
    let witherDriftY = 0;
    let witherTilt = 0;
    let witherSkewX = 0;
    let witherProgress = 0;

    if (posterMotion?.preset === 'typed') {
      const idxNorm = clamp(letter.id * 0.085, 0, 0.58);
      if (posterMotion.phase < idxNorm) continue;
      const enterP = clamp((posterMotion.phase - idxNorm) / 0.08, 0, 1);
      letterAlpha = enterP;
      const sc = 0.88 + 0.12 * easeOutBack(enterP);
      letterScaleX = sc;
      letterScaleY = sc;
      if (posterMotion.phase > 0.80) {
        witherProgress = clamp((posterMotion.phase - 0.80) / 0.18, 0, 1);
        const wEase = easeInOutCubic(witherProgress);
        letterAlpha *= Math.max(0, 1 - wEase);
        letterScaleX *= 1 - wEase * 0.16;
        letterScaleY *= 1 - wEase * 0.20;
        witherDriftY = wEase * fontSize * 0.16;
        witherTilt = wEase * (letter.id % 2 === 0 ? 0.12 : -0.12);
        witherSkewX = wEase * (letter.id % 2 === 0 ? 0.16 : -0.16);
      }
    } else if (posterMotion?.preset === 'ripple') {
      const lDist = clamp(
        Math.hypot(letter.x + letter.width * 0.5 - width * 0.5, letter.y - fontSize * 0.34 - height * 0.5) /
          (Math.max(width, height) * 0.55),
        0,
        1
      );
      const lCrest = Math.pow(Math.max(0, Math.cos((posterMotion.phase - lDist * 0.55) * Math.PI * 2)), 2);
      letterAlpha = 1;
      letterScaleX = 1 + lCrest * 0.052;
      letterScaleY = 1 + lCrest * 0.052;
    } else if (posterMotion) {
      letterAlpha = 1;
      letterScaleX = 1;
      letterScaleY = 1;
    } else if (letter.status === 'active') {
      const ep = clamp((now - letter.createdAt) / 280, 0, 1);
      const smoothEp = easeOutQuart(ep);
      letterAlpha = smoothEp;
      const sc = 0.93 + 0.07 * smoothEp;
      letterScaleX = sc;
      letterScaleY = sc;
      witherDriftY = (1 - smoothEp) * fontSize * 0.04;
    } else if (letter.status === 'withering' || letter.status === 'clearing') {
      // Backspace / clear removes the letter text immediately and cleanly;
      // only veins, stems, leaves, tendrils, and flowers animate their smooth withering.
      continue;
    }

    if (letterAlpha <= 0.005) continue;

    const drawX = letter.x + letter.recoilX + witherDriftX;
    const drawY = letter.y + letter.recoilY + witherDriftY;
    const cx = drawX + letter.width * 0.5;
    const cy = drawY - fontSize * 0.34;

    // Gentle warm desiccation tint as the letter fades out
    const driedTextColor = witherProgress > 0.01
      ? mixHex(palette.text, isLightBg ? '#7E6B5B' : palette.line, clamp(easeInOutSine(witherProgress) * 0.52, 0, 0.52))
      : palette.text;

    ctx.save();
    ctx.globalAlpha = letterAlpha;
    ctx.translate(cx, cy);
    if (witherSkewX !== 0) ctx.transform(1, witherSkewX * 0.16, witherSkewX, 1, 0, 0);
    if (witherTilt !== 0) ctx.rotate(witherTilt);
    ctx.scale(letterScaleX, letterScaleY);
    ctx.translate(-cx, -cy);

    const strokeW = Math.max(1.5, fontSize * 0.022);
    ctx.lineJoin = 'round';

    if (settings.textStyle === 'chrome') {
      drawChromeLetter(ctx, letter.char, drawX, drawY, fontSize, now, palette, isLightBg, witherProgress, pMix);
    } else if (settings.textStyle === 'prism') {
      drawPrismLetter(
        ctx,
        letter.char,
        drawX,
        drawY,
        letter.width,
        fontSize,
        now,
        palette,
        isLightBg,
        witherProgress,
        pMix
      );
    } else if (settings.textStyle === 'emboss') {
      drawEmbossLetter(ctx, letter.char, drawX, drawY, fontSize, palette, isLightBg, witherProgress, pMix);
    } else if (settings.textStyle === 'glow') {
      drawNeonGlowLetter(
        ctx,
        letter.char,
        drawX,
        drawY,
        letter.width,
        fontSize,
        palette,
        isLightBg,
        settings.glow,
        witherProgress,
        pMix
      );
    } else if (settings.textStyle === 'outline') {
      ctx.strokeStyle = driedTextColor;
      ctx.lineWidth = strokeW;
      ctx.strokeText(letter.char, drawX, drawY);
    } else if (settings.textStyle === 'duotone') {
      ctx.fillStyle = rgba(driedTextColor, isLightBg ? 0.14 : 0.16);
      ctx.fillText(letter.char, drawX, drawY);
      ctx.strokeStyle = driedTextColor;
      ctx.lineWidth = strokeW * 0.92;
      ctx.strokeText(letter.char, drawX, drawY);
    } else if (settings.textStyle === 'shadow') {
      const off = Math.max(2.5, fontSize * 0.032);
      ctx.fillStyle = rgba(palette.stem, (isLightBg ? 0.34 : 0.48) * (1 - witherProgress * 0.7));
      ctx.fillText(letter.char, drawX + off, drawY + off * 0.85);
      ctx.fillStyle = driedTextColor;
      ctx.fillText(letter.char, drawX, drawY);
    } else {
      ctx.fillStyle = driedTextColor;
      ctx.fillText(letter.char, drawX, drawY);
    }

    ctx.restore();
  }
  ctx.restore();

  // PASS 4: Front-layer intertwined stems, vines, leaves & blooms WEAVING IN FRONT OF letters
  for (let i = 0; i < frontStems.length; i++) paintStemItem(frontStems[i]);
  for (let i = 0; i < frontFlowers.length; i++) paintQueuedFlower(frontFlowers[i]);

  // PASS 4B: Standalone double-tap / double-click petite stamped blooms (no stems)
  if (stampedFlowers && stampedFlowers.length > 0) {
    for (let i = 0; i < stampedFlowers.length; i++) {
      const sf = stampedFlowers[i];
      const rawP = clamp((now - sf.createdAt) / 480, 0, 1);
      const growP = easeFluidBloom(rawP);
      let wp = 0;
      let alpha = 1;
      if (sf.status === 'withering') {
        wp = clamp((now - sf.witherAt) / WITHER_DURATION_MS, 0, 1);
        alpha = Math.max(0, 1 - easeInOutSine(clamp((wp - 0.42) / 0.58, 0, 1)));
      }
      const scale = growP * (1 - easeInOutCubic(wp) * 0.62);
      if (scale <= 0.04 || alpha <= 0.01) continue;

      const gentleBreath = 1 + Math.sin(now * 0.0022 + sf.swayPhase) * 0.032;
      const driftX = Math.sin(now * 0.0014 + sf.swayPhase) * 2.0;
      const driftY = Math.cos(now * 0.0016 + sf.swayPhase) * 1.6;
      const unfurlTwist = Math.pow(1 - rawP, 2) * -0.48 * (sf.id % 2 === 0 ? 1 : -1);

      // Subtle liquid dew-ripple halo when freshly double-tapped
      if (rawP < 0.95 && sf.status === 'active') {
        ctx.save();
        ctx.beginPath();
        ctx.arc(sf.x, sf.y, sf.size * (0.9 + easeOutQuart(rawP) * 1.35), 0, Math.PI * 2);
        ctx.strokeStyle = rgba(palette.line, (1 - rawP) * (1 - rawP) * 0.34);
        ctx.lineWidth = Math.max(0.8, (1 - rawP) * 1.5);
        ctx.stroke();
        ctx.restore();
      }

      paintQueuedFlower({
        tip: { x: sf.x + driftX, y: sf.y + driftY },
        angle: sf.rotation + unfurlTwist + Math.sin(now * 0.0012 + sf.swayPhase) * 0.08,
        baseRadius: sf.size,
        radius: sf.size * scale * gentleBreath,
        variant: sf.flowerVariant,
        petalSeed: sf.petalSeed,
        id: sf.id,
        alpha,
        witherProgress: wp,
        bloomProgress: rawP,
      });

      if (perchesOut && sf.status === 'active' && rawP > 0.75) {
        perchesOut.push({
          id: `stamp-${sf.id}`,
          x: sf.x,
          y: sf.y,
          flowerSize: sf.size,
        });
      }
    }
  }

  // 5. Shear-cut glint sparks
  for (const sp of sparks) {
    const age = (now - sp.createdAt) / 360;
    if (age < 0 || age > 1) continue;
    const len = (10 + easeOutCubic(age) * 18) * (1 - age * 0.5);
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.angle);
    ctx.strokeStyle = rgba(sp.color, (1 - age) * 0.85);
    ctx.lineWidth = Math.max(1, (1 - age) * 2.2);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
    ctx.restore();
  }

  // 6. Floating luminescent bokeh pollen motes & twinkling star-spores
  for (const m of motes) {
    const lifeFrac = m.life / m.maxLife;
    const fade = Math.sin(lifeFrac * Math.PI);
    const twinkle = 0.68 + Math.sin(m.life * 0.16 + m.phase) * 0.32;
    const alpha = fade * twinkle * (isLightBg ? 0.46 : 0.80) * Math.max(0.28, settings.glow);
    if (alpha <= 0.01) continue;
    ctx.save();
    if (m.radius >= 1.8 && settings.glow > 0.15) {
      ctx.translate(m.x, m.y);
      drawSoftGlow(ctx, m.radius * 4.8, m.color, alpha * 0.52);
      ctx.fillStyle = rgba('#FFFFFF', Math.min(1, alpha * 1.15));
      ctx.beginPath();
      ctx.arc(0, 0, m.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();
      // Subtle 4-point star glint on brightest floating bokeh spores
      if (twinkle > 0.86 && m.radius > 2.2) {
        const sr = m.radius * 2.1;
        ctx.strokeStyle = rgba('#FFFFFF', alpha * 0.65);
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        ctx.moveTo(-sr, 0);
        ctx.lineTo(sr, 0);
        ctx.moveTo(0, -sr);
        ctx.lineTo(0, sr);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = rgba(m.color, alpha);
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 7. Detached falling withered petals with 3D flip specular sheen & mid-vein crease
  for (const pt of petals) {
    const lifeFrac = clamp(pt.life / pt.maxLife, 0, 1);
    const smoothIn = Math.sin(clamp(lifeFrac * 6, 0, 1) * (Math.PI * 0.5));
    const alpha = pt.alpha * smoothIn * (1 - Math.pow(lifeFrac, 1.75));
    if (alpha <= 0.01) continue;
    const flipCos = Math.abs(Math.cos(pt.flip));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(pt.x, pt.y);
    ctx.rotate(pt.rot);
    ctx.scale(1, 0.28 + flipCos * 0.72);

    const s = pt.size;
    ctx.beginPath();
    ctx.moveTo(-s * 0.52, 0);
    ctx.bezierCurveTo(-s * 0.18, -s * 0.64, s * 0.68, -s * 0.56, s * 0.68, 0);
    ctx.bezierCurveTo(s * 0.68, s * 0.56, -s * 0.18, s * 0.64, -s * 0.52, 0);
    ctx.closePath();
    ctx.fillStyle = pt.color;
    ctx.fill();

    // Subtle sunlit 3D petal flip sheen
    if (flipCos > 0.62) {
      ctx.fillStyle = rgba('#FFFFFF', (flipCos - 0.62) * 0.58);
      ctx.beginPath();
      ctx.ellipse(s * 0.14, -s * 0.12, s * 0.28, s * 0.12, -0.18, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle delicate petal crease line & luminous rim
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, 0);
    ctx.quadraticCurveTo(s * 0.12, -s * 0.08, s * 0.50, 0);
    ctx.strokeStyle = rgba(pt.lineColor, 0.55);
    ctx.lineWidth = Math.max(0.6, s * 0.06);
    ctx.stroke();

    ctx.strokeStyle = pt.lineColor;
    ctx.lineWidth = Math.max(0.75, s * 0.075);
    ctx.stroke();
    ctx.restore();
  }

  // 7B. Silky drifting text-withering ink mist flecks, glowing embers & refractive glass shards
  if (witherAsh && witherAsh.length > 0) {
    for (const p of witherAsh) {
      const lifeFrac = clamp(p.life / p.maxLife, 0, 1);
      const smoothFade = Math.sin(clamp(lifeFrac * 4.2, 0, 1) * (Math.PI * 0.5)) * (1 - easeInOutSine(lifeFrac));
      const alpha = p.alpha * smoothFade;
      if (alpha <= 0.012) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);

      const s = p.size * (0.74 + Math.sin(lifeFrac * Math.PI) * 0.38);
      if (p.kind === 'shard') {
        ctx.beginPath();
        ctx.moveTo(0, -s * p.aspect * 0.55);
        ctx.lineTo(s * 0.62, 0);
        ctx.lineTo(0, s * p.aspect * 0.55);
        ctx.lineTo(-s * 0.48, s * 0.1);
        ctx.closePath();
        ctx.fillStyle = rgba('#FFFFFF', isLightBg ? 0.66 : 0.42);
        ctx.fill();
        ctx.strokeStyle = rgba(p.accentColor, 0.84);
        ctx.lineWidth = 0.9;
        ctx.stroke();
      } else if (p.kind === 'ember') {
        if (settings.glow > 0.1) {
          drawSoftGlow(ctx, s * 2.6, p.accentColor, 0.45);
        }
        ctx.fillStyle = p.accentColor;
        ctx.beginPath();
        ctx.arc(0, 0, s * 0.46, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.ellipse(0, 0, s * p.aspect * 0.54, s * 0.30, 0, 0, Math.PI * 2);
        ctx.fillStyle = mixHex(p.color, palette.line, 0.46);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // 8. Visiting butterflies
  for (const b of butterflies) {
    drawButterfly(ctx, b, palette, pMix);
  }

  // 9. Sparkling unified world-space watering stream, splashes & crafted watering can tool
  const hasActiveWater =
    (waterDrops && waterDrops.length > 0) ||
    (waterSplashes && waterSplashes.length > 0) ||
    (wateringTool && wateringTool.visible && (wateringTool.pourBlend ?? (wateringTool.pouring ? 1 : 0)) > 0.03);
  if (hasActiveWater) {
    drawWaterEffects(ctx, waterDrops, waterSplashes, wateringTool, palette, pMix, now);
  }
  if (wateringTool && wateringTool.visible) {
    drawWateringCan(ctx, wateringTool, pMix, now);
  }

  backStems.length = 0;
  frontStems.length = 0;
  backFlowers.length = 0;
  frontFlowers.length = 0;
}

function buildFlowerSVGGroup(
  variant: StemNode['flowerVariant'],
  r: number,
  palette: GardenPalette,
  glowAmount: number,
  isLightBg: boolean
): string {
  const parts: string[] = [];
  const sw = Math.max(0.9, r * 0.048).toFixed(2);
  if (glowAmount > 0.04) {
    parts.push(`<circle r="${(r * 2.25).toFixed(1)}" fill="url(#tgGlow)"/>`);
  }

  if (variant === 'sakura') {
    const petalSilk = mixHex(palette.flower, '#FFF5F8', isLightBg ? 0.24 : 0.40);
    const eyeDeep = mixHex(palette.flowerDeep, '#9F1239', 0.32);
    const antherGold = mixHex('#FBBF24', palette.line, 0.32);
    for (let i = 0; i < 5; i++) {
      const deg = (i / 5) * 360;
      const fill = i % 2 === 0 ? petalSilk : mixHex(petalSilk, palette.flower, 0.38);
      parts.push(
        `<path transform="rotate(${deg.toFixed(1)})" d="M0,0 C${(r * 0.26).toFixed(1)},${(-r * 0.42).toFixed(1)} ${(r * 0.88).toFixed(1)},${(-r * 0.54).toFixed(1)} ${(r * 1.02).toFixed(1)},${(-r * 0.12).toFixed(1)} L${(r * 0.84).toFixed(1)},0 L${(r * 1.02).toFixed(1)},${(r * 0.12).toFixed(1)} C${(r * 0.88).toFixed(1)},${(r * 0.54).toFixed(1)} ${(r * 0.26).toFixed(1)},${(r * 0.42).toFixed(1)} 0,0 Z" fill="${fill}" stroke="${palette.line}" stroke-width="${sw}"/>`
      );
    }
    parts.push(`<circle r="${(r * 0.16).toFixed(1)}" fill="${eyeDeep}"/>`);
    for (let k = 0; k < 12; k++) {
      const ka = (k / 12) * Math.PI * 2;
      const kr = r * (0.28 + (k % 2) * 0.06);
      const kx = (Math.cos(ka) * kr).toFixed(1);
      const ky = (Math.sin(ka) * kr).toFixed(1);
      parts.push(`<line x1="0" y1="0" x2="${kx}" y2="${ky}" stroke="${palette.line}" stroke-width="${Math.max(0.6, r * 0.022).toFixed(2)}"/>`);
      parts.push(`<circle cx="${kx}" cy="${ky}" r="${Math.max(1.0, r * 0.036).toFixed(2)}" fill="${antherGold}"/>`);
    }
    parts.push(`<circle r="${Math.max(1.2, r * 0.055).toFixed(2)}" fill="${palette.line}"/>`);
    return parts.join('');
  }

  if (variant === 'tulip') {
    const h = r * 1.32;
    const w = r * 0.94;
    const silkHi = mixHex(palette.flower, palette.line, 0.30);
    parts.push(`<g transform="rotate(90)">`);
    for (const s of [-1, 1]) {
      parts.push(
        `<path d="M0,${(h * 0.44).toFixed(1)} C${(s * w * 0.42).toFixed(1)},${(h * 0.10).toFixed(1)} ${(s * w * 0.64).toFixed(1)},${(-h * 0.66).toFixed(1)} ${(s * w * 0.24).toFixed(1)},${(-h * 1.00).toFixed(1)} C${(s * w * 0.04).toFixed(1)},${(-h * 0.80).toFixed(1)} ${(-s * w * 0.08).toFixed(1)},${(-h * 0.24).toFixed(1)} 0,${(h * 0.44).toFixed(1)} Z" fill="${mixHex(palette.flowerDeep, palette.flower, 0.34)}" stroke="${palette.line}" stroke-width="${sw}"/>`
      );
    }
    for (const s of [-1, 1]) {
      parts.push(
        `<path d="M0,${(h * 0.48).toFixed(1)} C${(s * w * 1.12).toFixed(1)},${(h * 0.34).toFixed(1)} ${(s * w * 1.18).toFixed(1)},${(-h * 0.52).toFixed(1)} ${(s * w * 0.50).toFixed(1)},${(-h * 0.92).toFixed(1)} C${(s * w * 0.22).toFixed(1)},${(-h * 0.68).toFixed(1)} ${(s * w * 0.04).toFixed(1)},${(-h * 0.18).toFixed(1)} 0,${(h * 0.48).toFixed(1)} Z" fill="${s === -1 ? palette.flower : silkHi}" stroke="${palette.line}" stroke-width="${sw}"/>`
      );
    }
    parts.push(
      `<path d="M0,${(h * 0.52).toFixed(1)} C${(-w * 0.72).toFixed(1)},${(h * 0.28).toFixed(1)} ${(-w * 0.60).toFixed(1)},${(-h * 0.56).toFixed(1)} 0,${(-h * 0.86).toFixed(1)} C${(w * 0.60).toFixed(1)},${(-h * 0.56).toFixed(1)} ${(w * 0.72).toFixed(1)},${(h * 0.28).toFixed(1)} 0,${(h * 0.52).toFixed(1)} Z" fill="${palette.flower}" stroke="${palette.line}" stroke-width="${sw}"/>`
    );
    parts.push(
      `<path d="M${(-w * 0.36).toFixed(1)},${(h * 0.38).toFixed(1)} Q${(-w * 0.16).toFixed(1)},${(h * 0.60).toFixed(1)} 0,${(h * 0.65).toFixed(1)} Q${(w * 0.16).toFixed(1)},${(h * 0.60).toFixed(1)} ${(w * 0.36).toFixed(1)},${(h * 0.38).toFixed(1)} Q0,${(h * 0.48).toFixed(1)} ${(-w * 0.36).toFixed(1)},${(h * 0.38).toFixed(1)} Z" fill="${palette.stem}"/>`
    );
    parts.push(`</g>`);
    return parts.join('');
  }

  if (variant === 'cosmos' || variant === 'doodle-daisy') {
    const count = variant === 'doodle-daisy' ? 10 : 8;
    const pwFactor = variant === 'doodle-daisy' ? 0.26 : 0.32;
    for (let i = 0; i < count; i++) {
      const deg = (i / count) * 360;
      const pw = r * pwFactor;
      const fill = i % 2 === 0 ? palette.flower : mixHex(palette.flower, palette.line, 0.14);
      parts.push(
        `<path transform="rotate(${deg.toFixed(1)})" d="M0,0 C${(r * 0.30).toFixed(1)},${(-pw * 0.85).toFixed(1)} ${(r * 0.86).toFixed(1)},${(-pw * 0.96).toFixed(1)} ${r.toFixed(1)},0 C${(r * 0.86).toFixed(1)},${(pw * 0.96).toFixed(1)} ${(r * 0.30).toFixed(1)},${(pw * 0.85).toFixed(1)} 0,0 Z" fill="${fill}" stroke="${palette.line}" stroke-width="${sw}"/>`
      );
    }
    parts.push(`<circle r="${(r * 0.27).toFixed(1)}" fill="${palette.flowerDeep}" stroke="${palette.line}" stroke-width="${sw}"/>`);
    return parts.join('');
  }

  if (variant === 'dahlia') {
    const midTint = mixHex(palette.flower, palette.line, 0.22);
    const innerTint = mixHex(palette.flower, palette.line, 0.40);
    const tiers = [
      { count: 14, len: 1.08, pw: 0.24, rot: 0, fill: palette.flower },
      { count: 12, len: 0.82, pw: 0.26, rot: 15, fill: midTint },
      { count: 9, len: 0.54, pw: 0.29, rot: 30, fill: innerTint },
    ];
    for (const tier of tiers) {
      for (let i = 0; i < tier.count; i++) {
        const deg = (i / tier.count) * 360 + tier.rot;
        const pr = r * tier.len;
        const pw = pr * tier.pw;
        parts.push(
          `<path transform="rotate(${deg.toFixed(1)})" d="M0,0 C${(pr * 0.32).toFixed(1)},${(-pw * 0.55).toFixed(1)} ${(pr * 0.82).toFixed(1)},${(-pw * 1.1).toFixed(1)} ${pr.toFixed(1)},0 C${(pr * 0.82).toFixed(1)},${(pw * 1.1).toFixed(1)} ${(pr * 0.32).toFixed(1)},${(pw * 0.55).toFixed(1)} 0,0 Z" fill="${tier.fill}" stroke="${palette.line}" stroke-width="${Math.max(0.7, r * 0.036).toFixed(2)}"/>`
        );
      }
    }
    parts.push(`<circle r="${(r * 0.18).toFixed(1)}" fill="${palette.flowerDeep}" stroke="${palette.line}" stroke-width="${sw}"/>`);
    return parts.join('');
  }

  if (variant === 'lotus') {
    const petalPorcelain = mixHex(palette.flower, palette.line, 0.36);
    const goldPod = mixHex('#F5C84B', palette.line, 0.32);
    for (const [count, len, pw, rot, fill] of [
      [8, 1.12, 0.42, 0, palette.flower],
      [8, 0.86, 0.40, 22.5, petalPorcelain],
    ] as const) {
      for (let i = 0; i < count; i++) {
        const deg = (i / count) * 360 + rot;
        const pr = r * len;
        const pwid = pr * pw;
        parts.push(
          `<path transform="rotate(${deg.toFixed(1)})" d="M0,0 C${(pr * 0.24).toFixed(1)},${(-pwid * 0.96).toFixed(1)} ${(pr * 0.74).toFixed(1)},${(-pwid * 0.80).toFixed(1)} ${(pr * 1.04).toFixed(1)},0 C${(pr * 0.74).toFixed(1)},${(pwid * 0.80).toFixed(1)} ${(pr * 0.24).toFixed(1)},${(pwid * 0.96).toFixed(1)} 0,0 Z" fill="${fill}" stroke="${palette.line}" stroke-width="${sw}"/>`
        );
      }
    }
    parts.push(`<circle r="${(r * 0.18).toFixed(1)}" fill="${goldPod}" stroke="${palette.flowerDeep}" stroke-width="${sw}"/>`);
    return parts.join('');
  }

  if (variant === 'poppy') {
    const blotch = mixHex(palette.flowerDeep, '#140C10', 0.5);
    for (let i = 0; i < 5; i++) {
      const deg = (i / 5) * 360;
      const pw = r * 0.76;
      parts.push(
        `<g transform="rotate(${deg.toFixed(1)})">` +
          `<path d="M0,0 C${(r * 0.24).toFixed(1)},${(-pw * 0.78).toFixed(1)} ${(r * 0.76).toFixed(1)},${(-pw * 1.0).toFixed(1)} ${(r * 0.98).toFixed(1)},0 C${(r * 0.76).toFixed(1)},${(pw * 1.0).toFixed(1)} ${(r * 0.24).toFixed(1)},${(pw * 0.78).toFixed(1)} 0,0 Z" fill="${palette.flower}" stroke="${palette.line}" stroke-width="${sw}"/>` +
          `<ellipse cx="${(r * 0.26).toFixed(1)}" cy="0" rx="${(r * 0.18).toFixed(1)}" ry="${(pw * 0.26).toFixed(1)}" fill="${blotch}" opacity="0.48"/>` +
        `</g>`
      );
    }
    parts.push(`<circle r="${(r * 0.17).toFixed(1)}" fill="${palette.stem}" stroke="${palette.line}" stroke-width="${sw}"/>`);
    return parts.join('');
  }

  if (variant === 'camellia' || variant === 'peony') {
    const blush = mixHex(palette.flower, palette.line, 0.30);
    for (const [count, sc, rot, fill] of [
      [7, 1.02, 0, palette.flower],
      [7, 0.74, 25, blush],
      [6, 0.46, 12, palette.flowerDeep],
    ] as const) {
      for (let i = 0; i < count; i++) {
        const deg = (i / count) * 360 + rot;
        const pr = r * sc;
        parts.push(
          `<path transform="rotate(${deg.toFixed(1)})" d="M0,0 C${(pr * 0.40).toFixed(1)},${(-pr * 0.58).toFixed(1)} ${(pr * 1.02).toFixed(1)},${(-pr * 0.48).toFixed(1)} ${pr.toFixed(1)},0 C${(pr * 1.02).toFixed(1)},${(pr * 0.48).toFixed(1)} ${(pr * 0.40).toFixed(1)},${(pr * 0.58).toFixed(1)} 0,0 Z" fill="${fill}" stroke="${palette.line}" stroke-width="${sw}"/>`
        );
      }
    }
    parts.push(`<circle r="${(r * 0.14).toFixed(1)}" fill="${palette.line}"/>`);
    return parts.join('');
  }

  // Rose & Ink Rose ('doodle')
  for (let i = 0; i < 6; i++) {
    const pd = (i / 6) * 360;
    parts.push(
      `<path transform="rotate(${pd.toFixed(1)})" d="M0,0 C${(r * 0.45).toFixed(1)},${(-r * 0.62).toFixed(1)} ${(r * 1.05).toFixed(1)},${(-r * 0.50).toFixed(1)} ${r.toFixed(1)},0 C${(r * 1.05).toFixed(1)},${(r * 0.50).toFixed(1)} ${(r * 0.45).toFixed(1)},${(r * 0.62).toFixed(1)} 0,0 Z" fill="${palette.flower}" stroke="${palette.line}" stroke-width="${sw}"/>`
    );
  }
  for (let i = 0; i < 5; i++) {
    const pd = (i / 5) * 360 + 28;
    const mr = r * 0.64;
    parts.push(
      `<path transform="rotate(${pd.toFixed(1)})" d="M0,0 C${(mr * 0.40).toFixed(1)},${(-mr * 0.56).toFixed(1)} ${(mr * 1.0).toFixed(1)},${(-mr * 0.46).toFixed(1)} ${mr.toFixed(1)},0 C${(mr * 1.0).toFixed(1)},${(mr * 0.46).toFixed(1)} ${(mr * 0.40).toFixed(1)},${(mr * 0.56).toFixed(1)} 0,0 Z" fill="${palette.flowerDeep}" opacity="0.55"/>`
    );
  }
  const spPts: string[] = [];
  for (let i = 0; i <= 32; i++) {
    const f = i / 32;
    const th = f * 2.35 * Math.PI * 2;
    const sr = r * 0.44 * f;
    spPts.push(`${i === 0 ? 'M' : 'L'}${(Math.cos(th) * sr).toFixed(1)},${(Math.sin(th) * sr).toFixed(1)}`);
  }
  parts.push(`<path d="${spPts.join(' ')}" fill="none" stroke="${palette.line}" stroke-width="${sw}" stroke-linecap="round"/>`);
  return parts.join('');
}

export function buildGardenSVG(
  width: number,
  height: number,
  fontSize: number,
  letters: GardenLetter[],
  palette: GardenPalette,
  settings: GardenSettings,
  now: number,
  stampedFlowers: StampedFlower[] = []
): string {
  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const fontOpt = getFontOption(settings.fontId);
  const isLightBg = relativeLuminance(palette.bg) > 0.36;
  const stemHighlight = mixHex(palette.stem, '#FFFFFF', isLightBg ? 0.16 : 0.28);
  const stemShadow = mixHex(palette.stem, palette.vein, 0.38);

  // De Casteljau cubic Bezier sub-segment [t0, t1] -> true smooth SVG cubic C command
  const subCubicPath = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t0: number, t1: number): string => {
    const lerpPt = (a: Vec2, b: Vec2, t: number): Vec2 => ({
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
    });
    const splitRight = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, t: number) => {
      const ab = lerpPt(a, b, t);
      const bc = lerpPt(b, c, t);
      const cd = lerpPt(c, d, t);
      const abc = lerpPt(ab, bc, t);
      const bcd = lerpPt(bc, cd, t);
      const abcd = lerpPt(abc, bcd, t);
      return [abcd, bcd, cd, d] as const;
    };
    const splitLeft = (a: Vec2, b: Vec2, c: Vec2, d: Vec2, t: number) => {
      const ab = lerpPt(a, b, t);
      const bc = lerpPt(b, c, t);
      const cd = lerpPt(c, d, t);
      const abc = lerpPt(ab, bc, t);
      const bcd = lerpPt(bc, cd, t);
      const abcd = lerpPt(abc, bcd, t);
      return [a, ab, abc, abcd] as const;
    };
    const [a0, a1, a2, a3] = t0 > 0.001 ? splitRight(p0, p1, p2, p3, t0) : [p0, p1, p2, p3];
    const localT = clamp((t1 - t0) / Math.max(0.0001, 1 - t0), 0.01, 1);
    const [b0, b1, b2, b3] = localT < 0.999 ? splitLeft(a0, a1, a2, a3, localT) : [a0, a1, a2, a3];
    return `M${b0.x.toFixed(2)},${b0.y.toFixed(2)} C${b1.x.toFixed(2)},${b1.y.toFixed(2)} ${b2.x.toFixed(2)},${b2.y.toFixed(2)} ${b3.x.toFixed(2)},${b3.y.toFixed(2)}`;
  };

  const lines: string[] = [];
  lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid meet">`
  );
  lines.push(`<defs>`);
  lines.push(
    `<style>@import url('https://fonts.googleapis.com/css2?family=${fontOpt.googleSpec}&amp;display=swap'); .tg-type { font-family: ${fontOpt.family}; font-weight: ${fontOpt.weight}; font-style: ${settings.italic ? 'italic' : 'normal'}; }</style>`
  );
  lines.push(
    `<radialGradient id="tgGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="${palette.flower}" stop-opacity="${(0.32 * settings.glow).toFixed(2)}"/><stop offset="100%" stop-color="${palette.flower}" stop-opacity="0"/></radialGradient>`
  );
  lines.push(
    `<radialGradient id="tgBgA" cx="18%" cy="18%" r="65%"><stop offset="0%" stop-color="${palette.flower}" stop-opacity="${((isLightBg ? 0.11 : 0.24) * settings.glow).toFixed(2)}"/><stop offset="100%" stop-color="${palette.flower}" stop-opacity="0"/></radialGradient>`
  );
  lines.push(
    `<radialGradient id="tgBgB" cx="84%" cy="82%" r="64%"><stop offset="0%" stop-color="${palette.stem}" stop-opacity="${((isLightBg ? 0.09 : 0.22) * settings.glow).toFixed(2)}"/><stop offset="100%" stop-color="${palette.stem}" stop-opacity="0"/></radialGradient>`
  );
  lines.push(
    `<radialGradient id="tgBgC" cx="52%" cy="48%" r="52%"><stop offset="0%" stop-color="${palette.line}" stop-opacity="${((isLightBg ? 0.05 : 0.12) * settings.glow).toFixed(2)}"/><stop offset="100%" stop-color="${palette.line}" stop-opacity="0"/></radialGradient>`
  );
  if (settings.textStyle === 'glow') {
    lines.push(
      `<filter id="tgTextGlow" x="-25%" y="-25%" width="150%" height="150%"><feGaussianBlur stdDeviation="${Math.max(2.5, fontSize * 0.045).toFixed(1)}" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`
    );
  }
  if (settings.textStyle === 'chrome') {
    lines.push(
      `<linearGradient id="tgChrome" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="45%" stop-color="#334155"/><stop offset="55%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="${palette.line}"/></linearGradient>`
    );
  } else if (settings.textStyle === 'prism') {
    lines.push(
      `<linearGradient id="tgPrism" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="#A5F3FC"/><stop offset="45%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="${palette.flower}"/></linearGradient>`
    );
  }
  lines.push(`</defs>`);
  lines.push(`<rect width="100%" height="100%" fill="${palette.bg}"/>`);
  if (settings.glow > 0.02) {
    lines.push(`<rect width="100%" height="100%" fill="url(#tgBgA)"/>`);
    lines.push(`<rect width="100%" height="100%" fill="url(#tgBgB)"/>`);
    lines.push(`<rect width="100%" height="100%" fill="url(#tgBgC)"/>`);
  }

  const backSvg: string[] = [];
  const frontSvg: string[] = [];
  const moteAnchors: Vec2[] = [];

  const svgStemGeoms = new Map<number, ComputedStemGeometry>();
  for (const letter of letters) {
    if (letter.char === ' ' || letter.status !== 'active') continue;
    svgStemGeoms.clear();
    for (const stem of letter.stems) {
      const geom = computeStemGeometry(
        letter,
        stem,
        fontSize,
        now,
        { ...settings, boil: false },
        null,
        undefined,
        svgStemGeoms
      );
      svgStemGeoms.set(stem.id, geom);
      if (geom.growth <= 0.05) continue;
      const baseW = Math.max(2, stem.thickness * fontSize);
      const bucket = stem.layer === 'front' ? frontSvg : backSvg;

      // True smooth cubic Bezier stem path + subtle luminous inner vein highlight
      const stemPathD = subCubicPath(geom.p0, geom.p1, geom.p2, geom.p3, geom.startT, geom.growth);
      bucket.push(
        `<path d="${stemPathD}" fill="none" stroke="${stemShadow}" stroke-width="${(baseW * 0.94).toFixed(2)}" stroke-linecap="round" opacity="0.42"/>`
      );
      bucket.push(
        `<path d="${stemPathD}" fill="none" stroke="${palette.stem}" stroke-width="${(baseW * 0.78).toFixed(2)}" stroke-linecap="round"/>`
      );
      if (settings.vinesEnabled) {
        bucket.push(
          `<path d="${stemPathD}" fill="none" stroke="${stemHighlight}" stroke-width="${Math.max(0.75, baseW * 0.24).toFixed(2)}" stroke-linecap="round" opacity="0.55"/>`
        );
      }

      // Prominent curved rose prickle thorns in vector SVG export
      if (stem.flowerVariant === 'rose' || stem.flowerVariant === 'doodle') {
        const thornTs = [0.28, 0.56];
        for (let ti = 0; ti < thornTs.length; ti++) {
          const tt = thornTs[ti];
          if (geom.growth < tt + 0.04) continue;
          const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, tt);
          const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, tt);
          const len = Math.hypot(tan.x, tan.y) || 1;
          const tx = tan.x / len;
          const ty = tan.y / len;
          const nx = -ty;
          const ny = tx;
          const s = ti % 2 === 0 ? 1 : -1;
          const thSz = baseW * 1.55;
          const pA = `${(pt.x - tx * thSz * 0.55).toFixed(1)},${(pt.y - ty * thSz * 0.55).toFixed(1)}`;
          const pTip = `${(pt.x + nx * thSz * 1.5 * s - tx * thSz * 0.6).toFixed(1)},${(pt.y + ny * thSz * 1.5 * s - ty * thSz * 0.6).toFixed(1)}`;
          const pB = `${(pt.x + tx * thSz * 0.65).toFixed(1)},${(pt.y + ty * thSz * 0.65).toFixed(1)}`;
          bucket.push(
            `<path data-thorn="rose" d="M${pA} Q${(pt.x + nx * thSz * 0.75 * s).toFixed(1)},${(pt.y + ny * thSz * 0.75 * s).toFixed(1)} ${pTip} Q${(pt.x + nx * thSz * 0.35 * s).toFixed(1)},${(pt.y + ny * thSz * 0.35 * s).toFixed(1)} ${pB} Z" fill="${palette.stem}" stroke="${palette.vein}" stroke-width="0.7"/>`
          );
        }
      }

      if (settings.vinesEnabled) {
        for (const td of stem.tendrils) {
          if (td.t < geom.startT + 0.04 || geom.growth < td.t + 0.04) continue;
          const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, td.t);
          const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, td.t);
          const deg = ((Math.atan2(tan.y, tan.x) + td.angle) * 180) / Math.PI;
          const sz = td.size * fontSize;
          const tPts: string[] = [];
          const tSteps = 26;
          for (let k = 0; k <= tSteps; k++) {
            const frac = k / tSteps;
            const sx = frac * sz * 1.24;
            const sy = Math.sin(frac * Math.PI) * sz * 0.22 * td.side;
            const cs = clamp((frac - 0.34) / 0.66, 0, 1);
            const ce = cs * cs;
            const sr = sz * 0.32 * (1 - cs * 0.70) * cs;
            const th = ce * td.turns * Math.PI * 2 * td.side - Math.PI * 0.5 * td.side;
            const x = sx + (cs > 0 ? Math.cos(th) * sr : 0);
            const y = sy + (cs > 0 ? Math.sin(th) * sr : 0);
            tPts.push(`${k === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`);
          }
          bucket.push(
            `<path transform="translate(${pt.x.toFixed(1)},${pt.y.toFixed(1)}) rotate(${deg.toFixed(1)})" d="${tPts.join(' ')}" fill="none" stroke="${palette.stem}" stroke-width="${Math.max(1.0, sz * 0.075).toFixed(2)}" stroke-linecap="round"/>`
          );
        }
      }

      const emitSvgLeaf = (
        px: number,
        py: number,
        deg: number,
        len: number,
        isTerminal = false,
        hasDewdrop = false
      ) => {
        const variant = stem.flowerVariant;
        const isTulip = variant === 'tulip';
        const isLotus = variant === 'lotus';
        const wid = len * (isTulip ? 0.24 : isLotus ? 0.54 : 0.42);
        const effLen = isTulip ? len * 1.32 : isLotus ? len * 0.96 : len;

        let leafPath: string;
        if (variant === 'rose') {
          // Subtle serrated rose leaflet silhouette
          leafPath = `M0,0 C${(effLen * 0.24).toFixed(1)},${(-wid * 0.92).toFixed(1)} ${(effLen * 0.56).toFixed(1)},${(-wid * 0.98).toFixed(1)} ${(effLen * 0.76).toFixed(1)},${(-wid * 0.42).toFixed(1)} L${effLen.toFixed(1)},0 L${(effLen * 0.76).toFixed(1)},${(wid * 0.42).toFixed(1)} C${(effLen * 0.56).toFixed(1)},${(wid * 0.98).toFixed(1)} ${(effLen * 0.24).toFixed(1)},${(wid * 0.92).toFixed(1)} 0,0 Z`;
        } else if (isLotus) {
          // Rounded lily-pad silhouette
          leafPath = `M0,0 C${(effLen * 0.28).toFixed(1)},${(-wid * 1.15).toFixed(1)} ${(effLen * 0.88).toFixed(1)},${(-wid * 0.95).toFixed(1)} ${effLen.toFixed(1)},0 C${(effLen * 0.88).toFixed(1)},${(wid * 0.95).toFixed(1)} ${(effLen * 0.28).toFixed(1)},${(wid * 1.15).toFixed(1)} 0,0 Z`;
        } else {
          leafPath = `M0,0 C${(effLen * 0.32).toFixed(1)},${(-wid).toFixed(1)} ${(effLen * 0.75).toFixed(1)},${(-wid * 0.5).toFixed(1)} ${effLen.toFixed(1)},0 C${(effLen * 0.75).toFixed(1)},${(wid * 0.55).toFixed(1)} ${(effLen * 0.32).toFixed(1)},${(wid * 0.85).toFixed(1)} 0,0 Z`;
        }

        const veins = settings.vinesEnabled
          ? `<line x1="${(effLen * 0.08).toFixed(1)}" y1="0" x2="${(effLen * 0.86).toFixed(1)}" y2="0" stroke="${palette.vein}" stroke-width="1.05" stroke-linecap="round"/>` +
            `<line x1="${(effLen * 0.36).toFixed(1)}" y1="0" x2="${(effLen * 0.56).toFixed(1)}" y2="${(-wid * 0.44).toFixed(1)}" stroke="${palette.vein}" stroke-width="0.7" stroke-linecap="round" opacity="0.65"/>` +
            `<line x1="${(effLen * 0.46).toFixed(1)}" y1="0" x2="${(effLen * 0.66).toFixed(1)}" y2="${(wid * 0.42).toFixed(1)}" stroke="${palette.vein}" stroke-width="0.7" stroke-linecap="round" opacity="0.65"/>`
          : '';
        const dew =
          hasDewdrop && effLen > 12
            ? `<circle cx="${(effLen * 0.58).toFixed(1)}" cy="${(-wid * 0.22).toFixed(1)}" r="${Math.max(1.3, effLen * 0.065).toFixed(1)}" fill="#FFFFFF" opacity="0.78"/>`
            : '';

        bucket.push(
          `<g${isTerminal ? ' data-terminal-leaf="true"' : ''} transform="translate(${px.toFixed(1)},${py.toFixed(1)}) rotate(${deg.toFixed(1)})">` +
            `<path d="${leafPath}" fill="${palette.stem}" stroke="${palette.vein}" stroke-width="0.85"/>` +
            veins +
            dew +
            `</g>`
        );
      };

      for (const leaf of stem.leaves) {
        if (leaf.t < geom.startT + 0.04 || geom.growth < leaf.t + 0.05) continue;
        const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, leaf.t);
        const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, leaf.t);
        const deg = ((Math.atan2(tan.y, tan.x) + leaf.angle) * 180) / Math.PI;
        emitSvgLeaf(pt.x, pt.y, deg, leaf.size * fontSize, false, leaf.hasDewdrop);
      }

      // Unopened delicate flower buds
      for (const bud of stem.buds) {
        if (bud.t < geom.startT + 0.04 || geom.growth < bud.t + 0.06) continue;
        const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, bud.t);
        const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, bud.t);
        const ang = Math.atan2(tan.y, tan.x) + bud.angle;
        const sl = bud.stemLen * fontSize;
        const bx = pt.x + Math.cos(ang) * sl;
        const by = pt.y + Math.sin(ang) * sl;
        const br = bud.budSize * fontSize;
        const deg = (ang * 180) / Math.PI;
        bucket.push(
          `<line x1="${pt.x.toFixed(1)}" y1="${pt.y.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="${palette.stem}" stroke-width="${Math.max(1.1, baseW * 0.44).toFixed(1)}" stroke-linecap="round"/>` +
            `<g transform="translate(${bx.toFixed(1)},${by.toFixed(1)}) rotate(${deg.toFixed(1)})">` +
            `<path d="M0,0 C${(br * 0.45).toFixed(1)},${(-br * 0.72).toFixed(1)} ${(br * 1.25).toFixed(1)},${(-br * 0.45).toFixed(1)} ${(br * 1.65).toFixed(1)},0 C${(br * 1.25).toFixed(1)},${(br * 0.45).toFixed(1)} ${(br * 0.45).toFixed(1)},${(br * 0.72).toFixed(1)} 0,0 Z" fill="${palette.flower}" stroke="${palette.line}" stroke-width="0.8"/>` +
            `<path d="M0,0 Q${(br * 0.5).toFixed(1)},${(-br * 0.55).toFixed(1)} ${(br * 0.85).toFixed(1)},${(-br * 0.25).toFixed(1)} M0,0 Q${(br * 0.5).toFixed(1)},${(br * 0.55).toFixed(1)} ${(br * 0.85).toFixed(1)},${(br * 0.25).toFixed(1)}" fill="none" stroke="${palette.stem}" stroke-width="1.15" stroke-linecap="round"/>` +
            `</g>`
        );
      }

      if (stem.sideFlowers && stem.sideFlowers.length > 0) {
        for (const sf of stem.sideFlowers) {
          if (sf.t < geom.startT + 0.04 || geom.growth < sf.t + 0.05) continue;
          const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, sf.t);
          const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, sf.t);
          const petioleAng = Math.atan2(tan.y, tan.x) + sf.angle;
          const stalkDist = sf.stalkLen * fontSize;
          const endX = pt.x + Math.cos(petioleAng) * stalkDist;
          const endY = pt.y + Math.sin(petioleAng) * stalkDist;
          const deg = ((petioleAng + sf.rotation) * 180) / Math.PI;
          bucket.push(
            `<line x1="${pt.x.toFixed(1)}" y1="${pt.y.toFixed(1)}" x2="${endX.toFixed(1)}" y2="${endY.toFixed(1)}" stroke="${palette.stem}" stroke-width="${Math.max(1.2, baseW * 0.48).toFixed(1)}" stroke-linecap="round"/>`
          );
          bucket.push(
            `<g transform="translate(${endX.toFixed(1)},${endY.toFixed(1)}) rotate(${deg.toFixed(1)})">${buildFlowerSVGGroup(sf.variant, sf.size * fontSize, palette, settings.glow, isLightBg)}</g>`
          );
        }
      }

      if (stem.hasFlower && geom.bloomScale > 0.1) {
        const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        const deg = ((Math.atan2(tan.y, tan.x) + stem.flowerRotation) * 180) / Math.PI;
        const r = stem.flowerSize * fontSize * geom.bloomScale;
        if (moteAnchors.length < 16) moteAnchors.push(tip);

        bucket.push(
          `<g transform="translate(${tip.x.toFixed(1)},${tip.y.toFixed(1)}) rotate(${deg.toFixed(1)})">${buildFlowerSVGGroup(stem.flowerVariant, r, palette, settings.glow, isLightBg)}</g>`
        );
      } else if (!stem.hasFlower && geom.growth > 0.45) {
        // Forked twin terminal leaf spray for pure leafy vine shoots
        const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        const tan = evalCubicBezierTangent(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        const baseDeg = (Math.atan2(tan.y, tan.x) * 180) / Math.PI;
        const tLen = fontSize * 0.155;
        emitSvgLeaf(tip.x, tip.y, baseDeg - 28, tLen, true, false);
        emitSvgLeaf(tip.x, tip.y, baseDeg + 30, tLen * 0.88, true, false);
      }
    }
  }

  lines.push(`<g data-layer="back-botanicals">${backSvg.join('')}</g>`);

  const textFill = settings.textStyle === 'outline'
    ? 'none'
    : settings.textStyle === 'duotone'
      ? rgba(palette.text, 0.16)
      : settings.textStyle === 'chrome'
        ? 'url(#tgChrome)'
        : settings.textStyle === 'prism'
          ? 'url(#tgPrism)'
          : settings.textStyle === 'emboss'
            ? mixHex(palette.bg, palette.text, 0.24)
            : palette.text;
  const textStroke =
    settings.textStyle === 'outline' ||
    settings.textStyle === 'duotone' ||
    settings.textStyle === 'prism' ||
    settings.textStyle === 'chrome' ||
    settings.textStyle === 'glow'
      ? ` stroke="${settings.textStyle === 'glow' ? palette.flower : palette.text}" stroke-width="${Math.max(1.4, fontSize * 0.022).toFixed(1)}" stroke-linejoin="round"`
      : '';
  const textFilter = settings.textStyle === 'glow' ? ` filter="url(#tgTextGlow)"` : '';

  if (settings.textStyle === 'shadow') {
    const off = Math.max(2.5, fontSize * 0.032);
    lines.push(`<g class="tg-type" font-size="${fontSize.toFixed(1)}" fill="${palette.stem}" opacity="${isLightBg ? '0.34' : '0.48'}">`);
    for (const l of letters) {
      if (l.char === ' ' || l.status !== 'active') continue;
      lines.push(`<text x="${(l.x + l.recoilX + off).toFixed(1)}" y="${(l.y + l.recoilY + off * 0.85).toFixed(1)}">${esc(l.char)}</text>`);
    }
    lines.push(`</g>`);
  } else if (settings.textStyle === 'emboss') {
    lines.push(`<g class="tg-type" font-size="${fontSize.toFixed(1)}" fill="#FFFFFF" opacity="${isLightBg ? '0.78' : '0.28'}">`);
    for (const l of letters) {
      if (l.char === ' ' || l.status !== 'active') continue;
      lines.push(`<text x="${(l.x + l.recoilX - 1.8).toFixed(1)}" y="${(l.y + l.recoilY - 1.8).toFixed(1)}">${esc(l.char)}</text>`);
    }
    lines.push(`</g>`);
    lines.push(`<g class="tg-type" font-size="${fontSize.toFixed(1)}" fill="#000000" opacity="${isLightBg ? '0.20' : '0.58'}">`);
    for (const l of letters) {
      if (l.char === ' ' || l.status !== 'active') continue;
      lines.push(`<text x="${(l.x + l.recoilX + 1.8).toFixed(1)}" y="${(l.y + l.recoilY + 1.8).toFixed(1)}">${esc(l.char)}</text>`);
    }
    lines.push(`</g>`);
  } else if (settings.textStyle === 'prism') {
    const sw = Math.max(1.2, fontSize * 0.018).toFixed(1);
    lines.push(`<g class="tg-type" font-size="${fontSize.toFixed(1)}" fill="none" stroke="#7CE8FF" stroke-width="${sw}" opacity="0.40">`);
    for (const l of letters) {
      if (l.char === ' ' || l.status !== 'active') continue;
      lines.push(`<text x="${(l.x + l.recoilX - 1.4).toFixed(1)}" y="${(l.y + l.recoilY - 0.7).toFixed(1)}">${esc(l.char)}</text>`);
    }
    lines.push(`</g>`);
    lines.push(`<g class="tg-type" font-size="${fontSize.toFixed(1)}" fill="none" stroke="${palette.flower}" stroke-width="${sw}" opacity="0.34">`);
    for (const l of letters) {
      if (l.char === ' ' || l.status !== 'active') continue;
      lines.push(`<text x="${(l.x + l.recoilX + 1.4).toFixed(1)}" y="${(l.y + l.recoilY + 0.7).toFixed(1)}">${esc(l.char)}</text>`);
    }
    lines.push(`</g>`);
  }

  lines.push(`<g data-layer="typography" class="tg-type" font-size="${fontSize.toFixed(1)}" fill="${textFill}"${textStroke}${textFilter}>`);
  for (const l of letters) {
    if (l.char === ' ' || l.status !== 'active') continue;
    lines.push(`<text x="${(l.x + l.recoilX).toFixed(1)}" y="${(l.y + l.recoilY).toFixed(1)}">${esc(l.char)}</text>`);
  }
  lines.push(`</g>`);

  for (const sf of stampedFlowers) {
    if (sf.status !== 'active') continue;
    const deg = (sf.rotation * 180) / Math.PI;
    frontSvg.push(
      `<g transform="translate(${sf.x.toFixed(1)},${sf.y.toFixed(1)}) rotate(${deg.toFixed(1)})">${buildFlowerSVGGroup(sf.flowerVariant, sf.size, palette, settings.glow, isLightBg)}</g>`
    );
  }

  // Subtle glowing pollen motes floating around blossoms when ambient glow is enabled
  if (settings.glow > 0.1 && moteAnchors.length > 0) {
    const moteParts: string[] = [];
    for (let mi = 0; mi < Math.min(12, moteAnchors.length); mi++) {
      const m = moteAnchors[mi];
      const ox = Math.sin(mi * 2.4 + 0.7) * fontSize * 0.28;
      const oy = -Math.abs(Math.cos(mi * 1.9)) * fontSize * 0.26 - fontSize * 0.06;
      const mr = Math.max(1.5, fontSize * (0.011 + (mi % 3) * 0.004));
      const mc = mi % 2 === 0 ? palette.line : palette.flower;
      moteParts.push(
        `<circle cx="${(m.x + ox).toFixed(1)}" cy="${(m.y + oy).toFixed(1)}" r="${(mr * 2.8).toFixed(1)}" fill="${mc}" opacity="${(0.14 * settings.glow).toFixed(2)}"/>` +
          `<circle cx="${(m.x + ox).toFixed(1)}" cy="${(m.y + oy).toFixed(1)}" r="${mr.toFixed(1)}" fill="${mc}" opacity="${(0.55 * settings.glow).toFixed(2)}"/>`
      );
    }
    frontSvg.push(`<g data-layer="pollen-motes">${moteParts.join('')}</g>`);
  }

  lines.push(`<g data-layer="front-botanicals">${frontSvg.join('')}</g>`);
  lines.push(`</svg>`);
  return lines.join('\n');
}
