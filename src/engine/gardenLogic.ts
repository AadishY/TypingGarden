import type {
  FlowerStyle,
  FontFamilyId,
  ResolvedFlowerVariant,
  TextRenderStyle,
} from './palettes';
import {
  computeNeighborConstraint,
  constrainStemAngle,
  deflectPrevLetterStems,
  ensureFlowerLegibilityClearance,
  getGlyphWidthRatio,
  getLetterAnatomy,
  isBloomOverlappingLetterBody,
  scoreAnchorWithConstraint,
} from './letterAnatomy';

export interface AnchorPoint {
  u: number;
  v: number;
  nx: number;
  ny: number;
}

export interface LeafNode {
  t: number;
  side: -1 | 1;
  size: number;
  angle: number;
  curve: number;
  hasDewdrop: boolean;
  /** Optional timestamp when watering dynamically sprouted this fresh leaf along an existing stem */
  bornAt?: number;
}

export interface TendrilNode {
  t: number;
  side: -1 | 1;
  size: number;
  turns: number;
  angle: number;
  /** Optional timestamp when watering dynamically unfurled this fresh tendril */
  bornAt?: number;
}

export interface BudNode {
  t: number;
  side: -1 | 1;
  stemLen: number;
  budSize: number;
  angle: number;
}

export interface SideFlowerNode {
  t: number;
  side: -1 | 1;
  size: number;
  angle: number;
  rotation: number;
  variant: ResolvedFlowerVariant;
  petalSeed: number;
  bornAt: number;
  stalkLen: number;
}

export type StemCurveStyle =
  | 'sweeping-arch'
  | 'bowl-weave'
  | 'under-swag'
  | 'bottom-wrap'
  | 'top-drape'
  | 'side-flourish';

export interface StemNode {
  id: number;
  anchor: AnchorPoint;
  reachX: number;
  reachY: number;
  ctrl1X: number;
  ctrl1Y: number;
  ctrl2X: number;
  ctrl2Y: number;
  thickness: number;
  growDelay: number;
  growDuration: number;
  leaves: LeafNode[];
  tendrils: TendrilNode[];
  buds: BudNode[];
  /** Axillary & stem-mounted blossoms dynamically grown along stems and leaves while watering */
  sideFlowers?: SideFlowerNode[];
  hasFlower: boolean;
  flowerSize: number;
  flowerRotation: number;
  flowerVariant: ResolvedFlowerVariant;
  petalSeed: number;
  boilSeed: number;
  swayPhase: number;
  swayOffset: number;
  swayVel: number;
  cut: boolean;
  cutAt: number;
  scatterPhase: number;
  /** Depth order: stems & flowers intertwine naturally both behind and in front of letters */
  layer: 'back' | 'front';
  /** True for stems that gracefully weave across the front of a glyph body */
  crossesGlyph: boolean;
  /** Organic botanical vine archetype driving sweeping S-curves, bottom-to-top wraps, U-loops, and under-swags */
  curveStyle: StemCurveStyle;
  /** Artistic segmented ink break accent along the stem curve */
  hasArtBreak: boolean;
  /** Smooth visual hydration level (unbounded continuous growth during watering) */
  waterLevel?: number;
  /** Target hydration level eased into waterLevel each frame */
  targetWaterLevel?: number;
  /** Timestamp of most recent water droplet impact */
  lastWateredAt?: number;
  /** Timestamp when watering coaxed a pure leafy shoot to unfurl a fresh flower */
  bloomUnlockedAt?: number;
  /** Optional parent stem ID when this vine sprouted as a watered continuation offshoot */
  parentStemId?: number;
  /** Parameter t (0..1) along parent stem curve where this offshoot attaches */
  parentAttachT?: number;
  /** Branch generation depth: 0 = letter root stem, 1+ = watered continuation stems */
  branchDepth?: number;
  /** Number of offshoot stems already branched from this stem */
  branchCount?: number;
  /** Timestamp of most recent branch spawned from this stem */
  lastBranchedAt?: number;
  /** Timestamp of latest sap vitality growth surge (triggers traveling luminous pulse) */
  growthPulseAt?: number;
  /** Cooldown timestamp for dynamic watering-triggered new leaves/tendrils along this stem */
  lastLeafSproutAt?: number;
  /** Cooldown timestamp for dynamic watering-triggered blossoms along stems & leaves */
  lastSideFlowerAt?: number;
}

export type LetterStatus = 'active' | 'withering' | 'clearing';

export interface GardenLetter {
  id: number;
  char: string;
  gardenId: number;
  createdAt: number;
  status: LetterStatus;
  witherAt: number;
  clearAt: number;
  stems: StemNode[];
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  layoutInitialized: boolean;
  width: number;
  recoilX: number;
  recoilY: number;
  recoilVx: number;
  recoilVy: number;
  rippleAt: number;
  /** Cooldown timestamp for watering-triggered new stem sprouts on this letter */
  lastSproutAt?: number;
  /** Cooldown timestamp for watering-triggered flower blooms on this letter so flowers appear gradually */
  lastBloomAt?: number;
}

export interface WaterDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  alpha: number;
  stretch: number;
}

export interface WaterSplash {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  kind: 'ring' | 'droplet';
}

export interface WateringToolState {
  x: number;
  y: number;
  pouring: boolean;
  tilt: number;
  visible: boolean;
  isTouch: boolean;
  /** Smoothed pointer velocity for inertia sway & water sloshing inside can */
  vx?: number;
  vy?: number;
  /** Smooth 0..1 pour intensity envelope for liquid stream filaments */
  pourBlend?: number;
}

export interface FallingPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  flip: number;
  vFlip: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  lineColor: string;
}

export interface PollenMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  phase: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface ShearSpark {
  x: number;
  y: number;
  angle: number;
  createdAt: number;
  color: string;
}

export interface PerchPoint {
  id: string;
  x: number;
  y: number;
  flowerSize: number;
}

export interface Butterfly {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetId: string | null;
  targetX: number;
  targetY: number;
  state: 'arrive' | 'perch' | 'leave';
  stateAt: number;
  flapPhase: number;
  size: number;
  hueTint: string;
  angle: number;
}

export interface StampedFlower {
  id: number;
  x: number;
  y: number;
  createdAt: number;
  status: 'active' | 'withering';
  witherAt: number;
  size: number;
  rotation: number;
  flowerVariant: ResolvedFlowerVariant;
  petalSeed: number;
  swayPhase: number;
}

export interface WitherAshParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  aspect: number;
  rot: number;
  vRot: number;
  alpha: number;
  life: number;
  maxLife: number;
  color: string;
  accentColor: string;
  kind: 'ink' | 'shard' | 'ember';
  swirlPhase: number;
}

export interface GardenSettings {
  boil: boolean;
  /** Strength multiplier for line boil motion (0.2 subtle .. 2.0 expressive; default 1.0) */
  boilStrength: number;
  recoil: number;
  density: number;
  glow: number;
  flowerStyle: FlowerStyle;
  fontId: FontFamilyId;
  textStyle: TextRenderStyle;
  italic: boolean;
  vinesEnabled: boolean;
  vineLength: number;
}

export const DEFAULT_GARDEN_SETTINGS: GardenSettings = {
  boil: true, // Subtle living hand-drawn line boil enabled by default
  boilStrength: 0.4,
  recoil: 18,
  density: 1.0,
  glow: 0.6,
  flowerStyle: 'rose',
  fontId: 'cormorant',
  textStyle: 'solid',
  italic: false,
  vinesEnabled: true,
  vineLength: 1.0,
};

export interface GardenState {
  letters: GardenLetter[];
  currentGardenId: number;
  nextUid: number;
  isDemo: boolean;
}

export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function easeOutBack(t: number): number {
  const c1 = 1.35;
  const c3 = c1 + 1;
  const x = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

export function easeOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

export function easeOutQuart(t: number): number {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 4);
}

export function easeInOutCubic(t: number): number {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

export function easeInOutSine(t: number): number {
  const x = clamp(t, 0, 1);
  return -(Math.cos(Math.PI * x) - 1) / 2;
}

export interface Vec2 {
  x: number;
  y: number;
}

export function evalCubicBezierTo(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  t: number,
  out: Vec2
): Vec2 {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  out.x = mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x;
  out.y = mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y;
  return out;
}

export function evalCubicBezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  return evalCubicBezierTo(p0, p1, p2, p3, t, { x: 0, y: 0 });
}

export function evalCubicBezierTangentTo(
  p0: Vec2,
  p1: Vec2,
  p2: Vec2,
  p3: Vec2,
  t: number,
  out: Vec2
): Vec2 {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const twoMtT = 2 * mt * t;
  const t2 = t * t;
  out.x = 3 * mt2 * (p1.x - p0.x) + 3 * twoMtT * (p2.x - p1.x) + 3 * t2 * (p3.x - p2.x);
  out.y = 3 * mt2 * (p1.y - p0.y) + 3 * twoMtT * (p2.y - p1.y) + 3 * t2 * (p3.y - p2.y);
  return out;
}

export function evalCubicBezierTangent(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  return evalCubicBezierTangentTo(p0, p1, p2, p3, t, { x: 0, y: 0 });
}

export function fallbackAnchorsForChar(char: string): AnchorPoint[] {
  const rng = createRng(hashString(char) + 137);
  const pts: AnchorPoint[] = [];
  const count = 14;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const u = 0.5 + Math.cos(angle) * (0.30 + rng() * 0.14);
    const v = -0.38 + Math.sin(angle) * (0.32 + rng() * 0.10);
    pts.push({
      u: clamp(u, 0.10, 0.90),
      v: clamp(v, -0.76, 0.04),
      nx: Math.cos(angle),
      ny: Math.sin(angle) - 0.35,
    });
  }
  return pts;
}

const WILD_SPECIES: ResolvedFlowerVariant[] = [
  'rose',
  'sakura',
  'doodle',
  'doodle-daisy',
  'tulip',
  'poppy',
  'cosmos',
  'peony',
  'camellia',
  'lotus',
  'dahlia',
];

export function pickFlowerVariant(
  style: FlowerStyle,
  rng: () => number
): ResolvedFlowerVariant {
  if (style === 'wildflower') {
    return WILD_SPECIES[Math.floor(rng() * WILD_SPECIES.length)];
  }
  return style;
}

/**
 * Compute an adaptive density multiplier based on active letter count so short words
 * bloom lushly, 1.0x favors graceful leaves & veins, and high density (up to 2.5x)
 * creates an opulent, full botanical canopy while long sentences stay legible.
 */
export function computeAdaptiveDensity(baseDensity: number, existingActiveCount: number): number {
  const lengthAttenuation = clamp(1.07 - existingActiveCount * 0.020, 0.46, 1.0);
  return clamp(baseDensity * lengthAttenuation, 0.35, 2.5);
}

/**
 * Generate organic, unbroken, round-curved stems, veined leaves, curling tendrils, buds, and blooms
 * anchored around the 360° perimeter of a letter (below, beside, wrapping around, and above)
 * so typography remains crisp, balanced, and responsive across 0.5x–2.5x density.
 */
export function generateStemsForLetter(
  anchors: AnchorPoint[],
  seed: number,
  density: number,
  flowerStyle: FlowerStyle,
  startId: number,
  existingActiveCount = 0,
  char = 'a',
  prevChar: string | null = null,
  nextChar: string | null = null,
  isMultiLine = false,
  neighborFlowerTips: Array<{ u: number; v: number }> = [],
  vineLength = 1.0
): StemNode[] {
  const rng = createRng(seed);
  const pool = anchors.length > 0 ? anchors : fallbackAnchorsForChar(char);
  const effDensity = computeAdaptiveDensity(density, existingActiveCount);
  // Crisp, unmistakably responsive botanical density curve:
  // 0.5x => sparse airy (1 stem), 1.0x => balanced editorial (2-3 stems), 2.5x => lush canopy (6-8 stems)
  const highDensityBoost = density > 1.25 ? (density - 1.25) * 1.45 : 0;
  const lowDensityDamp = density < 0.85 ? (0.85 - density) * 0.9 : 0;
  const baseRoll = (1.62 + rng() * 0.88) * effDensity + highDensityBoost - lowDensityDamp;
  const maxStemsForDensity = isMultiLine
    ? clamp(Math.round(1.6 + effDensity * 1.45), 1, 6)
    : density >= 2.2
      ? 8
      : density >= 1.8
        ? 7
        : density >= 1.4
          ? 5
          : density < 0.72
            ? 1
            : density < 0.92
              ? 2
              : 3;
  const minStemsForDensity = density >= 2.15 && !isMultiLine ? 4 : density >= 1.65 && !isMultiLine ? 3 : 1;
  const stemCount = clamp(
    Math.round(baseRoll),
    Math.min(minStemsForDensity, Math.max(1, pool.length)),
    Math.min(maxStemsForDensity, Math.max(1, pool.length))
  );
  const stems: StemNode[] = [];
  const placedTips: Array<{ u: number; v: number }> = [...neighborFlowerTips];

  const constraint = computeNeighborConstraint(prevChar, char, nextChar, isMultiLine);
  const anatomy = getLetterAnatomy(char);

  // Score anchors using letter anatomy & neighbor exclusion zones (e.g. h+k, d+b, i tittle)
  const weighted = [...pool]
    .map((pt) => ({
      pt,
      score: scoreAnchorWithConstraint(pt, constraint, rng() - 0.5),
    }))
    .sort((a, b) => a.score - b.score)
    .map((entry) => entry.pt);

  const chosen: AnchorPoint[] = [];
  const candidates = weighted.slice(0, Math.min(20, weighted.length));
  const wRatio = getGlyphWidthRatio(char);
  let frontLargeFlowerCount = 0;
  let hasBottomWrapOnLetter = false;
  let hasTopDrapeOnLetter = false;
  const clampedVineLength = clamp(Number.isFinite(vineLength) ? vineLength : 1.0, 0.5, 2.2);

  for (let i = 0; i < stemCount && candidates.length > 0; i++) {
    // Balanced front/back intertwining: ~48% weave in front of letters, ~52% behind
    const isFront = i % 2 === 1 || (i === 0 && rng() < 0.42);
    const lenScale = clamp(1.02 - existingActiveCount * 0.01, 0.72, 1.0);
    // Gentle vertical compaction in multi-line Speed mode so below-baseline loops stay tidy between rows
    const downReachScale = isMultiLine ? 0.68 : 1.0;

    // 360° botanical placement: predominantly upper arches, flank flourishes, & bowl weaves,
    // plus VERY FEW bottom-to-top wraps (~10-14%) and VERY FEW top-to-bottom drapes (~10-14%)
    const canGrowBelow = !constraint.blockLower;
    const isEdgeLetter = prevChar === null || prevChar === ' ';
    const roll = rng();
    const balancedZone = (existingActiveCount + i) % 6;
    const bottomWrapSlot =
      !hasBottomWrapOnLetter &&
      ((existingActiveCount % 4 === 1 && i === 0) ||
        (i > 0 && (existingActiveCount + i) % 7 === 4 && roll < 0.55));
    const topDrapeSlot =
      !hasTopDrapeOnLetter &&
      canGrowBelow &&
      ((existingActiveCount % 4 === 3 && i === (stemCount > 1 ? 1 : 0)) ||
        (i > 0 && (existingActiveCount + i) % 7 === 2 && roll < 0.52));

    let curveStyle: StemCurveStyle;
    if (bottomWrapSlot) {
      curveStyle = 'bottom-wrap';
      hasBottomWrapOnLetter = true;
    } else if (topDrapeSlot) {
      curveStyle = 'top-drape';
      hasTopDrapeOnLetter = true;
    } else if (canGrowBelow && ((i === 1 && roll < 0.22) || (balancedZone === 3 && roll < 0.36))) {
      curveStyle = 'under-swag';
    } else if (balancedZone === 0 || (i === 0 && roll < 0.56)) {
      curveStyle = roll < 0.78 ? 'sweeping-arch' : 'bowl-weave';
    } else if (balancedZone === 1 || (isEdgeLetter && i === stemCount - 1 && roll < 0.65)) {
      curveStyle = roll < 0.60 ? 'side-flourish' : 'bowl-weave';
    } else if (balancedZone === 2 || balancedZone === 4) {
      curveStyle = roll < 0.52 ? 'sweeping-arch' : roll < 0.80 ? 'bowl-weave' : 'side-flourish';
    } else {
      curveStyle = roll < 0.68 ? 'sweeping-arch' : 'side-flourish';
    }

    // Pick the anchor whose position best fits this stem's spatial zone (bottom, top shoulder, flank, or crown)
    let bestIdx = 0;
    let bestFitness = -Infinity;
    const sampleCount = Math.min(candidates.length, 15);
    for (let s = 0; s < sampleCount; s++) {
      const c = candidates[s];
      let minD = 0.85;
      for (const prev of chosen) {
        const d = Math.hypot(c.u - prev.u, c.v - prev.v);
        if (d < minD) minD = d;
      }
      let zoneFit = 0;
      if (curveStyle === 'under-swag' || curveStyle === 'bottom-wrap') {
        zoneFit = c.v * 2.7 + (curveStyle === 'bottom-wrap' ? Math.abs(c.u - 0.5) * 0.5 : 0);
      } else if (curveStyle === 'top-drape') {
        zoneFit = -c.v * 2.5 + Math.abs(c.u - 0.5) * 0.45;
      } else if (curveStyle === 'sweeping-arch') {
        zoneFit = -c.v * 1.35;
      } else if (curveStyle === 'side-flourish') {
        zoneFit = Math.abs(c.u - 0.5) * 1.7;
      } else {
        zoneFit = -Math.abs(c.v + 0.24) * 1.05 + Math.abs(c.u - 0.5) * 0.9;
      }
      const fitness = minD * 1.18 + zoneFit + (rng() - 0.5) * 0.22;
      if (fitness > bestFitness) {
        bestFitness = fitness;
        bestIdx = s;
      }
    }
    const anchor = candidates.splice(bestIdx, 1)[0];
    chosen.push(anchor);

    const crossesGlyph =
      curveStyle === 'bottom-wrap' ||
      curveStyle === 'top-drape' ||
      curveStyle === 'bowl-weave' ||
      (isFront && rng() < 0.34);

    // Organic length randomness:
    // - density & vineLength raise the MAX length randomness ceiling rather than stretching all stems uniformly
    // - short shoots stay intimate & compact so every garden mixes short, medium, and occasional sweeping runners
    const densityExcess = Math.max(0, density - 1.0);
    const lengthExcess = Math.max(0, clampedVineLength - 1.0);
    const lengthDeficit = Math.max(0, 1.0 - clampedVineLength);
    const combinedUpperSpread = densityExcess * 0.65 + lengthExcess;
    const isLongVine =
      !isMultiLine &&
      ((i === 0 && (existingActiveCount % 6 === 2 || existingActiveCount % 7 === 5)) ||
        (combinedUpperSpread > 0.16 &&
          rng() < clamp(0.16 + combinedUpperSpread * 0.18, 0.16, 0.42)));
    // Very few petite accent flowers nestled delicately right on the letter edge (~1 per 4 letters, or tucked short shoots at higher density)
    const isWordAccent =
      stemCount >= 2 &&
      !isLongVine &&
      curveStyle !== 'bottom-wrap' &&
      curveStyle !== 'top-drape' &&
      ((i === stemCount - 1 && existingActiveCount % 4 === 2) ||
        (densityExcess > 0.25 && i > 0 && rng() < 0.26));

    // Three-tier random length envelope: short stays short while medium/long ceilings scale with vineLength + density
    const lengthBandRoll = rng();
    const lengthTier: 'short' | 'medium' | 'long' =
      lengthBandRoll < 0.32 ? 'short' : lengthBandRoll < 0.68 ? 'medium' : 'long';

    let lenJitter: number;
    if (lengthDeficit > 0.03) {
      const shrink = 1.0 - lengthDeficit * 0.52;
      lenJitter =
        lengthTier === 'short'
          ? 0.66 + rng() * 0.20 * shrink
          : lengthTier === 'medium'
            ? 0.78 + rng() * 0.24 * shrink
            : 0.88 + rng() * 0.28 * shrink;
    } else if (densityExcess > 0.05 || lengthExcess > 0.03) {
      if (lengthTier === 'short') {
        lenJitter = 0.70 + rng() * 0.22; // intimate short shoots remain short even at max Length
      } else if (lengthTier === 'medium') {
        lenJitter = 0.90 + rng() * (0.24 + densityExcess * 0.18 + lengthExcess * 0.26);
      } else {
        lenJitter = 1.12 + rng() * (0.26 + densityExcess * 0.24 + lengthExcess * 0.62);
      }
    } else {
      lenJitter = 0.90 + rng() * 0.22;
    }

    const vineLenMul =
      (isWordAccent
        ? 0.34 + rng() * 0.14
        : isLongVine
          ? 0.80 + rng() * (0.16 + densityExcess * 0.16 + lengthExcess * 0.30)
          : 0.54 + rng() * (0.18 + densityExcess * 0.14 + lengthExcess * 0.24)) * lenJitter;

    const outX = anchor.u - 0.5;
    const outY = anchor.v + 0.34;
    let reachX = 0;
    let reachY = 0;
    let ctrl1X = 0;
    let ctrl1Y = 0;
    let ctrl2X = 0;
    let ctrl2Y = 0;
    let len = 0.36 * lenScale * vineLenMul;

    // Compute letter-hugging tangent unit vector so stems first round themselves around the glyph contour,
    // then gracefully spout outward into open botanical pockets!
    const normLen = Math.hypot(anchor.nx, anchor.ny) || 1;
    const nux = anchor.nx / normLen;
    const nuy = anchor.ny / normLen;
    const wrapSign: -1 | 1 =
      anatomy.wrapSideBias !== 0
        ? anatomy.wrapSideBias
        : outX < -0.02
          ? -1
          : outX > 0.02
            ? 1
            : rng() < 0.5
              ? -1
              : 1;
    // Tangent along the letter edge (perpendicular to outward normal)
    const tangX = -nuy * wrapSign;
    const tangY = nux * wrapSign;

    if (isWordAccent) {
      const accentDir = outX >= 0 ? 1 : -1;
      len = (0.13 + rng() * 0.08) * lenScale;
      reachX = accentDir * len * (0.70 + rng() * 0.26);
      reachY = (rng() - 0.48) * len * 0.80;
      ctrl1X = tangX * len * 0.92 - reachY * 0.55;
      ctrl1Y = tangY * len * 0.92 + reachX * 0.55;
      ctrl2X = reachX * 0.86 + reachY * 0.78;
      ctrl2Y = reachY * 0.86 - reachX * 0.78;
    } else if (curveStyle === 'bottom-wrap') {
      const wrapDir = wrapSign;
      const climbH = Math.max(0.32, (0.34 + rng() * 0.20) * lenScale * vineLenMul);
      const endSide = rng() < 0.62 ? wrapDir : -wrapDir;
      reachX = endSide * (0.22 + rng() * 0.16) * lenScale * vineLenMul;
      reachY = -climbH;
      len = Math.hypot(reachX, reachY);
      const dipBelow = (canGrowBelow ? 0.22 + rng() * 0.12 : 0.10 + rng() * 0.07) * lenScale * vineLenMul * downReachScale;
      // Round tightly under & around the letter belly, then whip upward & spout out cleanly
      ctrl1X = wrapDir * (0.54 + rng() * 0.18) * lenScale * vineLenMul;
      ctrl1Y = dipBelow;
      ctrl2X = endSide * (0.48 + rng() * 0.18) * lenScale * vineLenMul - wrapDir * 0.10 * len;
      ctrl2Y = -climbH * (0.48 + rng() * 0.22);
    } else if (curveStyle === 'top-drape') {
      let drapeDir = outX < -0.02 ? -1 : outX > 0.02 ? 1 : wrapSign;
      if (drapeDir < 0 && constraint.blockLeftMid && !constraint.blockRightMid) drapeDir = 1;
      else if (drapeDir > 0 && constraint.blockRightMid && !constraint.blockLeftMid) drapeDir = -1;
      const dropH = Math.max(0.30, (0.36 + rng() * 0.20) * lenScale * vineLenMul * downReachScale);
      const endSide = rng() < 0.64 ? drapeDir : -drapeDir;
      reachX = endSide * (0.18 + rng() * 0.15) * lenScale * vineLenMul;
      reachY = dropH;
      len = Math.hypot(reachX, reachY);
      const archLift = (0.16 + rng() * 0.10) * lenScale * vineLenMul;
      // Arch lightly over the top shoulder, then cascade gracefully downward beside/across the flank
      ctrl1X = drapeDir * (0.44 + rng() * 0.18) * lenScale * vineLenMul;
      ctrl1Y = -archLift + dropH * 0.12;
      ctrl2X = endSide * (0.42 + rng() * 0.16) * lenScale * vineLenMul - drapeDir * 0.08 * len;
      ctrl2Y = dropH * (0.56 + rng() * 0.20);
    } else if (curveStyle === 'under-swag') {
      const sweepDir = outX < -0.04 ? -1 : outX > 0.04 ? 1 : rng() < 0.5 ? -1 : 1;
      len = (0.30 + rng() * 0.18) * lenScale * vineLenMul;
      reachX = sweepDir * (0.20 + rng() * 0.22) * lenScale * vineLenMul;
      reachY = (0.20 + rng() * 0.18) * lenScale * vineLenMul * downReachScale;
      // Curl snugly underneath the baseline before spouting outward in a graceful teardrop swoop
      ctrl1X = -sweepDir * (0.30 + rng() * 0.16) * lenScale * vineLenMul;
      ctrl1Y = reachY * (1.42 + rng() * 0.24);
      ctrl2X = reachX * (1.32 + rng() * 0.22);
      ctrl2Y = reachY * (1.24 + rng() * 0.20);
    } else if (curveStyle === 'bowl-weave') {
      const weaveDir = outX >= 0 ? -1 : 1;
      const dipLow = canGrowBelow && rng() < 0.24;
      len = (0.30 + rng() * 0.18) * lenScale * vineLenMul;
      reachX = weaveDir * (0.23 + rng() * 0.21) * lenScale * vineLenMul;
      reachY = dipLow
        ? (0.14 + rng() * 0.16) * lenScale * vineLenMul * downReachScale
        : -(0.17 + rng() * 0.21) * lenScale * vineLenMul;
      const perpX = -reachY;
      const perpY = reachX;
      const bendSign = dipLow ? 1 : rng() < 0.5 ? -1 : 1;
      const mag1 = (0.86 + rng() * 0.24) * bendSign;
      const mag2 = (0.74 + rng() * 0.22) * -bendSign;
      // Hug around the letter's bowl/stem first (tangential coil), then spout outward with an S-curl
      ctrl1X = tangX * len * 0.42 + reachX * 0.14 + perpX * mag1;
      ctrl1Y = tangY * len * 0.42 + reachY * 0.14 + perpY * mag1 + (dipLow ? 0.14 : 0.04) * len;
      ctrl2X = reachX * 0.84 + perpX * mag2;
      ctrl2Y = reachY * 0.84 + perpY * mag2;
    } else if (curveStyle === 'side-flourish') {
      const sideDir = isEdgeLetter ? -1 : outX < 0 ? -1 : 1;
      len = (0.30 + rng() * 0.18) * lenScale * vineLenMul;
      const verticalSpread = canGrowBelow ? (rng() - 0.42) * 1.15 : (rng() - 0.62) * 0.72;
      const lateralAngle = sideDir < 0 ? Math.PI - verticalSpread : verticalSpread;
      const safeAngle =
        sideDir < 0 && constraint.blockLeftMid
          ? constrainStemAngle(lateralAngle, constraint)
          : sideDir > 0 && constraint.blockRightMid
            ? constrainStemAngle(lateralAngle, constraint)
            : lateralAngle;
      reachX = Math.cos(safeAngle) * len;
      reachY = Math.sin(safeAngle) * len * (Math.sin(safeAngle) > 0 ? downReachScale : 1);
      const perpX = -reachY;
      const perpY = reachX;
      const bendSign = rng() < 0.5 ? -1 : 1;
      const mag1 = (0.84 + rng() * 0.24) * bendSign;
      const mag2 = (0.68 + rng() * 0.22) * (rng() < 0.68 ? -bendSign : bendSign * 0.72);
      // Round closely around the side stroke of the letter before flaring outward
      ctrl1X = tangX * len * 0.36 + reachX * 0.14 + perpX * mag1;
      ctrl1Y = tangY * len * 0.36 + reachY * 0.14 + perpY * mag1;
      ctrl2X = reachX * 0.84 + perpX * mag2;
      ctrl2Y = reachY * 0.84 + perpY * mag2;
    } else {
      const dirX = outX * 1.12 + anchor.nx * 0.52 + (rng() - 0.5) * 0.72;
      const dirY = outY * 0.76 + anchor.ny * 0.40 - (anchor.v < -0.2 ? 0.76 : 0.46);
      const rawAngle = Math.atan2(dirY, dirX);
      const baseAngle = constrainStemAngle(rawAngle, constraint);

      len = (0.32 + rng() * 0.19) * lenScale * vineLenMul;
      reachX = Math.cos(baseAngle) * len;
      reachY = Math.sin(baseAngle) * len - 0.02 * len;

      const perpX = -reachY;
      const perpY = reachX;
      const bendSign = rng() < 0.5 ? -1 : 1;
      const bendMag1 = (0.82 + rng() * 0.26) * bendSign;
      const bendMag2 = (0.68 + rng() * 0.22) * (rng() < 0.74 ? -bendSign : bendSign * 0.72);

      // First curl tangentially around the letter crown/shoulder, then spout outward in a lush botanical arc
      ctrl1X = tangX * len * 0.38 + reachX * 0.15 + perpX * bendMag1;
      ctrl1Y = tangY * len * 0.38 + reachY * 0.15 + perpY * bendMag1 - 0.02 * len;
      ctrl2X = reachX * 0.84 + perpX * bendMag2;
      ctrl2Y = reachY * 0.84 + perpY * bendMag2 - 0.02 * len;
    }

    // Determine bloom size upfront so legibility clearance & spacing account for actual petal radius
    const sizeWeight = isWordAccent
      ? 0.42 + rng() * 0.08
      : curveStyle === 'under-swag' || curveStyle === 'top-drape'
        ? 0.86 + rng() * 0.20
        : isLongVine
          ? 1.04 + rng() * 0.16
          : 0.88 + rng() * 0.20;
    const flowerSize = (0.140 + rng() * 0.072) * lenScale * sizeWeight;

    // Per-character legibility check (keeps even petite word-accent blooms on clean outer edges, never burying 'd'/'a'/'o')
    const cleared = ensureFlowerLegibilityClearance(
      char,
      anchor.u,
      anchor.v,
      reachX,
      reachY,
      curveStyle === 'under-swag' || curveStyle === 'top-drape',
      flowerSize
    );
    reachX = cleared.reachX;
    reachY = cleared.reachY;

    // Refined stem length cap: crisp & compact at 1.0x; rising vineLength widens MAX length randomness
    // while keeping short-tier shoots compact so short, medium, and long stems coexist organically
    const tierOffset = densityExcess > 0.35 ? ((i % 3) - 1) * 0.055 * Math.min(1, densityExcess) : 0;
    const densityReachAllowance = isMultiLine
      ? densityExcess * 0.08
      : densityExcess * (0.09 + rng() * 0.16) + Math.max(0, tierOffset);
    const lengthReachAllowance =
      lengthDeficit > 0.03
        ? -lengthDeficit * (isMultiLine ? 0.14 : 0.24)
        : lengthTier === 'short'
          ? 0
          : lengthTier === 'medium'
            ? lengthExcess * (isMultiLine ? 0.07 : 0.16)
            : lengthExcess * (isMultiLine ? 0.14 : 0.36);
    const maxAllowedReach = Math.max(
      0.18,
      (isLongVine ? 0.51 : isMultiLine ? 0.36 : 0.44) + densityReachAllowance + lengthReachAllowance
    );
    const capReach = (limit: number) => {
      const d = Math.hypot(reachX, reachY);
      if (d > limit) {
        const ratio = limit / d;
        reachX *= ratio;
        reachY *= ratio;
        ctrl1X *= ratio;
        ctrl1Y *= ratio;
        ctrl2X *= ratio;
        ctrl2Y *= ratio;
        len = limit;
      }
    };
    capReach(maxAllowedReach);

    // Allow expressive rounded Bezier control arms so stems hug & coil around letters before spouting out
    const maxCtrl = maxAllowedReach * 1.48;
    const c1Dist = Math.hypot(ctrl1X, ctrl1Y);
    if (c1Dist > maxCtrl) {
      const s = maxCtrl / c1Dist;
      ctrl1X *= s;
      ctrl1Y *= s;
    }
    const c2Dist = Math.hypot(ctrl2X, ctrl2Y);
    if (c2Dist > maxCtrl) {
      const s = maxCtrl / c2Dist;
      ctrl2X *= s;
      ctrl2Y *= s;
    }

    // Refined inter-flower minimum-spacing repulsion in true font-size space so blooms frame letters cleanly
    const minBloomClearance = isMultiLine ? 0.29 : 0.36;
    const tipDistToExisting = (rx: number, ry: number) => {
      const tx = anchor.u * wRatio + rx;
      const ty = anchor.v + ry;
      let nearest = Infinity;
      for (const existing of placedTips) {
        const d = Math.hypot(tx - existing.u, ty - existing.v);
        if (d < nearest) nearest = d;
      }
      return nearest;
    };

    let currentClear = tipDistToExisting(reachX, reachY);
    if (currentClear < minBloomClearance && placedTips.length > 0) {
      // Search 14 angles around the letter perimeter for the cleanest open pocket that preserves legibility
      const baseDist = Math.hypot(reachX, reachY) || 0.33;
      const origAngle = Math.atan2(reachY, reachX);
      let bestAngle = origAngle;
      let bestDistMul = 1.0;
      let bestScore =
        currentClear - (isBloomOverlappingLetterBody(char, anchor.u, anchor.v, reachX, reachY, flowerSize) ? 0.34 : 0);
      const searchDeltas = [
        0.38, -0.38, 0.76, -0.76, 1.15, -1.15, 1.55, -1.55, 1.98, -1.98, 2.45, -2.45, Math.PI,
      ];
      for (const delta of searchDeltas) {
        const candAngle = origAngle + delta;
        const sinC = Math.sin(candAngle);
        if (curveStyle === 'bottom-wrap' && sinC > -0.35) continue;
        if (curveStyle === 'top-drape' && sinC < 0.35) continue;
        const candX = Math.cos(candAngle) * baseDist;
        const candY = sinC * baseDist * (sinC > 0 ? downReachScale : 1);
        const clear = tipDistToExisting(candX, candY);
        const bodyPenalty = isBloomOverlappingLetterBody(char, anchor.u, anchor.v, candX, candY, flowerSize) ? 0.34 : 0;
        const score = clear - bodyPenalty - Math.abs(delta) * 0.012;
        if (score > bestScore) {
          bestScore = score;
          bestAngle = candAngle;
          bestDistMul = 1.0;
        }
        // Also probe slightly extended reach when clearance is still tight
        if (clear < minBloomClearance && baseDist * 1.16 <= maxAllowedReach) {
          const extX = candX * 1.15;
          const extY = candY * 1.15;
          const extClear = tipDistToExisting(extX, extY);
          const extPenalty = isBloomOverlappingLetterBody(char, anchor.u, anchor.v, extX, extY, flowerSize) ? 0.34 : 0;
          const extScore = extClear - extPenalty - Math.abs(delta) * 0.012 - 0.015;
          if (extScore > bestScore) {
            bestScore = extScore;
            bestAngle = candAngle;
            bestDistMul = 1.15;
          }
        }
      }
      if (bestAngle !== origAngle || bestDistMul !== 1.0) {
        const rot = bestAngle - origAngle;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const rotVec = (vx: number, vy: number) => ({
          x: (vx * cosR - vy * sinR) * bestDistMul,
          y: (vx * sinR + vy * cosR) * bestDistMul,
        });
        const rReach = rotVec(reachX, reachY);
        const rC1 = rotVec(ctrl1X, ctrl1Y);
        const rC2 = rotVec(ctrl2X, ctrl2Y);
        reachX = rReach.x;
        reachY = rReach.y * (rReach.y > 0 ? downReachScale : 1);
        ctrl1X = rC1.x;
        ctrl1Y = rC1.y;
        ctrl2X = rC2.x;
        ctrl2Y = rC2.y;
        capReach(Math.min(0.98, maxAllowedReach + 0.045));
        currentClear = tipDistToExisting(reachX, reachY);
      }
    }

    // Post-repulsion legibility guard: ensure spacing rotation never rotated a flower back over the letter body
    if (isBloomOverlappingLetterBody(char, anchor.u, anchor.v, reachX, reachY, flowerSize)) {
      const reCleared = ensureFlowerLegibilityClearance(
        char,
        anchor.u,
        anchor.v,
        reachX,
        reachY,
        curveStyle === 'under-swag' || curveStyle === 'top-drape',
        flowerSize
      );
      reachX = reCleared.reachX;
      reachY = reCleared.reachY;
      capReach(Math.min(0.98, maxAllowedReach + 0.045));
      currentClear = tipDistToExisting(reachX, reachY);
    }

    // Lush blooming typography with only VERY FEW empty leaf-only veined shoots (~12–16%) for delicate breathing room
    const severelyCrowded = placedTips.length > 0 && currentClear < minBloomClearance * 0.58;
    const leafyRoll = (((seed * 37 + (startId + i) * 73 + i * 29) >>> 0) % 100) / 100;
    const isRareEmptyLeafy = i > 0 && leafyRoll < 0.14;
    const isRareSingleShootLeafy =
      i === 0 && stemCount === 1 && existingActiveCount > 0 && existingActiveCount % 7 === 3 && leafyRoll < 0.55;
    const hasFlower = severelyCrowded
      ? leafyRoll < 0.35
      : isWordAccent
        ? leafyRoll < 0.82
        : isRareSingleShootLeafy
          ? false
          : i === 0
            ? true
            : !isRareEmptyLeafy;

    if (hasFlower) {
      placedTips.push({ u: anchor.u * wRatio + reachX, v: anchor.v + reachY });
    }

    // Lush leaf & vein distribution: pure leafy shoots and high-density stems carry richer alternating foliage
    const extraFoliage = (!hasFlower ? 1 : 0) + (density >= 1.65 ? 1 : 0);
    const rawLeafCount = (len > 0.38 ? 3 : len > 0.23 ? 2 : 1) + extraFoliage;
    const leafCount = clamp(rawLeafCount, 1, density >= 1.8 ? 4 : 3);
    const leaves: LeafNode[] = [];
    const leafStartT = 0.24;
    const leafEndT = hasFlower ? 0.70 : 0.76;
    const leafSpan = Math.max(0.08, leafEndT - leafStartT);
    const minLeafStep = leafCount >= 4 ? 0.14 : 0.19;
    // First leaf biases outward away from letter core, then alternates cleanly down the stem
    let side: -1 | 1 = anchor.u < 0.5 ? -1 : 1;
    for (let l = 0; l < leafCount; l++) {
      const baseT =
        leafCount === 1
          ? leafStartT + leafSpan * 0.48
          : leafStartT + (l / (leafCount - 1)) * leafSpan;
      const jitter = leafCount > 1 ? (rng() - 0.5) * 0.028 : (rng() - 0.5) * 0.05;
      const minAllowedT = l > 0 ? leaves[l - 1].t + minLeafStep : leafStartT;
      const t = clamp(Math.max(minAllowedT, baseT + jitter), leafStartT, leafEndT);
      leaves.push({
        t,
        side,
        size: (0.112 + rng() * 0.050) * (1 - l * 0.09) * lenScale,
        angle: (0.48 + rng() * 0.26) * side,
        curve: (0.28 + rng() * 0.22) * side,
        hasDewdrop: l === 0 && rng() < 0.50,
      });
      side = side === 1 ? -1 : 1;
    }

    // Expressive curlicue vine tendrils sprouting along the curved stem (richer on leafy shoots & higher density)
    const tendrils: TendrilNode[] = [];
    const tendrilCount =
      density >= 1.75
        ? 1 + (rng() < 0.72 ? 1 : 0)
        : !hasFlower || curveStyle === 'side-flourish'
          ? 1 + (rng() < 0.52 ? 1 : 0)
          : rng() < 0.78
            ? 1
            : 0;
    for (let ti = 0; ti < tendrilCount; ti++) {
      const tSide: -1 | 1 = ti % 2 === 0 ? (rng() < 0.5 ? -1 : 1) : (rng() < 0.5 ? 1 : -1);
      const isTipCurl = (curveStyle === 'side-flourish' || !hasFlower) && ti === tendrilCount - 1;
      tendrils.push({
        t: isTipCurl ? 0.88 : clamp(0.28 + ti * 0.34 + rng() * 0.18, 0.22, 0.84),
        side: tSide,
        size: (isTipCurl ? 0.145 + rng() * 0.075 : 0.11 + rng() * 0.07) * lenScale,
        turns: 1.9 + rng() * 0.85,
        angle: isTipCurl ? tSide * 0.36 : tSide * (0.60 + rng() * 0.46),
      });
    }

    // Occasional delicate unopened secondary flower bud
    const buds: BudNode[] = [];
    if ((i === 0 || density >= 1.7) && rng() < (density >= 1.7 ? 0.52 : 0.34)) {
      const bSide: -1 | 1 = rng() < 0.5 ? -1 : 1;
      buds.push({
        t: 0.46 + rng() * 0.22,
        side: bSide,
        stemLen: (0.10 + rng() * 0.065) * lenScale,
        budSize: (0.048 + rng() * 0.024) * lenScale,
        angle: bSide * (0.44 + rng() * 0.28),
      });
    }

    // Front-layer legibility guard: never stack 2 large front flowers on the same letter
    // or place a front flower directly over a letter's bowl/ascender stroke
    const overlapsBody =
      hasFlower &&
      isBloomOverlappingLetterBody(char, anchor.u, anchor.v, reachX, reachY, flowerSize);
    const isLargeBloom = hasFlower && flowerSize > 0.11;
    let resolvedLayer: 'back' | 'front';
    if (overlapsBody) {
      resolvedLayer = 'back';
    } else if (isLargeBloom && frontLargeFlowerCount >= 1) {
      resolvedLayer = 'back';
    } else if (isWordAccent || isFront) {
      resolvedLayer = 'front';
      if (isLargeBloom) {
        frontLargeFlowerCount++;
      }
    } else {
      resolvedLayer = 'back';
    }

    stems.push({
      id: startId + i,
      anchor,
      reachX,
      reachY,
      ctrl1X,
      ctrl1Y,
      ctrl2X,
      ctrl2Y,
      thickness: (isWordAccent ? 0.010 : 0.013 + rng() * 0.006) * lenScale,
      growDelay: i * 95 + Math.floor(rng() * 55),
      growDuration: isWordAccent ? 460 + Math.floor(rng() * 130) : 640 + Math.floor(rng() * 220),
      leaves: isWordAccent ? leaves.slice(0, 1) : leaves,
      tendrils: isWordAccent ? [] : tendrils,
      buds: isWordAccent ? [] : buds,
      hasFlower,
      flowerSize,
      flowerRotation: rng() * Math.PI * 2,
      flowerVariant: pickFlowerVariant(flowerStyle, rng),
      petalSeed: Math.floor(rng() * 100000),
      boilSeed: Math.floor(rng() * 10000),
      swayPhase: rng() * Math.PI * 2,
      swayOffset: 0,
      swayVel: 0,
      cut: false,
      cutAt: 0,
      scatterPhase: rng(),
      layer: resolvedLayer,
      crossesGlyph,
      curveStyle,
      hasArtBreak: false, // Always continuous unbroken veins
      waterLevel: 0,
      targetWaterLevel: 0,
      lastWateredAt: 0,
    });
  }

  return stems;
}

export function createInitialGardenState(): GardenState {
  return {
    letters: [],
    currentGardenId: 1,
    nextUid: 1,
    isDemo: false,
  };
}

export function addLetterToGarden(
  state: GardenState,
  char: string,
  anchors: AnchorPoint[],
  now: number,
  settings: GardenSettings,
  seedOffset = 0
): { state: GardenState; added: GardenLetter } {
  const id = state.nextUid;
  const seed = hashString(`${char}:${id}:${state.currentGardenId}:${seedOffset}`);
  const isSpace = char === ' ';
  const existingActive = state.letters.filter((l) => l.status === 'active' && l.char !== ' ').length;

  // Locate immediate preceding active letter to enforce pairwise anti-overlap (e.g. 'h' + 'k')
  let prevActiveIdx = -1;
  for (let i = state.letters.length - 1; i >= 0; i--) {
    if (state.letters[i].status === 'active') {
      prevActiveIdx = i;
      break;
    }
  }
  const prevChar = prevActiveIdx >= 0 ? state.letters[prevActiveIdx].char : null;

  // Gather flower tip coordinates (in font-size space relative to currChar's left edge)
  // from up to 2 immediately preceding active letters so adjacent blooms never pile together
  const neighborFlowerTips: Array<{ u: number; v: number }> = [];
  if (!isSpace) {
    let stepsBack = 0;
    let accumWidth = 0;
    for (let i = state.letters.length - 1; i >= 0 && stepsBack < 2; i--) {
      const prevL = state.letters[i];
      if (prevL.status !== 'active') continue;
      if (prevL.char === ' ') break;
      stepsBack++;
      const prevWRatio = getGlyphWidthRatio(prevL.char);
      accumWidth += prevWRatio;
      for (const st of prevL.stems) {
        if (!st.hasFlower) continue;
        neighborFlowerTips.push({
          u: st.anchor.u * prevWRatio + st.reachX - accumWidth,
          v: st.anchor.v + st.reachY,
        });
      }
    }
  }

  const stems = isSpace
    ? []
    : generateStemsForLetter(
        anchors,
        seed,
        settings.density,
        settings.flowerStyle,
        id * 100,
        existingActive,
        char,
        prevChar,
        null,
        existingActive > 16,
        neighborFlowerTips,
        settings.vineLength
      );

  const added: GardenLetter = {
    id,
    char,
    gardenId: state.currentGardenId,
    createdAt: now,
    status: 'active',
    witherAt: 0,
    clearAt: 0,
    stems,
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    layoutInitialized: false,
    width: 0,
    recoilX: 0,
    recoilY: -settings.recoil * 0.44,
    recoilVx: 0,
    recoilVy: 0,
    rippleAt: now,
  };

  const updatedLetters = state.letters.map((letter, idx) => {
    if (letter.status !== 'active') return letter;
    const distFromEnd = state.letters.length - idx;
    const falloff = Math.exp(-distFromEnd * 0.45);
    const kick = settings.recoil * 0.28 * falloff;

    // Retroactively deflect rightward-reaching stems on the immediately preceding letter
    const baseStems =
      !isSpace && idx === prevActiveIdx && letter.char !== ' '
        ? deflectPrevLetterStems(letter.char, letter.stems, char)
        : letter.stems;

    return {
      ...letter,
      recoilX: letter.recoilX - kick,
      stems: baseStems.map((s) => ({
        ...s,
        swayVel: s.swayVel - (0.055 + (s.id % 3) * 0.022) * falloff * (settings.recoil / 20),
      })),
    };
  });

  return {
    added,
    state: {
      ...state,
      letters: [...updatedLetters, added],
      nextUid: id + 1,
    },
  };
}

/**
 * Insert a normal word space without cutting any existing stems.
 * Keeps gardenId incremented per word while leaving all vines naturally rooted.
 */
export function addSpaceToGarden(
  state: GardenState,
  now: number
): { state: GardenState; cutCount: number } {
  const spaceLetter: GardenLetter = {
    id: state.nextUid,
    char: ' ',
    gardenId: state.currentGardenId,
    createdAt: now,
    status: 'active',
    witherAt: 0,
    clearAt: 0,
    stems: [],
    x: 0,
    y: 0,
    targetX: 0,
    targetY: 0,
    layoutInitialized: false,
    width: 0,
    recoilX: 0,
    recoilY: 0,
    recoilVx: 0,
    recoilVy: 0,
    rippleAt: now,
  };

  return {
    cutCount: 0,
    state: {
      ...state,
      letters: [...state.letters, spaceLetter],
      currentGardenId: state.currentGardenId + 1,
      nextUid: state.nextUid + 1,
    },
  };
}

/** Backward-compatible alias that now performs a clean normal space without cutting stems */
export const cutStemsForNewGarden = addSpaceToGarden;

export function witherLastLetter(
  state: GardenState,
  now: number
): { state: GardenState; withered: GardenLetter | null } {
  let targetIdx = -1;
  for (let i = state.letters.length - 1; i >= 0; i--) {
    if (state.letters[i].status === 'active') {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx === -1) {
    return { state, withered: null };
  }

  const target = state.letters[targetIdx];
  if (target.char === ' ') {
    const nextLetters = state.letters.filter((_, i) => i !== targetIdx);
    const remainingActive = nextLetters.filter((l) => l.status === 'active');
    const prevGardenId =
      remainingActive.length > 0
        ? remainingActive[remainingActive.length - 1].gardenId
        : 1;
    return {
      withered: target,
      state: {
        ...state,
        letters: nextLetters,
        currentGardenId: prevGardenId,
      },
    };
  }

  // Anchor withered letter smoothly in place with zero spring-bounce or shake
  const witheredLetter: GardenLetter = {
    ...target,
    status: 'withering',
    witherAt: now,
    x: target.x + target.recoilX,
    y: target.y + target.recoilY,
    targetX: target.x + target.recoilX,
    targetY: target.y + target.recoilY,
    recoilX: 0,
    recoilY: 0,
    recoilVx: 0,
    recoilVy: 0,
  };

  const letters = state.letters.map((l, i) => (i === targetIdx ? witheredLetter : l));
  return {
    withered: witheredLetter,
    state: {
      ...state,
      letters,
    },
  };
}

export function clearGarden(state: GardenState, now: number): GardenState {
  if (state.letters.length === 0) return state;
  let activeIdx = 0;
  return {
    ...state,
    isDemo: false,
    currentGardenId: state.currentGardenId + 1,
    letters: state.letters.map((l) => {
      if (l.status !== 'active') return l;
      const stagger = Math.min(260, activeIdx * 20);
      activeIdx++;
      const fx = l.x + l.recoilX;
      const fy = l.y + l.recoilY;
      return {
        ...l,
        status: 'clearing',
        clearAt: now + stagger,
        x: fx,
        y: fy,
        targetX: fx,
        targetY: fy,
        recoilX: 0,
        recoilY: 0,
        recoilVx: 0,
        recoilVy: 0,
      };
    }),
  };
}

/**
 * Trigger a graceful cascading wither across all active letters (used when advancing
 * to a new sentence in Speed Typing so old words visibly wilt and shed petals while
 * the user can immediately begin typing the next sentence).
 */
export function witherGardenCascade(state: GardenState, now: number): GardenState {
  if (state.letters.length === 0) return state;
  let activeIdx = 0;
  return {
    ...state,
    isDemo: false,
    currentGardenId: state.currentGardenId + 1,
    letters: state.letters.map((l) => {
      if (l.status !== 'active') return l;
      const stagger = Math.min(320, activeIdx * 18);
      activeIdx++;
      const fx = l.x + l.recoilX;
      const fy = l.y + l.recoilY;
      return {
        ...l,
        status: 'withering',
        witherAt: now + stagger,
        x: fx,
        y: fy,
        targetX: fx,
        targetY: fy,
        recoilX: 0,
        recoilY: 0,
        recoilVx: 0,
        recoilVy: 0,
      };
    }),
  };
}

export function createStampedFlower(
  id: number,
  x: number,
  y: number,
  now: number,
  fontSize: number,
  flowerStyle: FlowerStyle
): StampedFlower {
  const rng = createRng(hashString(`stamp:${id}:${Math.round(x)}:${Math.round(y)}`));
  return {
    id,
    x,
    y,
    createdAt: now,
    status: 'active',
    witherAt: 0,
    size: clamp(fontSize * (0.11 + rng() * 0.052), 11, 22),
    rotation: rng() * Math.PI * 2,
    flowerVariant: pickFlowerVariant(flowerStyle, rng),
    petalSeed: Math.floor(rng() * 100000),
    swayPhase: rng() * Math.PI * 2,
  };
}

/**
 * Emit peeling ink-ash flecks, botanical embers, or refractive glass shards directly from
 * a withering letter's contour so text visibly erodes and drifts away in sync with its flowers.
 */
export function createTextWitherParticles(
  letter: GardenLetter,
  fontSize: number,
  textColor: string,
  accentColor: string,
  textStyle: TextRenderStyle,
  count = 11
): WitherAshParticle[] {
  if (letter.char === ' ') return [];
  const rng = createRng(hashString(`wither:${letter.id}:${letter.char}:${Math.round(letter.x)}`));
  const particles: WitherAshParticle[] = [];
  const baseX = letter.x + letter.recoilX;
  const baseY = letter.y + letter.recoilY;
  const w = Math.max(fontSize * 0.35, letter.width);

  for (let i = 0; i < count; i++) {
    const stemAnchor = letter.stems[i % Math.max(1, letter.stems.length)]?.anchor;
    const u = stemAnchor && i < letter.stems.length ? stemAnchor.u : 0.14 + rng() * 0.72;
    const v = stemAnchor && i < letter.stems.length ? stemAnchor.v : -0.74 + rng() * 0.76;

    const isCrystalStyle = textStyle === 'chrome' || textStyle === 'prism';
    const kind: WitherAshParticle['kind'] = isCrystalStyle
      ? i % 3 === 0
        ? 'ember'
        : 'shard'
      : i % 4 === 0
        ? 'ember'
        : 'ink';

    particles.push({
      x: baseX + u * w + (rng() - 0.5) * fontSize * 0.07,
      y: baseY + v * fontSize + (rng() - 0.5) * fontSize * 0.07,
      vx: (rng() - 0.5) * 0.55,
      vy: 0.06 + rng() * 0.36,
      size: clamp(fontSize * (0.015 + rng() * 0.022), 1.8, 4.4),
      aspect: kind === 'shard' ? 1.65 + rng() * 0.9 : 1.1 + rng() * 0.65,
      rot: rng() * Math.PI * 2,
      vRot: (rng() - 0.5) * 0.07,
      alpha: 0.46 + rng() * 0.24,
      life: 0,
      maxLife: 48 + rng() * 34,
      color: textColor,
      accentColor,
      kind,
      swirlPhase: rng() * Math.PI * 2,
    });
  }

  return particles;
}

export const WITHER_DURATION_MS = 820;
export const CLEAR_DURATION_MS = 820;

export function pruneFinishedLetters(state: GardenState, now: number): GardenState {
  const letters = state.letters;
  let hasExpired = false;
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (
      (l.status === 'withering' && now - l.witherAt >= WITHER_DURATION_MS) ||
      (l.status === 'clearing' && now - l.clearAt >= CLEAR_DURATION_MS)
    ) {
      hasExpired = true;
      break;
    }
  }
  if (!hasExpired) return state;

  const kept: GardenLetter[] = [];
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (l.status === 'withering' && now - l.witherAt >= WITHER_DURATION_MS) continue;
    if (l.status === 'clearing' && now - l.clearAt >= CLEAR_DURATION_MS) continue;
    kept.push(l);
  }
  return { ...state, letters: kept };
}

export function getGardenMetrics(state: GardenState): {
  text: string;
  activeLetterCount: number;
  gardenCount: number;
  wordCount: number;
} {
  let text = '';
  let activeLetterCount = 0;
  let wordCount = 0;
  let inWord = false;
  const gardenIds = new Set<number>();

  for (let i = 0; i < state.letters.length; i++) {
    const l = state.letters[i];
    if (l.status !== 'active') continue;
    text += l.char;
    if (l.char === ' ' || l.char === '\t' || l.char === '\n') {
      inWord = false;
    } else {
      activeLetterCount++;
      gardenIds.add(l.gardenId);
      if (!inWord) {
        wordCount++;
        inWord = true;
      }
    }
  }

  return {
    text,
    activeLetterCount,
    gardenCount: gardenIds.size,
    wordCount,
  };
}

export function findBestPerch(
  perches: PerchPoint[],
  occupiedIds: Set<string>,
  cx: number,
  cy: number
): PerchPoint | null {
  let best: PerchPoint | null = null;
  let bestDist = Infinity;
  for (const p of perches) {
    if (occupiedIds.has(p.id)) continue;
    const d = Math.hypot(p.x - cx, p.y - cy);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

// Continuous watering parameters (unlimited growth while pouring, bounded only by gentle memory-safety pacing)
export const MAX_ROOT_STEMS_PER_LETTER = Number.POSITIVE_INFINITY;
export const MAX_WATERED_STEMS_PER_LETTER = Number.POSITIVE_INFINITY;
export const MAX_BRANCH_DEPTH = Number.POSITIVE_INFINITY;
export const WATER_ELONGATION_MAX = 0.56;
export const WATER_SPROUT_COOLDOWN_MS = 420;
export const WATER_BRANCH_COOLDOWN_MS = 460;
export const WATER_SIDE_FLOWER_COOLDOWN_MS = 2400;
export const WATER_BLOOM_COOLDOWN_MS = 1900;
export const WATER_GRAVITY = 680;
export const WATER_JET_SPEED = 186;
export const ROSE_HOLE_OFFSETS = [-5.0, -2.5, 0, 2.5, 5.0] as const;

export interface RoseHole {
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  slot: number;
}

/** Smooth continuous elongation multiplier that keeps growing organically as waterLevel climbs without snapping */
export function computeWaterVineStretch(waterLevel: number): number {
  const w = Math.max(0, waterLevel);
  if (w <= 0) return 0;
  // Mirrors easeOutCubic near 0..1 (~0.56 at w=1) and continues growing smoothly logarithmically for w > 1
  return w <= 1
    ? easeOutCubic(w) * WATER_ELONGATION_MAX
    : WATER_ELONGATION_MAX + Math.log1p((w - 1) * 0.92) * 0.42;
}

/**
 * Compute world-space cubic Bezier control points for any stem, including deeply chained
 * continuation branches attached to a parent stem along its live elongated curve.
 */
export function getStemWorldCurvePoints(
  letter: GardenLetter,
  stem: StemNode,
  fontSize: number,
  vinesEnabled: boolean,
  depth = 0
): { p0: Vec2; p1: Vec2; p2: Vec2; p3: Vec2 } {
  const baseLetterX = letter.x + letter.recoilX;
  const baseLetterY = letter.y + letter.recoilY;
  const lw = Math.max(fontSize * 0.34, letter.width || fontSize * 0.55);
  const waterStretch = computeWaterVineStretch(stem.waterLevel ?? 0);
  const vineScale = (vinesEnabled ? 1.0 : 0.84) * (1 + waterStretch);

  let p0: Vec2;
  if (stem.parentStemId != null && depth < 16) {
    const parent = letter.stems.find((s) => s.id === stem.parentStemId);
    if (parent) {
      const parentPts = getStemWorldCurvePoints(letter, parent, fontSize, vinesEnabled, depth + 1);
      const attachT = clamp(stem.parentAttachT ?? 0.82, 0.25, 0.98);
      p0 = evalCubicBezier(parentPts.p0, parentPts.p1, parentPts.p2, parentPts.p3, attachT);
    } else {
      p0 = {
        x: baseLetterX + stem.anchor.u * lw,
        y: baseLetterY + stem.anchor.v * fontSize,
      };
    }
  } else {
    p0 = {
      x: baseLetterX + stem.anchor.u * lw,
      y: baseLetterY + stem.anchor.v * fontSize,
    };
  }

  return {
    p0,
    p1: { x: p0.x + stem.ctrl1X * fontSize * vineScale, y: p0.y + stem.ctrl1Y * fontSize * vineScale },
    p2: { x: p0.x + stem.ctrl2X * fontSize * vineScale, y: p0.y + stem.ctrl2Y * fontSize * vineScale },
    p3: { x: p0.x + stem.reachX * fontSize * vineScale, y: p0.y + stem.reachY * fontSize * vineScale },
  };
}

/**
 * Single source of truth for the watering can's live pose (hover bob + inertia lean),
 * shared identically by Canvas2D rendering and world-space water stream physics.
 */
export function getWateringCanPose(
  tool: WateringToolState,
  now: number
): { x: number; y: number; tilt: number; scale: number; pourBlend: number; idleBob: number } {
  const scale = tool.isTouch ? 1.22 : 1.18;
  const pourBlend = clamp(tool.pourBlend ?? (tool.pouring ? 1 : 0), 0, 1);
  const idleBob = (1 - pourBlend) * Math.sin(now * 0.0038) * 1.6;
  const inertiaTilt = clamp((tool.vx ?? 0) * 0.00042, -0.10, 0.10) * (1 - pourBlend * 0.55);
  return {
    x: tool.x,
    y: tool.y + idleBob,
    tilt: tool.tilt + inertiaTilt,
    scale,
    pourBlend,
    idleBob,
  };
}

/**
 * Compute exact world-space coordinates and outward spray vectors for all 5 perforated
 * brass sprinkler rose holes, matching drawWateringCan's exact transform matrix:
 * translate(toolX, toolY) -> scale(s) -> rotate(tiltRad) -> translate(-34.8, -9.8) -> rotate(-0.62).
 */
export function getWateringCanRoseHoles(
  toolX: number,
  toolY: number,
  tiltRad: number,
  scale = 1,
  out?: RoseHole[]
): RoseHole[] {
  const roseTx = -34.8;
  const roseTy = -9.8;
  const roseRot = -0.62;
  const cosC = Math.cos(tiltRad);
  const sinC = Math.sin(tiltRad);
  const cosR = Math.cos(roseRot);
  const sinR = Math.sin(roseRot);
  const totalRot = tiltRad + roseRot;

  const holes: RoseHole[] = out ?? [];
  const count = ROSE_HOLE_OFFSETS.length;
  for (let i = 0; i < count; i++) {
    const hy = ROSE_HOLE_OFFSETS[i];
    const hx = -5.2;
    // Transform from rose local space -> can local space
    const canX = roseTx + hx * cosR - hy * sinR;
    const canY = roseTy + hx * sinR + hy * cosR;
    // Transform from can local space -> world space
    const wx = toolX + (canX * cosC - canY * sinC) * scale;
    const wy = toolY + (canX * sinC + canY * cosC) * scale;

    // Rose face normal in rose local space is (-1, 0), i.e. angle PI; add gentle natural fan per perforation
    const slot = (i - 2) / 2; // -1 .. +1
    const jetAngle = totalRot + Math.PI + slot * 0.13;
    const dirX = Math.cos(jetAngle);
    const dirY = Math.sin(jetAngle);
    if (holes[i]) {
      const h = holes[i];
      h.x = wx;
      h.y = wy;
      h.dirX = dirX;
      h.dirY = dirY;
      h.slot = slot;
    } else {
      holes[i] = { x: wx, y: wy, dirX, dirY, slot };
    }
  }
  holes.length = count;
  return holes;
}

/**
 * Compute world-space center position and pour vector of the watering can's perforated rose head
 * (aligned identically with the center perforation of getWateringCanRoseHoles).
 */
export function getWateringCanNozzle(
  toolX: number,
  toolY: number,
  tiltRad: number,
  scale = 1
): { x: number; y: number; dirX: number; dirY: number } {
  const center = getWateringCanRoseHoles(toolX, toolY, tiltRad, scale)[2];
  return { x: center.x, y: center.y, dirX: center.dirX, dirY: center.dirY };
}

/**
 * Emit sparkling parabolic water droplets directly from the 5 exact brass sprinkler rose holes,
 * matching the coherent world-space liquid stream arcs with zero stream mismatch.
 */
export function emitWaterStreamFromHoles(
  holes: RoseHole[],
  count: number,
  seed: number,
  target?: WaterDrop[]
): WaterDrop[] {
  const rng = createRng(seed >>> 0);
  const drops: WaterDrop[] = target ?? [];
  if (holes.length === 0) return drops;

  for (let i = 0; i < count; i++) {
    const h = holes[(i + (seed % holes.length)) % holes.length];
    const perpX = -h.dirY;
    const perpY = h.dirX;
    const fanJitter = (rng() - 0.5) * 0.085;
    const speed = WATER_JET_SPEED * (0.86 + rng() * 0.28);
    const vx = (h.dirX + perpX * fanJitter) * speed;
    const vy = (h.dirY + perpY * fanJitter) * speed;
    // Start slightly along the coherent jet so droplets smoothly break off from the liquid stream
    const leadT = 0.045 + rng() * 0.055;
    drops.push({
      x: h.x + vx * leadT,
      y: h.y + vy * leadT + 0.5 * WATER_GRAVITY * leadT * leadT,
      vx,
      vy: vy + WATER_GRAVITY * leadT,
      radius: 1.55 + rng() * 1.45,
      life: 0,
      maxLife: 0.36 + rng() * 0.18,
      alpha: 0.80 + rng() * 0.18,
      stretch: 1.65 + rng() * 0.75,
    });
  }
  return drops;
}

/**
 * Emit a fan of sparkling parabolic water droplets from a nozzle position & direction.
 */
export function emitWaterStream(
  nozzleX: number,
  nozzleY: number,
  dirX: number,
  dirY: number,
  count: number,
  seed: number
): WaterDrop[] {
  const rng = createRng(seed >>> 0);
  const drops: WaterDrop[] = [];
  const perpX = -dirY;
  const perpY = dirX;

  for (let i = 0; i < count; i++) {
    const slot = count > 1 ? i / (count - 1) - 0.5 : 0;
    const holeOffset = slot * 10 + (rng() - 0.5) * 2.0;
    const fan = slot * 0.18 + (rng() - 0.5) * 0.09;
    const speed = WATER_JET_SPEED * (0.86 + rng() * 0.28);
    const vx = (dirX + perpX * fan) * speed;
    const vy = (dirY + perpY * fan) * speed;
    drops.push({
      x: nozzleX + perpX * holeOffset,
      y: nozzleY + perpY * holeOffset,
      vx,
      vy,
      radius: 1.55 + rng() * 1.45,
      life: 0,
      maxLife: 0.36 + rng() * 0.18,
      alpha: 0.80 + rng() * 0.18,
      stretch: 1.65 + rng() * 0.75,
    });
  }
  return drops;
}

/**
 * Advance parabolic water droplets and impact splashes in-place with zero per-frame allocations.
 */
export function stepWaterParticles(
  drops: WaterDrop[],
  splashes: WaterSplash[],
  dt: number,
  maxY: number
): void {
  const drag = Math.exp(-0.55 * dt);
  let dw = 0;
  for (let i = 0; i < drops.length; i++) {
    const d = drops[i];
    d.life += dt;
    d.vy += WATER_GRAVITY * dt;
    d.vx *= drag;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    if (d.life < d.maxLife && d.y < maxY) {
      drops[dw++] = d;
    }
  }
  drops.length = dw;

  let sw = 0;
  for (let i = 0; i < splashes.length; i++) {
    const s = splashes[i];
    s.life += dt;
    if (s.kind === 'droplet') {
      s.vy += 430 * dt;
      s.vx *= Math.exp(-1.2 * dt);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    } else {
      const p = clamp(s.life / s.maxLife, 0, 1);
      s.radius = 2.5 + (s.maxRadius - 2.5) * easeOutCubic(p);
    }
    if (s.life < s.maxLife) {
      splashes[sw++] = s;
    }
  }
  splashes.length = sw;
}

export interface WaterImpactResult {
  hydratedCount: number;
  bloomedCount: number;
  branchedCount: number;
  leavesAddedCount: number;
  sideFlowersAddedCount: number;
  sproutedCount: number;
  impactPoints: Vec2[];
}

/**
 * Try to sprout a fresh leaf (with smooth bornAt animation) in an open non-overlapping slot along a watered stem.
 */
function tryAddDynamicLeafToStem(stem: StemNode, now: number, seed: number): boolean {
  if (stem.leaves.length >= 6) return false;
  if (now - (stem.lastLeafSproutAt ?? 0) < 320) return false;

  const rng = createRng(seed >>> 0);
  const maxT = stem.hasFlower ? 0.78 : 0.86;
  const candidateTs = [0.22, 0.34, 0.46, 0.58, 0.70, 0.80, 0.28, 0.40, 0.52, 0.64, 0.75];
  let bestT = -1;
  let bestGap = 0;

  for (let i = 0; i < candidateTs.length; i++) {
    const t = candidateTs[i];
    if (t > maxT) continue;
    let minGap = 1;
    for (let k = 0; k < stem.leaves.length; k++) {
      const gap = Math.abs(t - stem.leaves[k].t);
      if (gap < minGap) minGap = gap;
    }
    if (minGap >= 0.12 && minGap > bestGap) {
      bestGap = minGap;
      bestT = t;
    }
  }
  if (bestT < 0) return false;

  // Pick opposite side from the nearest neighbor leaf for natural alternating botanical foliage
  let nearestSide: -1 | 1 = 1;
  let nearestDist = Infinity;
  for (let k = 0; k < stem.leaves.length; k++) {
    const d = Math.abs(bestT - stem.leaves[k].t);
    if (d < nearestDist) {
      nearestDist = d;
      nearestSide = stem.leaves[k].side;
    }
  }
  const side: -1 | 1 = stem.leaves.length === 0 ? (rng() < 0.5 ? -1 : 1) : nearestSide === 1 ? -1 : 1;

  stem.leaves.push({
    t: bestT,
    side,
    size: 0.098 + rng() * 0.044,
    angle: (0.48 + rng() * 0.24) * side,
    curve: (0.26 + rng() * 0.20) * side,
    hasDewdrop: true,
    bornAt: now,
  });
  stem.leaves.sort((a, b) => a.t - b.t);
  stem.lastLeafSproutAt = now;
  return true;
}

interface LetterInkBox {
  letterId: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  coreLeft: number;
  coreRight: number;
  coreTop: number;
  coreBottom: number;
  cx: number;
  cy: number;
}

function buildActiveLetterBoxes(letters: GardenLetter[], fontSize: number): {
  boxes: LetterInkBox[];
  wordMinY: number;
  wordMaxY: number;
  wordCx: number;
  wordCy: number;
} {
  const boxes: LetterInkBox[] = [];
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (l.status !== 'active' || l.char === ' ') continue;
    const bx = l.x + l.recoilX;
    const by = l.y + l.recoilY;
    const lw = Math.max(fontSize * 0.30, l.width || fontSize * 0.52);
    const left = bx;
    const right = bx + lw;
    const top = by - fontSize * 0.76;
    const bottom = by + fontSize * 0.08;
    // Slightly inset inner core (~12%) so watered vines may very slightly kiss outer edges
    // while strictly steering away from growing over readable letter interiors!
    const insetX = lw * 0.12;
    const insetY = fontSize * 0.08;
    boxes.push({
      letterId: l.id,
      left,
      right,
      top,
      bottom,
      coreLeft: left + insetX,
      coreRight: right - insetX,
      coreTop: top + insetY,
      coreBottom: bottom - insetY * 0.5,
      cx: (left + right) * 0.5,
      cy: (top + bottom) * 0.5,
    });
    if (left < minX) minX = left;
    if (right > maxX) maxX = right;
    if (top < minY) minY = top;
    if (bottom > maxY) maxY = bottom;
  }

  return {
    boxes,
    wordMinY: Number.isFinite(minY) ? minY : 0,
    wordMaxY: Number.isFinite(maxY) ? maxY : 0,
    wordCx: Number.isFinite(minX) ? (minX + maxX) * 0.5 : 0,
    wordCy: Number.isFinite(minY) ? (minY + maxY) * 0.5 : 0,
  };
}

/**
 * Measure how strongly a world-space point overlaps readable letter ink.
 * Returns 0 in open air, a tiny gentle score (0.12) on the outer 12% edge graze,
 * and a heavy penalty (1.2..2.2) inside any active letter's readable interior.
 */
function evaluatePointTextPenalty(x: number, y: number, boxes: LetterInkBox[]): number {
  let maxPen = 0;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (x < b.left || x > b.right || y < b.top || y > b.bottom) continue;
    if (x >= b.coreLeft && x <= b.coreRight && y >= b.coreTop && y <= b.coreBottom) {
      const halfW = Math.max(1, (b.coreRight - b.coreLeft) * 0.5);
      const halfH = Math.max(1, (b.coreBottom - b.coreTop) * 0.5);
      const nx = Math.abs(x - b.cx) / halfW;
      const ny = Math.abs(y - b.cy) / halfH;
      const depth = 1 - Math.min(1, Math.hypot(nx, ny) * 0.65);
      const pen = 1.35 + depth * 0.9;
      if (pen > maxPen) maxPen = pen;
    } else if (0.12 > maxPen) {
      maxPen = 0.12;
    }
  }
  return maxPen;
}

/**
 * Sprout a delicate blossom directly along a watered stem or nestled at one of its leaf axils,
 * biased outward away from readable letter bodies.
 */
function tryAddSideFlowerToStem(
  stem: StemNode,
  now: number,
  seed: number,
  settings: GardenSettings,
  preferredSide?: -1 | 1
): boolean {
  const existing = stem.sideFlowers ?? [];
  if (existing.length >= 1) return false;
  if (now - (stem.lastSideFlowerAt ?? 0) < WATER_SIDE_FLOWER_COOLDOWN_MS) return false;

  const rng = createRng(seed >>> 0);
  // Prefer anchoring right next to an existing leaf node so flowers bloom organically from leaf axils & stem nodes
  const candidateSlots: Array<{ t: number; side: -1 | 1 }> = [];
  for (let k = 0; k < stem.leaves.length; k++) {
    const lf = stem.leaves[k];
    if (lf.t >= 0.24 && lf.t <= 0.84) {
      candidateSlots.push({ t: lf.t, side: lf.side });
      candidateSlots.push({ t: clamp(lf.t + 0.04, 0.24, 0.84), side: (lf.side === 1 ? -1 : 1) as -1 | 1 });
    }
  }
  // Fallback stem nodes if stem has few leaves
  candidateSlots.push(
    { t: 0.42, side: preferredSide ?? 1 },
    { t: 0.60, side: preferredSide ?? -1 },
    { t: 0.74, side: preferredSide ?? 1 }
  );

  let chosen: { t: number; side: -1 | 1 } | null = null;
  let bestScore = -Infinity;
  for (let i = 0; i < candidateSlots.length; i++) {
    const slot = candidateSlots[i];
    let minGap = 1;
    for (let j = 0; j < existing.length; j++) {
      const gap = Math.abs(slot.t - existing[j].t);
      if (gap < minGap) minGap = gap;
    }
    if (minGap < 0.16) continue;
    const outwardBonus = preferredSide && slot.side === preferredSide ? 0.28 : 0;
    const tipwardBonus = slot.t * 0.22; // Prefer blooming further out along the stem away from text
    const score = minGap + outwardBonus + tipwardBonus + (i < stem.leaves.length * 2 ? 0.14 : 0) + (rng() - 0.5) * 0.10;
    if (score > bestScore) {
      bestScore = score;
      chosen = slot;
    }
  }
  if (!chosen) return false;

  if (!stem.sideFlowers) {
    stem.sideFlowers = [];
  }
  stem.sideFlowers.push({
    t: chosen.t,
    side: chosen.side,
    size: 0.072 + rng() * 0.042,
    angle: chosen.side * (0.58 + rng() * 0.36),
    rotation: rng() * Math.PI * 2,
    variant:
      settings.flowerStyle === 'wildflower'
        ? pickFlowerVariant(settings.flowerStyle, rng)
        : stem.flowerVariant,
    petalSeed: Math.floor(rng() * 100000),
    bornAt: now,
    stalkLen: 0.052 + rng() * 0.044,
  });
  stem.lastSideFlowerAt = now;
  return true;
}

/**
 * Create a graceful botanical continuation / offshoot stem sprouting directly from a watered parent stem.
 * Actively steers outward into open air away from letter bodies (allowing at most a slight edge graze)
 * so letters stay crisp and legible even under heavy watering.
 */
function createContinuationBranchStem(
  letter: GardenLetter,
  parent: StemNode,
  parentPts: { p0: Vec2; p1: Vec2; p2: Vec2; p3: Vec2 },
  fontSize: number,
  now: number,
  settings: GardenSettings,
  newStemId: number,
  existingWorldTips: Vec2[],
  letterBoxes: LetterInkBox[],
  wordCy: number
): StemNode {
  const seed = hashString(`branch:${letter.id}:${parent.id}:${newStemId}:${Math.round(now / 120)}`);
  const rng = createRng(seed);
  const parentDepth = parent.branchDepth ?? 0;
  const prevBranches = parent.branchCount ?? 0;

  // Prefer attaching further out along the parent stem so continuation shoots grow into open air
  const baseAttach = parent.hasFlower
    ? clamp(0.54 + (prevBranches % 3) * 0.14 + rng() * 0.07, 0.42, 0.84)
    : clamp(0.68 + (prevBranches % 3) * 0.12 + rng() * 0.06, 0.50, 0.94);
  const attachPt = evalCubicBezier(parentPts.p0, parentPts.p1, parentPts.p2, parentPts.p3, baseAttach);
  const tan = evalCubicBezierTangent(parentPts.p0, parentPts.p1, parentPts.p2, parentPts.p3, baseAttach);
  const baseAngle = Math.atan2(tan.y, tan.x);

  const letterCenterX = letter.x + (letter.width || fontSize * 0.55) * 0.5;
  const letterCenterY = letter.y - fontSize * 0.36;
  const outwardAngle = Math.atan2(attachPt.y - letterCenterY, attachPt.x - letterCenterX);
  const verticalOutAngle = attachPt.y <= wordCy ? -Math.PI * 0.5 : Math.PI * 0.5;
  const depthScale = Math.max(0.64, Math.pow(0.92, parentDepth));
  const len = (0.34 + rng() * 0.18) * depthScale;

  let bestAngle = outwardAngle;
  let bestScore = -Infinity;
  let bestTextPenalty = 0;

  const candidateAngles = [
    baseAngle + 0.34,
    baseAngle - 0.34,
    baseAngle + 0.62,
    baseAngle - 0.62,
    baseAngle + 0.14,
    baseAngle - 0.14,
    baseAngle + 0.94,
    baseAngle - 0.94,
    outwardAngle,
    outwardAngle + 0.35,
    outwardAngle - 0.35,
    verticalOutAngle + 0.28,
    verticalOutAngle - 0.28,
    verticalOutAngle,
  ];

  for (let ci = 0; ci < candidateAngles.length; ci++) {
    const cand = candidateAngles[ci];
    const cosC = Math.cos(cand);
    const sinC = Math.sin(cand);
    const midX = attachPt.x + cosC * len * fontSize * 0.48;
    const midY = attachPt.y + sinC * len * fontSize * 0.48;
    const upperX = attachPt.x + cosC * len * fontSize * 0.78;
    const upperY = attachPt.y + sinC * len * fontSize * 0.78;
    const tipX = attachPt.x + cosC * len * fontSize;
    const tipY = attachPt.y + sinC * len * fontSize;

    const textPen =
      evaluatePointTextPenalty(midX, midY, letterBoxes) * 0.85 +
      evaluatePointTextPenalty(upperX, upperY, letterBoxes) * 1.15 +
      evaluatePointTextPenalty(tipX, tipY, letterBoxes) * 1.55;

    let minTipDist = fontSize * 1.4;
    for (let k = 0; k < existingWorldTips.length; k++) {
      const d = Math.hypot(tipX - existingWorldTips[k].x, tipY - existingWorldTips[k].y);
      if (d < minTipDist) minTipDist = d;
    }
    const outwardAlign = Math.cos(cand - outwardAngle);
    const verticalOutAlign = Math.cos(cand - verticalOutAngle);
    const flowAlign = Math.cos(cand - baseAngle);
    const score =
      minTipDist / fontSize +
      outwardAlign * 0.56 +
      verticalOutAlign * 0.30 +
      flowAlign * 0.16 -
      textPen * 2.25;

    if (score > bestScore) {
      bestScore = score;
      bestAngle = cand;
      bestTextPenalty = textPen;
    }
  }

  const reachX = Math.cos(bestAngle) * len;
  const reachY = Math.sin(bestAngle) * len;
  const perpX = -Math.sin(bestAngle);
  const perpY = Math.cos(bestAngle);

  // Choose curl side whose Bezier belly bows AWAY from letter ink!
  const testBow = (s: -1 | 1) => {
    const bx = attachPt.x + (reachX * 0.45 + perpX * len * 0.34 * s) * fontSize;
    const by = attachPt.y + (reachY * 0.45 + perpY * len * 0.34 * s) * fontSize;
    return evaluatePointTextPenalty(bx, by, letterBoxes);
  };
  const penPos = testBow(1);
  const penNeg = testBow(-1);
  const curlSide: -1 | 1 =
    Math.abs(penPos - penNeg) > 0.15
      ? penPos < penNeg
        ? 1
        : -1
      : rng() < 0.5
        ? 1
        : -1;
  const swing = len * (0.36 + rng() * 0.22) * curlSide;

  let ctrl1X = reachX * 0.30 + perpX * swing * 0.85;
  let ctrl1Y = reachY * 0.30 + perpY * swing * 0.85;
  let ctrl2X = reachX * 0.72 - perpX * swing * 0.45;
  let ctrl2Y = reachY * 0.72 - perpY * swing * 0.45;

  // Verify the curved cubic Bezier belly also skirts clear of readable letter cores
  const cMid = evalCubicBezier(
    attachPt,
    { x: attachPt.x + ctrl1X * fontSize, y: attachPt.y + ctrl1Y * fontSize },
    { x: attachPt.x + ctrl2X * fontSize, y: attachPt.y + ctrl2Y * fontSize },
    { x: attachPt.x + reachX * fontSize, y: attachPt.y + reachY * fontSize },
    0.42
  );
  if (evaluatePointTextPenalty(cMid.x, cMid.y, letterBoxes) > 0.75) {
    ctrl1X = reachX * 0.32 + perpX * swing * 0.38;
    ctrl1Y = reachY * 0.32 + perpY * swing * 0.38;
    ctrl2X = reachX * 0.72 - perpX * swing * 0.22;
    ctrl2Y = reachY * 0.72 - perpY * swing * 0.22;
  }

  // Watering branches grow lush leafy vine shoots (~90%) with very few initial flowers (~10%)
  const hasFlower = rng() < 0.10;
  const leafCount = hasFlower ? (len > 0.32 ? 2 : 1) : len > 0.32 ? 3 : 2;
  const leaves: LeafNode[] = [];
  let leafSide: -1 | 1 = curlSide;
  const leafStart = 0.24;
  const leafEnd = hasFlower ? 0.68 : 0.78;
  for (let l = 0; l < leafCount; l++) {
    const t = leafCount === 1 ? 0.46 : leafStart + (l / (leafCount - 1)) * (leafEnd - leafStart);
    leaves.push({
      t,
      side: leafSide,
      size: (0.10 + rng() * 0.04) * (1 - l * 0.08) * depthScale,
      angle: (0.48 + rng() * 0.24) * leafSide,
      curve: (0.26 + rng() * 0.20) * leafSide,
      hasDewdrop: l === 0,
    });
    leafSide = leafSide === 1 ? -1 : 1;
  }

  const tendrils: TendrilNode[] =
    rng() < 0.84
      ? [
          {
            t: 0.48 + rng() * 0.28,
            side: (curlSide === 1 ? -1 : 1) as -1 | 1,
            size: (0.11 + rng() * 0.055) * depthScale,
            turns: 1.9 + rng() * 0.8,
            angle: -curlSide * (0.52 + rng() * 0.38),
          },
        ]
      : [];

  return {
    id: newStemId,
    anchor: parent.anchor,
    reachX,
    reachY,
    ctrl1X,
    ctrl1Y,
    ctrl2X,
    ctrl2Y,
    thickness: Math.max(0.0075, parent.thickness * 0.88),
    growDelay: Math.max(0, now - letter.createdAt),
    growDuration: 820 + Math.floor(rng() * 150),
    leaves,
    tendrils,
    buds: [],
    sideFlowers: [],
    hasFlower,
    flowerSize: Math.max(0.092, parent.flowerSize * (0.86 + rng() * 0.12)),
    flowerRotation: rng() * Math.PI * 2,
    flowerVariant:
      settings.flowerStyle === 'wildflower'
        ? pickFlowerVariant(settings.flowerStyle, rng)
        : parent.flowerVariant,
    petalSeed: Math.floor(rng() * 100000),
    boilSeed: Math.floor(rng() * 10000),
    swayPhase: rng() * Math.PI * 2,
    swayOffset: 0,
    swayVel: curlSide * 0.08,
    cut: false,
    cutAt: 0,
    scatterPhase: rng(),
    layer: bestTextPenalty > 0.1 ? 'back' : parent.layer,
    crossesGlyph: false,
    curveStyle: 'sweeping-arch',
    hasArtBreak: false,
    waterLevel: 0.08,
    targetWaterLevel: 0.30,
    lastWateredAt: now,
    parentStemId: parent.id,
    parentAttachT: baseAttach,
    branchDepth: parentDepth + 1,
    branchCount: 0,
    lastBranchedAt: now,
    growthPulseAt: now,
  };
}

/**
 * Create a graceful cascading / hanging vine stem sprouting directly from the underside of a letter
 * when water is poured below the baseline — actively steering clear of any lower lines of text.
 */
function createBelowLetterSproutStem(
  letter: GardenLetter,
  anchor: AnchorPoint,
  fontSize: number,
  now: number,
  settings: GardenSettings,
  newStemId: number,
  letterBoxes: LetterInkBox[]
): StemNode {
  const seed = hashString(`below:${letter.id}:${letter.char}:${newStemId}:${Math.round(now / 120)}`);
  const rng = createRng(seed);

  const baseX = letter.x + letter.recoilX + anchor.u * Math.max(fontSize * 0.32, letter.width || fontSize * 0.55);
  const baseY = letter.y + letter.recoilY + anchor.v * fontSize;
  const horizBias = (anchor.u - 0.5) * 0.78 + (rng() - 0.5) * 0.52;
  const len = 0.38 + rng() * 0.22;

  // Test downward candidate angles so hanging shoots sweep cleanly below the baseline & avoid lower-row text
  const baseDown = Math.PI * 0.5 + clamp(horizBias, -0.58, 0.58);
  const downCands = [baseDown, baseDown + 0.32, baseDown - 0.32, Math.PI * 0.5 + 0.68, Math.PI * 0.5 - 0.68];
  let angle = baseDown;
  let bestScore = -Infinity;
  for (let i = 0; i < downCands.length; i++) {
    const cand = downCands[i];
    const tx = baseX + Math.cos(cand) * len * fontSize;
    const ty = baseY + Math.sin(cand) * len * fontSize;
    const mx = baseX + Math.cos(cand) * len * fontSize * 0.55;
    const my = baseY + Math.sin(cand) * len * fontSize * 0.55;
    const pen =
      evaluatePointTextPenalty(mx, my, letterBoxes) +
      evaluatePointTextPenalty(tx, ty, letterBoxes) * 1.4;
    const score = Math.sin(cand) * 0.5 - pen * 2.2 - i * 0.04;
    if (score > bestScore) {
      bestScore = score;
      angle = cand;
    }
  }

  const reachX = Math.cos(angle) * len;
  const reachY = Math.max(0.18, Math.sin(angle) * len); // Always downward below the letter!
  const perpX = -Math.sin(angle);
  const perpY = Math.cos(angle);
  const curlSide: -1 | 1 = rng() < 0.5 ? 1 : -1;
  const swing = len * (0.34 + rng() * 0.22) * curlSide;

  const ctrl1X = reachX * 0.28 + perpX * swing * 0.88;
  const ctrl1Y = reachY * 0.28 + perpY * swing * 0.88;
  const ctrl2X = reachX * 0.72 - perpX * swing * 0.52;
  const ctrl2Y = reachY * 0.72 - perpY * swing * 0.52;

  // Lush hanging leafy vines first (~90% leafy shoots, ~10% initial blooming pendants)
  const hasFlower = rng() < 0.10;
  const leafCount = hasFlower ? 2 : 3;
  const leaves: LeafNode[] = [];
  let side: -1 | 1 = curlSide;
  const leafStart = 0.24;
  const leafEnd = hasFlower ? 0.68 : 0.78;
  for (let l = 0; l < leafCount; l++) {
    const t = leafStart + (l / Math.max(1, leafCount - 1)) * (leafEnd - leafStart);
    leaves.push({
      t,
      side,
      size: (0.105 + rng() * 0.044) * (1 - l * 0.08),
      angle: (0.48 + rng() * 0.24) * side,
      curve: (0.28 + rng() * 0.20) * side,
      hasDewdrop: l === 0,
    });
    side = side === 1 ? -1 : 1;
  }

  const tendrils: TendrilNode[] = [
    {
      t: 0.44 + rng() * 0.30,
      side: (curlSide === 1 ? -1 : 1) as -1 | 1,
      size: 0.115 + rng() * 0.055,
      turns: 2.0 + rng() * 0.75,
      angle: -curlSide * (0.55 + rng() * 0.35),
    },
  ];

  const baseVariant = letter.stems[0]?.flowerVariant ?? pickFlowerVariant(settings.flowerStyle, rng);
  return {
    id: newStemId,
    anchor,
    reachX,
    reachY,
    ctrl1X,
    ctrl1Y,
    ctrl2X,
    ctrl2Y,
    thickness: 0.012 + rng() * 0.004,
    growDelay: Math.max(0, now - letter.createdAt),
    growDuration: 840 + Math.floor(rng() * 140),
    leaves,
    tendrils,
    buds: [],
    sideFlowers: [],
    hasFlower,
    flowerSize: 0.12 + rng() * 0.04,
    flowerRotation: rng() * Math.PI * 2,
    flowerVariant:
      settings.flowerStyle === 'wildflower'
        ? pickFlowerVariant(settings.flowerStyle, rng)
        : baseVariant,
    petalSeed: Math.floor(rng() * 100000),
    boilSeed: Math.floor(rng() * 10000),
    swayPhase: rng() * Math.PI * 2,
    swayOffset: 0,
    swayVel: curlSide * 0.07,
    cut: false,
    cutAt: 0,
    scatterPhase: rng(),
    layer: 'back',
    crossesGlyph: false,
    curveStyle: 'under-swag',
    hasArtBreak: false,
    waterLevel: 0.06,
    targetWaterLevel: 0.30,
    lastWateredAt: now,
    branchDepth: 0,
    branchCount: 0,
    growthPulseAt: now,
  };
}

/**
 * Apply pouring water at world point (wx, wy) with continuous unlimited growth:
 * 1. Keeps lengthening hydrated stems organically, dynamically sprouts fresh leaves & tendrils,
 *    blooms blossoms directly along stems and leaf axils, and keeps branching continuation shoots
 *    for as long as the user pours water.
 * 2. Watering over open bare letter space OR directly below a letter's baseline continuously
 *    sprouts new vines from that region.
 */
export function applyWaterAtPoint(
  state: GardenState,
  fontSize: number,
  wx: number,
  wy: number,
  now: number,
  settings: GardenSettings,
  getAnchors: (char: string) => AnchorPoint[]
): WaterImpactResult {
  let hydratedCount = 0;
  let bloomedCount = 0;
  let branchedCount = 0;
  let leavesAddedCount = 0;
  let sideFlowersAddedCount = 0;
  let sproutedCount = 0;
  const impactPoints: Vec2[] = [];

  const stemRadius = Math.max(64, fontSize * 0.68);
  const activeCount = state.letters.reduce(
    (acc, l) => acc + (l.status === 'active' && l.char !== ' ' ? 1 : 0),
    0
  );

  // Collect world-space flower tips AND active letter ink boxes so watered growth
  // radiates gracefully into open space instead of growing over readable text
  const { boxes: letterBoxes, wordCy } = buildActiveLetterBoxes(state.letters, fontSize);
  const allWorldTips: Vec2[] = [];
  for (let li = 0; li < state.letters.length; li++) {
    const l = state.letters[li];
    if (l.status !== 'active' || l.char === ' ') continue;
    for (let si = 0; si < l.stems.length; si++) {
      const st = l.stems[si];
      if (!st.hasFlower) continue;
      const pts = getStemWorldCurvePoints(l, st, fontSize, settings.vinesEnabled);
      allWorldTips.push(pts.p3);
    }
  }

  const _midPt: Vec2 = { x: 0, y: 0 };
  const _upperPt: Vec2 = { x: 0, y: 0 };
  const _tanMid: Vec2 = { x: 0, y: 0 };
  const _attachPt: Vec2 = { x: 0, y: 0 };

  for (let li = 0; li < state.letters.length; li++) {
    const letter = state.letters[li];
    if (letter.status !== 'active' || letter.char === ' ') continue;

    const baseLetterX = letter.x + letter.recoilX;
    const baseLetterY = letter.y + letter.recoilY;
    const lw = Math.max(fontSize * 0.34, letter.width || fontSize * 0.55);

    // 1. Two-stage organic watering rhythm:
    //    Stage 1 (initial pour): grows & lengthens leafy stems, leaves, tendrils, and branches with only a few flowers.
    //    Stage 2 (pouring again / higher hydration): coaxes a few tasteful flowers to bloom gradually without flooding!
    const existingCount = letter.stems.length;
    let branchedThisPass = 0;
    let flowersGrownThisPass = 0;
    let letterBloomTotal = 0;
    for (let bi = 0; bi < existingCount; bi++) {
      const bst = letter.stems[bi];
      if (bst.hasFlower) letterBloomTotal++;
      if (bst.sideFlowers) letterBloomTotal += bst.sideFlowers.length;
    }
    const maxTastefulBlooms = Math.max(1, Math.floor(existingCount * 0.30) + 1);
    const bloomCooldownReady = now - (letter.lastBloomAt ?? 0) >= WATER_BLOOM_COOLDOWN_MS;

    for (let si = 0; si < existingCount; si++) {
      const stem = letter.stems[si];
      const pts = getStemWorldCurvePoints(letter, stem, fontSize, settings.vinesEnabled);
      evalCubicBezierTo(pts.p0, pts.p1, pts.p2, pts.p3, 0.54, _midPt);
      evalCubicBezierTo(pts.p0, pts.p1, pts.p2, pts.p3, 0.78, _upperPt);

      const dTip = Math.hypot(wx - pts.p3.x, wy - pts.p3.y);
      const dUpper = Math.hypot(wx - _upperPt.x, wy - _upperPt.y);
      const dMid = Math.hypot(wx - _midPt.x, wy - _midPt.y);
      const dist = Math.min(dTip, dUpper, dMid);

      if (dist <= stemRadius) {
        const proximity = 1 - dist / stemRadius;
        const prevTarget = stem.targetWaterLevel ?? 0;
        // Unbounded continuous growth while watering (smooth logarithmic stretch keeps it organic)
        const nextTarget = prevTarget + (0.11 + proximity * 0.13);
        stem.targetWaterLevel = nextTarget;
        const wasQuiet = now - (stem.lastWateredAt ?? 0) > 360;
        stem.lastWateredAt = now;
        if (wasQuiet || nextTarget - prevTarget >= 0.14) {
          stem.growthPulseAt = now;
        }
        const bobDir = stem.reachX >= 0 ? 1 : -1;
        stem.swayVel = clamp(stem.swayVel + bobDir * (0.024 + proximity * 0.042), -0.46, 0.46);
        hydratedCount++;

        // Unlock fresh dewdrops on hydrated leaves
        if (nextTarget >= 0.22) {
          for (let k = 0; k < stem.leaves.length; k++) {
            if (!stem.leaves[k].hasDewdrop && (k === 0 || nextTarget >= 0.52)) {
              stem.leaves[k].hasDewdrop = true;
            }
          }
        }

        // Stage 1: Dynamically sprout fresh animated leaves & tendrils along the lengthening stem
        const leafHydrationThresh = stem.hasFlower ? 0.24 : 0.16;
        if (nextTarget >= leafHydrationThresh && stem.leaves.length < 6) {
          const leafSeed = hashString(`dleaf:${letter.id}:${stem.id}:${stem.leaves.length}:${Math.round(now / 150)}`);
          if (tryAddDynamicLeafToStem(stem, now, leafSeed)) {
            leavesAddedCount++;
            stem.growthPulseAt = now;
          }
        }
        if (nextTarget >= 0.44 && stem.tendrils.length < 3) {
          const tSide: -1 | 1 = stem.tendrils.length % 2 === 0 ? 1 : -1;
          stem.tendrils.push({
            t: clamp(0.42 + stem.tendrils.length * 0.18, 0.35, 0.84),
            side: tSide,
            size: 0.115,
            turns: 2.1,
            angle: tSide * 0.62,
            bornAt: now,
          });
        }

        // Stage 2 (watering again): Gradually coax a few blooms — never flooding the letter!
        const canBloomMore =
          flowersGrownThisPass === 0 &&
          bloomCooldownReady &&
          letterBloomTotal < maxTastefulBlooms;

        if (canBloomMore && !stem.hasFlower && nextTarget >= 1.12) {
          // Only unlock terminal bloom if tip sits cleanly outside inner letter core
          const tipPen = evaluatePointTextPenalty(pts.p3.x, pts.p3.y, letterBoxes);
          if (tipPen <= 0.2) {
            stem.hasFlower = true;
            stem.bloomUnlockedAt = now;
            stem.growthPulseAt = now;
            letter.lastBloomAt = now;
            letterBloomTotal++;
            flowersGrownThisPass++;
            bloomedCount++;
          }
        } else if (
          canBloomMore &&
          nextTarget >= 1.50 &&
          (stem.sideFlowers?.length ?? 0) < 1
        ) {
          const sfSeed = hashString(
            `sflower:${letter.id}:${stem.id}:${stem.sideFlowers?.length ?? 0}:${Math.round(now / 140)}`
          );
          evalCubicBezierTangentTo(pts.p0, pts.p1, pts.p2, pts.p3, 0.62, _tanMid);
          const normLeftX = -_tanMid.y;
          const normLeftY = _tanMid.x;
          const outVecX = _midPt.x - (baseLetterX + lw * 0.5);
          const outVecY = _midPt.y - (baseLetterY - fontSize * 0.36);
          const outwardSide: -1 | 1 = normLeftX * outVecX + normLeftY * outVecY >= 0 ? 1 : -1;

          if (tryAddSideFlowerToStem(stem, now, sfSeed, settings, outwardSide)) {
            letter.lastBloomAt = now;
            letterBloomTotal++;
            flowersGrownThisPass++;
            sideFlowersAddedCount++;
            bloomedCount++;
            stem.growthPulseAt = now;
          }
        }

        // Continuously branch continuation offshoots as long as the user keeps watering!
        // Pace per-pass branching (max 1 new branch per letter per water tick) for fluid organic growth
        if (
          branchedThisPass === 0 &&
          nextTarget >= 0.42 &&
          now - (stem.lastBranchedAt ?? 0) >= WATER_BRANCH_COOLDOWN_MS &&
          now - (letter.lastSproutAt ?? 0) >= WATER_SPROUT_COOLDOWN_MS * 0.8
        ) {
          const newStemId = letter.id * 1000 + 60 + letter.stems.length;
          const branch = createContinuationBranchStem(
            letter,
            stem,
            pts,
            fontSize,
            now,
            settings,
            newStemId,
            allWorldTips,
            letterBoxes,
            wordCy
          );
          stem.branchCount = (stem.branchCount ?? 0) + 1;
          stem.lastBranchedAt = now;
          stem.growthPulseAt = now;
          letter.stems.push(branch);
          letter.lastSproutAt = now;
          branchedThisPass++;
          branchedCount++;
          sproutedCount++;
          evalCubicBezierTo(pts.p0, pts.p1, pts.p2, pts.p3, branch.parentAttachT ?? 0.8, _attachPt);
          if (branch.hasFlower) {
            allWorldTips.push({
              x: _attachPt.x + branch.reachX * fontSize,
              y: _attachPt.y + branch.reachY * fontSize,
            });
          }
          if (impactPoints.length < 4) {
            impactPoints.push({ x: _attachPt.x, y: _attachPt.y });
          }
        }

        if (impactPoints.length < 4) {
          impactPoints.push(
            dTip <= dUpper
              ? { x: pts.p3.x, y: pts.p3.y }
              : dUpper <= dMid
                ? { x: _upperPt.x, y: _upperPt.y }
                : { x: _midPt.x, y: _midPt.y }
          );
        }
      }
    }

    // 2. Watering onto open letter space OR directly BELOW its baseline sprouts new root vines continuously!
    //    New sprouts anchor along outer letter contours and steer cleanly outward away from text cores.
    const inLetterX = wx >= baseLetterX - fontSize * 0.30 && wx <= baseLetterX + lw + fontSize * 0.30;
    const inLetterY = wy >= baseLetterY - fontSize * 1.15 && wy <= baseLetterY + fontSize * 0.82;

    if (
      inLetterX &&
      inLetterY &&
      now - (letter.lastSproutAt ?? 0) >= WATER_SPROUT_COOLDOWN_MS
    ) {
      const waterU = clamp((wx - baseLetterX) / lw, 0, 1);
      const rawWaterV = (wy - baseLetterY) / fontSize;
      const isWaterBelow = rawWaterV >= -0.14;
      const waterV = clamp(rawWaterV, -0.95, 0.14);

      const anchors = getAnchors(letter.char);
      const pool = anchors.length > 0 ? anchors : fallbackAnchorsForChar(letter.char);

      const minRootDist = (pt: AnchorPoint) => {
        let md = 2;
        for (let r = 0; r < letter.stems.length; r++) {
          const st = letter.stems[r];
          if (st.parentStemId != null) continue;
          const d = Math.hypot(pt.u - st.anchor.u, pt.v - st.anchor.v);
          if (d < md) md = d;
        }
        return md;
      };

      if (isWaterBelow) {
        const bottomCandidates = pool
          .filter((pt) => pt.v >= -0.28)
          .map((pt) => ({
            pt,
            dWater: Math.hypot((pt.u - waterU) * 0.9, pt.v - Math.min(0.08, waterV)),
            clearance: minRootDist(pt),
          }))
          .sort((a, b) => (a.dWater - a.clearance * 0.45) - (b.dWater - b.clearance * 0.45));

        const chosenAnchor: AnchorPoint =
          bottomCandidates.length > 0 && bottomCandidates[0].clearance >= 0.12
            ? bottomCandidates[0].pt
            : { u: clamp(waterU, 0.12, 0.88), v: 0.0, nx: 0, ny: 1 };

        const newStemId = letter.id * 1000 + 50 + letter.stems.length;
        const belowSprout = createBelowLetterSproutStem(
          letter,
          chosenAnchor,
          fontSize,
          now,
          settings,
          newStemId,
          letterBoxes
        );
        letter.stems.push(belowSprout);
        letter.lastSproutAt = now;
        sproutedCount++;
        if (impactPoints.length < 4) {
          impactPoints.push({
            x: baseLetterX + chosenAnchor.u * lw,
            y: baseLetterY + chosenAnchor.v * fontSize,
          });
        }
      } else {
        // Favor perimeter anchors near the watered point (outer edges/crown/foot) rather than inner counters
        const openCandidates = pool
          .map((pt) => {
            const edgeScore = Math.abs(pt.u - 0.5) * 0.35 + (pt.v < -0.52 || pt.v > -0.12 ? 0.25 : 0);
            return {
              pt,
              dWater: Math.hypot((pt.u - waterU) * 0.85, pt.v - waterV),
              clearance: minRootDist(pt),
              edgeScore,
            };
          })
          .filter((c) => c.dWater <= 0.72)
          .sort(
            (a, b) =>
              (a.dWater - a.clearance * 0.5 - a.edgeScore * 0.28) -
              (b.dWater - b.clearance * 0.5 - b.edgeScore * 0.28)
          );

        if (openCandidates.length > 0) {
          const chosenAnchor = openCandidates[0].pt;
          const rankedPool = openCandidates.map((c) => c.pt);

          const wRatio = getGlyphWidthRatio(letter.char);
          const existingTips: Array<{ u: number; v: number }> = [];
          for (const st of letter.stems) {
            if (st.hasFlower) {
              existingTips.push({ u: st.anchor.u * wRatio + st.reachX, v: st.anchor.v + st.reachY });
            }
          }

          const prevChar = li > 0 && state.letters[li - 1].status === 'active' ? state.letters[li - 1].char : null;
          const nextChar =
            li + 1 < state.letters.length && state.letters[li + 1].status === 'active'
              ? state.letters[li + 1].char
              : null;

          const sproutSeed = hashString(
            `water-open:${letter.id}:${letter.char}:${letter.stems.length}:${Math.round(now / 120)}`
          );
          const newStemId = letter.id * 1000 + 50 + letter.stems.length;
          const generated = generateStemsForLetter(
            rankedPool,
            sproutSeed,
            0.55,
            settings.flowerStyle,
            newStemId,
            activeCount,
            letter.char,
            prevChar,
            nextChar,
            activeCount > 16,
            existingTips
          );

          if (generated.length > 0) {
            const sprout = generated[0];
            const leafRng = createRng(sproutSeed ^ 0x9e3779b9);
            // Watering open space first sprouts lush leafy stems (~88%) with very few initial flowers (~12%)
            if (leafRng() < 0.88) {
              sprout.hasFlower = false;
              if (sprout.leaves.length < 2) {
                tryAddDynamicLeafToStem(sprout, now, sproutSeed + 7);
              }
            }
            sprout.anchor = chosenAnchor;

            // Ensure this newly sprouted vine arcs outward away from readable letter interiors!
            const anchorWorldX = baseLetterX + chosenAnchor.u * lw;
            const anchorWorldY = baseLetterY + chosenAnchor.v * fontSize;
            const curMidPen = evaluatePointTextPenalty(
              anchorWorldX + sprout.reachX * fontSize * 0.55,
              anchorWorldY + sprout.reachY * fontSize * 0.55,
              letterBoxes
            );
            const curTipPen = evaluatePointTextPenalty(
              anchorWorldX + sprout.reachX * fontSize,
              anchorWorldY + sprout.reachY * fontSize,
              letterBoxes
            );

            if (curMidPen + curTipPen > 0.25) {
              const outAngle = Math.atan2(
                anchorWorldY - (baseLetterY - fontSize * 0.36),
                anchorWorldX - (baseLetterX + lw * 0.5)
              );
              const vertOut = anchorWorldY <= wordCy ? -Math.PI * 0.5 : Math.PI * 0.5;
              const sLen = clamp(Math.hypot(sprout.reachX, sprout.reachY), 0.26, 0.44);
              const probeAngles = [
                outAngle,
                vertOut,
                vertOut + 0.38,
                vertOut - 0.38,
                outAngle + 0.45,
                outAngle - 0.45,
                -Math.PI * 0.5,
                Math.PI * 0.5,
              ];
              let bestAng = outAngle;
              let bestPen = Infinity;
              for (let pa = 0; pa < probeAngles.length; pa++) {
                const ang = probeAngles[pa];
                const mp = evaluatePointTextPenalty(
                  anchorWorldX + Math.cos(ang) * sLen * fontSize * 0.55,
                  anchorWorldY + Math.sin(ang) * sLen * fontSize * 0.55,
                  letterBoxes
                );
                const tp = evaluatePointTextPenalty(
                  anchorWorldX + Math.cos(ang) * sLen * fontSize,
                  anchorWorldY + Math.sin(ang) * sLen * fontSize,
                  letterBoxes
                );
                const tot = mp + tp * 1.45;
                if (tot < bestPen) {
                  bestPen = tot;
                  bestAng = ang;
                }
              }
              const rX = Math.cos(bestAng) * sLen;
              const rY = Math.sin(bestAng) * sLen;
              const pX = -Math.sin(bestAng);
              const pY = Math.cos(bestAng);
              const cSign: -1 | 1 = leafRng() < 0.5 ? 1 : -1;
              sprout.reachX = rX;
              sprout.reachY = rY;
              sprout.ctrl1X = rX * 0.28 + pX * sLen * 0.38 * cSign;
              sprout.ctrl1Y = rY * 0.28 + pY * sLen * 0.38 * cSign;
              sprout.ctrl2X = rX * 0.74 - pX * sLen * 0.24 * cSign;
              sprout.ctrl2Y = rY * 0.74 - pY * sLen * 0.24 * cSign;
            }

            sprout.growDelay = Math.max(0, now - letter.createdAt);
            sprout.growDuration = 780;
            sprout.waterLevel = 0.06;
            sprout.targetWaterLevel = 0.30;
            sprout.lastWateredAt = now;
            sprout.growthPulseAt = now;
            sprout.branchDepth = 0;
            sprout.branchCount = 0;
            sprout.sideFlowers = [];
            // Keep watered root sprouts cleanly tucked behind ink so letters stay crisp & readable
            sprout.layer = 'back';
            letter.stems.push(sprout);
            letter.lastSproutAt = now;
            sproutedCount++;
            if (impactPoints.length < 4) {
              impactPoints.push({
                x: anchorWorldX,
                y: anchorWorldY,
              });
            }
          }
        }
      }
    }
  }

  return {
    hydratedCount,
    bloomedCount,
    branchedCount,
    leavesAddedCount,
    sideFlowersAddedCount,
    sproutedCount,
    impactPoints,
  };
}

/**
 * Rebuild stems live across all active letters when the user drags the Growth Density slider.
 * Uses true per-letter sequential indexing, neighbor flower repulsion, retroactive deflection,
 * smooth staggered bloom-in for newly added stems, and preserves watered continuation branches.
 */
export function rebuildGardenForDensity(
  state: GardenState,
  density: number,
  settings: GardenSettings,
  getAnchors: (char: string) => AnchorPoint[],
  now: number
): boolean {
  const letters = state.letters;
  let activeNonSpaceCount = 0;
  for (let i = 0; i < letters.length; i++) {
    if (letters[i].status === 'active' && letters[i].char !== ' ') {
      activeNonSpaceCount++;
    }
  }
  if (activeNonSpaceCount === 0) return false;

  const isMultiLine = activeNonSpaceCount > 16;
  let changed = false;
  let runningNonSpaceIdx = 0;

  for (let li = 0; li < letters.length; li++) {
    const letter = letters[li];
    if (letter.status !== 'active' || letter.char === ' ') continue;

    // Locate immediate active neighbors (respecting word spaces)
    let prevChar: string | null = null;
    for (let p = li - 1; p >= 0; p--) {
      if (letters[p].status === 'active') {
        prevChar = letters[p].char;
        break;
      }
    }
    let nextChar: string | null = null;
    for (let n = li + 1; n < letters.length; n++) {
      if (letters[n].status === 'active') {
        nextChar = letters[n].char;
        break;
      }
    }

    // Gather already-rebuilt neighbor flower tips from up to 2 preceding active letters in this word
    const neighborFlowerTips: Array<{ u: number; v: number }> = [];
    let stepsBack = 0;
    let accumWidth = 0;
    for (let p = li - 1; p >= 0 && stepsBack < 2; p--) {
      const prevL = letters[p];
      if (prevL.status !== 'active') continue;
      if (prevL.char === ' ') break;
      stepsBack++;
      const prevWRatio = getGlyphWidthRatio(prevL.char);
      accumWidth += prevWRatio;
      for (const st of prevL.stems) {
        if (!st.hasFlower) continue;
        neighborFlowerTips.push({
          u: st.anchor.u * prevWRatio + st.reachX - accumWidth,
          v: st.anchor.v + st.reachY,
        });
      }
    }

    const prevRootStems = letter.stems.filter((s) => s.parentStemId == null);
    const wateredBranches = letter.stems.filter((s) => s.parentStemId != null);
    const prevRootCount = prevRootStems.length;

    const anchors = getAnchors(letter.char);
    const seed = hashString(`${letter.char}:${letter.id}:${letter.gardenId}:0`);
    const freshStems = generateStemsForLetter(
      anchors,
      seed,
      density,
      settings.flowerStyle,
      letter.id * 100,
      runningNonSpaceIdx,
      letter.char,
      prevChar,
      nextChar,
      isMultiLine,
      neighborFlowerTips,
      settings.vineLength
    );

    // Preserve hydration state on overlapping root indices, and smoothly grow-in newly added stems live!
    const baseElapsed = Math.max(0, now - letter.createdAt);
    for (let si = 0; si < freshStems.length; si++) {
      const st = freshStems[si];
      const existing = prevRootStems[si];
      if (existing) {
        st.waterLevel = existing.waterLevel ?? 0;
        st.targetWaterLevel = existing.targetWaterLevel ?? 0;
        st.lastWateredAt = existing.lastWateredAt ?? 0;
        st.sideFlowers = existing.sideFlowers ? existing.sideFlowers.map((sf) => ({ ...sf })) : undefined;
        st.growDelay = existing.growDelay;
      } else {
        // Newly added stem unfurls smoothly right when user drags slider higher
        st.growDelay = baseElapsed + (si - prevRootCount) * 45;
        st.growDuration = 460;
      }
    }

    // Re-attach any watered continuation branches whose parent stem id still exists (fallback to first stem)
    const validIds = new Set(freshStems.map((s) => s.id));
    const reattachedBranches = wateredBranches
      .filter(() => freshStems.length > 0)
      .map((br) =>
        validIds.has(br.parentStemId!)
          ? br
          : { ...br, parentStemId: freshStems[0].id }
      );

    // Apply retroactive deflection on immediate previous letter if this letter is adjacent in the same word
    if (prevChar && prevChar !== ' ') {
      for (let p = li - 1; p >= 0; p--) {
        if (letters[p].status === 'active') {
          letters[p].stems = deflectPrevLetterStems(letters[p].char, letters[p].stems, letter.char);
          break;
        }
      }
    }

    letter.stems = [...freshStems, ...reattachedBranches];
    runningNonSpaceIdx++;
    changed = true;
  }

  return changed;
}

