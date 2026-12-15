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
}

export interface TendrilNode {
  t: number;
  side: -1 | 1;
  size: number;
  turns: number;
  angle: number;
}

export interface BudNode {
  t: number;
  side: -1 | 1;
  stemLen: number;
  budSize: number;
  angle: number;
}

export type StemCurveStyle =
  | 'sweeping-arch'
  | 'bowl-weave'
  | 'under-swag'
  | 'bottom-wrap'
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
  boil: false, // Clean fluid motion by default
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

export function evalCubicBezier(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y,
  };
}

export function evalCubicBezierTangent(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, t: number): Vec2 {
  const mt = 1 - t;
  return {
    x: 3 * mt * mt * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
    y: 3 * mt * mt * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y),
  };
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
 * bloom lushly while long multi-word sentences stay airy, legible, and fast.
 */
export function computeAdaptiveDensity(baseDensity: number, existingActiveCount: number): number {
  const lengthAttenuation = clamp(1.07 - existingActiveCount * 0.022, 0.48, 1.0);
  return clamp(baseDensity * lengthAttenuation, 0.35, 1.5);
}

/**
 * Generate organic, unbroken, round-curved stems, veined leaves, curling tendrils, buds, and blooms
 * anchored around the 360° perimeter of a letter (below, beside, wrapping around, and above)
 * so typography remains crisp, balanced, and never overcrowded.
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
  neighborFlowerTips: Array<{ u: number; v: number }> = []
): StemNode[] {
  const rng = createRng(seed);
  const pool = anchors.length > 0 ? anchors : fallbackAnchorsForChar(char);
  const effDensity = computeAdaptiveDensity(density, existingActiveCount);
  // Crisp, responsive botanical density (~2 stems/letter at 1.0x; 1 airy stem at 0.5x; 3-4 lush stems at 1.5x)
  const baseRoll = (1.52 + rng() * 1.12) * effDensity;
  const maxStemsForDensity = isMultiLine ? 2 : density > 1.25 ? 4 : density < 0.72 ? 2 : 3;
  const stemCount = clamp(Math.round(baseRoll), 1, Math.min(maxStemsForDensity, Math.max(1, pool.length)));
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

  for (let i = 0; i < stemCount && candidates.length > 0; i++) {
    // Balanced front/back intertwining: ~48% weave in front of letters, ~52% behind
    const isFront = i % 2 === 1 || (i === 0 && rng() < 0.42);
    const lenScale = clamp(1.02 - existingActiveCount * 0.01, 0.72, 1.0);
    // Gentle vertical compaction in multi-line Speed mode so below-baseline loops stay tidy between rows
    const downReachScale = isMultiLine ? 0.68 : 1.0;

    // Balanced 360° botanical placement: ~50% crown above, ~24% wrap bottom→up, ~16% frame flanks, ~10% drape gently below
    const canGrowBelow = !constraint.blockLower;
    const isEdgeLetter = prevChar === null || prevChar === ' ';
    const roll = rng();
    const balancedZone = (existingActiveCount + i) % 6;
    let curveStyle: StemCurveStyle;

    if (canGrowBelow && ((i === 1 && roll < 0.28) || (balancedZone === 3 && roll < 0.44))) {
      curveStyle = 'under-swag';
    } else if (balancedZone === 2 || balancedZone === 4) {
      curveStyle = balancedZone === 2 || roll < 0.55 ? 'bottom-wrap' : 'bowl-weave';
    } else if (balancedZone === 0 || (i === 0 && roll < 0.56)) {
      curveStyle = roll < 0.72 ? 'sweeping-arch' : 'bottom-wrap';
    } else if (balancedZone === 1 || (isEdgeLetter && i === stemCount - 1 && roll < 0.65)) {
      curveStyle = roll < 0.58 ? 'side-flourish' : 'bowl-weave';
    } else {
      curveStyle = roll < 0.68 ? 'sweeping-arch' : 'side-flourish';
    }

    // Pick the anchor whose position best fits this stem's spatial zone (bottom, flank, or crown)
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
      curveStyle === 'bottom-wrap' || curveStyle === 'bowl-weave' || (isFront && rng() < 0.34);

    // Only 1-2 slightly longer sweeping vines per word; all others hug tightly around the typography
    const isLongVine =
      !isMultiLine && i === 0 && (existingActiveCount % 6 === 2 || existingActiveCount % 7 === 5);
    // Very few petite accent flowers nestled delicately right on the letter edge (~1 per 4 letters)
    const isWordAccent =
      stemCount >= 2 && i === stemCount - 1 && existingActiveCount % 4 === 2 && !isLongVine;

    const vineLenMul = isWordAccent
      ? 0.34
      : isLongVine
        ? 0.82 + rng() * 0.10
        : 0.56 + rng() * 0.14;

    const outX = anchor.u - 0.5;
    const outY = anchor.v + 0.34;
    let reachX = 0;
    let reachY = 0;
    let ctrl1X = 0;
    let ctrl1Y = 0;
    let ctrl2X = 0;
    let ctrl2Y = 0;
    let len = 0.36 * lenScale * vineLenMul;

    if (isWordAccent) {
      const accentDir = outX >= 0 ? 1 : -1;
      len = (0.12 + rng() * 0.08) * lenScale;
      reachX = accentDir * len * (0.68 + rng() * 0.28);
      reachY = (rng() - 0.48) * len * 0.82;
      ctrl1X = reachX * 0.22 - reachY * 0.84;
      ctrl1Y = reachY * 0.22 + reachX * 0.84;
      ctrl2X = reachX * 0.88 + reachY * 0.68;
      ctrl2Y = reachY * 0.88 - reachX * 0.68;
    } else if (curveStyle === 'bottom-wrap') {
      const wrapDir =
        anatomy.wrapSideBias !== 0
          ? anatomy.wrapSideBias
          : outX < -0.02
            ? -1
            : outX > 0.02
              ? 1
              : rng() < 0.5
                ? -1
                : 1;
      const climbH = (0.30 + rng() * 0.20) * lenScale * vineLenMul;
      const endSide = rng() < 0.58 ? wrapDir : -wrapDir;
      reachX = endSide * (0.22 + rng() * 0.18) * lenScale * vineLenMul;
      reachY = -climbH;
      len = Math.hypot(reachX, reachY);
      const dipBelow = (canGrowBelow ? 0.18 + rng() * 0.10 : 0.08 + rng() * 0.06) * lenScale * vineLenMul * downReachScale;
      ctrl1X = wrapDir * (0.44 + rng() * 0.16) * lenScale * vineLenMul;
      ctrl1Y = dipBelow;
      ctrl2X = endSide * (0.40 + rng() * 0.16) * lenScale * vineLenMul;
      ctrl2Y = -climbH * (0.58 + rng() * 0.20);
    } else if (curveStyle === 'under-swag') {
      const sweepDir = outX < -0.04 ? -1 : outX > 0.04 ? 1 : rng() < 0.5 ? -1 : 1;
      len = (0.30 + rng() * 0.18) * lenScale * vineLenMul;
      reachX = sweepDir * (0.18 + rng() * 0.22) * lenScale * vineLenMul;
      reachY = (0.20 + rng() * 0.18) * lenScale * vineLenMul * downReachScale;
      ctrl1X = -sweepDir * (0.22 + rng() * 0.14) * lenScale * vineLenMul;
      ctrl1Y = reachY * (1.32 + rng() * 0.22);
      ctrl2X = reachX * (1.22 + rng() * 0.20);
      ctrl2Y = reachY * (1.18 + rng() * 0.20);
    } else if (curveStyle === 'bowl-weave') {
      const weaveDir = outX >= 0 ? -1 : 1;
      const dipLow = canGrowBelow && rng() < 0.25;
      len = (0.30 + rng() * 0.18) * lenScale * vineLenMul;
      reachX = weaveDir * (0.22 + rng() * 0.22) * lenScale * vineLenMul;
      reachY = dipLow
        ? (0.14 + rng() * 0.16) * lenScale * vineLenMul * downReachScale
        : -(0.16 + rng() * 0.22) * lenScale * vineLenMul;
      const perpX = -reachY;
      const perpY = reachX;
      const bendSign = dipLow ? 1 : rng() < 0.5 ? -1 : 1;
      const mag1 = (0.72 + rng() * 0.24) * bendSign;
      const mag2 = (0.64 + rng() * 0.22) * -bendSign;
      ctrl1X = reachX * 0.20 + perpX * mag1;
      ctrl1Y = reachY * 0.20 + perpY * mag1 + (dipLow ? 0.14 : 0.05) * len;
      ctrl2X = reachX * 0.82 + perpX * mag2;
      ctrl2Y = reachY * 0.82 + perpY * mag2;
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
      const mag1 = (0.70 + rng() * 0.22) * bendSign;
      const mag2 = (0.58 + rng() * 0.20) * (rng() < 0.62 ? -bendSign : bendSign * 0.72);
      ctrl1X = reachX * 0.22 + perpX * mag1;
      ctrl1Y = reachY * 0.22 + perpY * mag1;
      ctrl2X = reachX * 0.82 + perpX * mag2;
      ctrl2Y = reachY * 0.82 + perpY * mag2;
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
      const bendMag1 = (0.68 + rng() * 0.24) * bendSign;
      const bendMag2 = (0.58 + rng() * 0.22) * (rng() < 0.72 ? -bendSign : bendSign * 0.72);

      ctrl1X = reachX * 0.22 + perpX * bendMag1;
      ctrl1Y = reachY * 0.22 + perpY * bendMag1 - 0.02 * len;
      ctrl2X = reachX * 0.82 + perpX * bendMag2;
      ctrl2Y = reachY * 0.82 + perpY * bendMag2 - 0.02 * len;
    }

    // Determine bloom size upfront so legibility clearance & spacing account for actual petal radius
    const sizeWeight = isWordAccent
      ? 0.42 + rng() * 0.08
      : curveStyle === 'under-swag'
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
      curveStyle === 'under-swag',
      flowerSize
    );
    reachX = cleared.reachX;
    reachY = cleared.reachY;

    // Tight, refined stem length cap so no vine shoots awkwardly off the word while retaining 1-2 sweeping accents
    const maxAllowedReach = isLongVine ? 0.51 : isMultiLine ? 0.36 : 0.44;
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

    // Keep Bezier control arms compact so curves cradle letters gracefully instead of ballooning out
    const maxCtrl = maxAllowedReach * 1.15;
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

    // Inter-flower minimum-spacing repulsion in true font-size space (avoids piling roses on top of each other)
    const minBloomClearance = isMultiLine ? 0.22 : 0.27;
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
      // Search smoothly around the letter for a cleaner open pocket that ALSO respects letter legibility
      const baseDist = Math.hypot(reachX, reachY) || 0.32;
      const origAngle = Math.atan2(reachY, reachX);
      let bestAngle = origAngle;
      let bestScore = currentClear - (isBloomOverlappingLetterBody(char, anchor.u, anchor.v, reachX, reachY, flowerSize) ? 0.24 : 0);
      for (const delta of [0.55, -0.55, 1.1, -1.1, 1.75, -1.75, Math.PI]) {
        const candAngle = origAngle + delta;
        const candX = Math.cos(candAngle) * baseDist;
        const candY = Math.sin(candAngle) * baseDist * (Math.sin(candAngle) > 0 ? downReachScale : 1);
        const clear = tipDistToExisting(candX, candY);
        const bodyPenalty = isBloomOverlappingLetterBody(char, anchor.u, anchor.v, candX, candY, flowerSize) ? 0.24 : 0;
        const score = clear - bodyPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestAngle = candAngle;
        }
      }
      if (bestAngle !== origAngle) {
        const rot = bestAngle - origAngle;
        const cosR = Math.cos(rot);
        const sinR = Math.sin(rot);
        const rotVec = (vx: number, vy: number) => ({
          x: vx * cosR - vy * sinR,
          y: vx * sinR + vy * cosR,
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
        curveStyle === 'under-swag',
        flowerSize
      );
      reachX = reCleared.reachX;
      reachY = reCleared.reachY;
      capReach(Math.min(0.54, maxAllowedReach + 0.06));
      currentClear = tipDistToExisting(reachX, reachY);
    }

    const leafCount = len > 0.44 ? 3 : len > 0.28 ? 2 : 1;
    const leaves: LeafNode[] = [];
    let side: -1 | 1 = rng() < 0.5 ? -1 : 1;
    for (let l = 0; l < leafCount; l++) {
      const t = 0.24 + (l / Math.max(1, leafCount)) * 0.52 + (rng() - 0.5) * 0.05;
      leaves.push({
        t: clamp(t, 0.18, 0.80),
        side,
        size: (0.105 + rng() * 0.058) * (1 - l * 0.10) * lenScale,
        angle: (0.42 + rng() * 0.36) * side,
        curve: (0.30 + rng() * 0.24) * side,
        hasDewdrop: l === 0 && rng() < 0.45,
      });
      side = side === 1 ? -1 : 1;
    }

    // Delicate curlicue vine tendrils sprouting along the curved stem
    const tendrils: TendrilNode[] = [];
    const tendrilCount =
      curveStyle === 'side-flourish'
        ? 1 + (rng() < 0.45 ? 1 : 0)
        : rng() < 0.72
          ? 1
          : 0;
    for (let ti = 0; ti < tendrilCount; ti++) {
      const tSide: -1 | 1 = ti % 2 === 0 ? (rng() < 0.5 ? -1 : 1) : (rng() < 0.5 ? 1 : -1);
      const isTipCurl = curveStyle === 'side-flourish' && ti === tendrilCount - 1;
      tendrils.push({
        t: isTipCurl ? 0.90 : clamp(0.28 + ti * 0.34 + rng() * 0.18, 0.22, 0.84),
        side: tSide,
        size: (isTipCurl ? 0.14 + rng() * 0.075 : 0.105 + rng() * 0.07) * lenScale,
        turns: 1.85 + rng() * 0.85,
        angle: isTipCurl ? tSide * 0.35 : tSide * (0.60 + rng() * 0.48),
      });
    }

    // Occasional delicate unopened secondary flower bud
    const buds: BudNode[] = [];
    if (i === 0 && rng() < 0.38) {
      const bSide: -1 | 1 = rng() < 0.5 ? -1 : 1;
      buds.push({
        t: 0.46 + rng() * 0.24,
        side: bSide,
        stemLen: (0.10 + rng() * 0.065) * lenScale,
        budSize: (0.048 + rng() * 0.024) * lenScale,
        angle: bSide * (0.44 + rng() * 0.28),
      });
    }

    // Rich mix of blooming stems and graceful pure-leafy vine shoots (ending in twin/forked terminal leaves)
    const stillCrowded = placedTips.length > 0 && currentClear < minBloomClearance * 0.76;
    const leafyRoll = (((seed * 37 + (startId + i) * 73 + i * 29) >>> 0) % 100) / 100;
    const hasFlower = stillCrowded
      ? leafyRoll < 0.22
      : isWordAccent
        ? true
        : i === 0
          ? true
          : curveStyle === 'side-flourish' || curveStyle === 'under-swag'
            ? leafyRoll < 0.62
            : leafyRoll < 0.74;

    if (hasFlower) {
      placedTips.push({ u: anchor.u * wRatio + reachX, v: anchor.v + reachY });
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
        neighborFlowerTips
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

export function cutStemsForNewGarden(
  state: GardenState,
  now: number
): { state: GardenState; cutCount: number } {
  let cutCount = 0;
  const letters = state.letters.map((letter) => {
    if (letter.status !== 'active' || letter.gardenId !== state.currentGardenId) {
      return letter;
    }
    const stems = letter.stems.map((stem) => {
      if (stem.cut) return stem;
      cutCount++;
      return {
        ...stem,
        cut: true,
        cutAt: now,
        swayVel: stem.swayVel + (stem.id % 2 === 0 ? 0.14 : -0.14),
      };
    });
    return { ...letter, stems };
  });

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
    cutCount,
    state: {
      ...state,
      letters: [...letters, spaceLetter],
      currentGardenId: state.currentGardenId + 1,
      nextUid: state.nextUid + 1,
    },
  };
}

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
