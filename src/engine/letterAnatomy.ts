import type { AnchorPoint, StemNode } from './gardenLogic';

export interface LetterAnatomyProfile {
  /** Tall vertical stroke on the left side (e.g. b, h, k, l, B, D, E, F, H, K, L, P, R) */
  hasLeftAscender: boolean;
  /** Tall vertical stroke on the right side (e.g. d, H, M, N, U, W) */
  hasRightAscender: boolean;
  /** Tall center or top-spanning crown (e.g. f, t, A, C, G, I, J, O, Q, S, T, V, X, Y, Z) */
  hasTallCenter: boolean;
  /** Descender extending below baseline (e.g. g, j, p, q, y) */
  hasDescender: boolean;
  /** Delicate dot above x-height that should remain clear (i, j) */
  hasTittle: boolean;
  /** Open sky pocket on upper-right above x-height (b, h, k, l) */
  openUpperRight: boolean;
  /** Open sky pocket on upper-left above x-height (d) */
  openUpperLeft: boolean;
  /** Compact x-height letter with generous sky overhead */
  isXHeight: boolean;
  /** Wide multi-arch glyph (m, w, M, W) */
  isWide: boolean;
  /** Character has a delicate enclosed counter or crossbar center that flowers should not bury */
  hasProtectedCenter: boolean;
  /** Ideal horizontal bias (-1 left, 0 balanced, +1 right) for bottom-wrapping vines climbing up this character */
  wrapSideBias: -1 | 0 | 1;
  /** Safe normalized focal center (u, v) where opaque front flowers must maintain clearance for readability */
  legibilityCenter: { u: number; v: number; radius: number };
}

export interface NeighborGrowthConstraint {
  /** Avoid anchors & growth into left neighbor corridor */
  blockLeftMid: boolean;
  /** Avoid anchors & growth into upper-left neighbor ascender (e.g. 'k' after 'h') */
  blockLeftUpper: boolean;
  /** Avoid anchors & growth into right neighbor corridor */
  blockRightMid: boolean;
  /** Avoid anchors & growth into upper-right neighbor ascender (e.g. 'h' before 'k') */
  blockRightUpper: boolean;
  /** Avoid downward stems colliding with descender or lower line */
  blockLower: boolean;
  /** Keep tittle zone clear (for i, j) */
  protectTittle: boolean;
  /** Preferred directional bias in radians (-PI/2 = straight up) */
  preferredAngleCenter: number;
  /** Angular spread around preferredAngleCenter */
  preferredAngleSpread: number;
}

const LEFT_ASCENDERS = new Set(['b', 'h', 'k', 'l', 'B', 'D', 'E', 'F', 'H', 'K', 'L', 'M', 'N', 'P', 'R', 'U']);
const RIGHT_ASCENDERS = new Set(['d', 'H', 'M', 'N', 'U', 'W']);
const TALL_CENTER = new Set([
  'f', 't',
  'A', 'C', 'G', 'I', 'J', 'O', 'Q', 'S', 'T', 'V', 'X', 'Y', 'Z',
  '0', '1', '2', '3', '4', '5', '6', '7', '8', '9',
]);
const DESCENDERS = new Set(['g', 'j', 'p', 'q', 'y']);
const TITTLES = new Set(['i', 'j']);
const WIDE_CHARS = new Set(['m', 'w', 'M', 'W']);

const PROTECTED_CENTERS = new Set([
  'a', 'b', 'c', 'd', 'e', 'g', 'o', 'p', 'q', 's', 'x', 'z',
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'O', 'P', 'Q', 'R', 'S', 'Z',
]);

interface CharZoneSpec {
  wrapSideBias: -1 | 0 | 1;
  u: number;
  v: number;
  radius: number;
}

const CHAR_ZONES: Record<string, CharZoneSpec> = {
  a: { wrapSideBias: 1, u: 0.50, v: -0.26, radius: 0.30 },
  b: { wrapSideBias: -1, u: 0.56, v: -0.25, radius: 0.30 },
  c: { wrapSideBias: -1, u: 0.48, v: -0.26, radius: 0.28 },
  d: { wrapSideBias: 1, u: 0.44, v: -0.25, radius: 0.30 },
  e: { wrapSideBias: 1, u: 0.50, v: -0.28, radius: 0.32 },
  f: { wrapSideBias: 1, u: 0.48, v: -0.44, radius: 0.26 },
  g: { wrapSideBias: -1, u: 0.48, v: -0.26, radius: 0.30 },
  h: { wrapSideBias: -1, u: 0.52, v: -0.28, radius: 0.26 },
  i: { wrapSideBias: 0, u: 0.50, v: -0.52, radius: 0.24 },
  j: { wrapSideBias: -1, u: 0.52, v: -0.50, radius: 0.24 },
  k: { wrapSideBias: 1, u: 0.54, v: -0.30, radius: 0.26 },
  l: { wrapSideBias: 1, u: 0.50, v: -0.42, radius: 0.22 },
  m: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.28 },
  n: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.26 },
  o: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.31 },
  p: { wrapSideBias: 1, u: 0.54, v: -0.25, radius: 0.30 },
  q: { wrapSideBias: -1, u: 0.46, v: -0.25, radius: 0.30 },
  r: { wrapSideBias: 1, u: 0.46, v: -0.30, radius: 0.24 },
  s: { wrapSideBias: 0, u: 0.50, v: -0.27, radius: 0.30 },
  t: { wrapSideBias: 1, u: 0.48, v: -0.38, radius: 0.25 },
  u: { wrapSideBias: 0, u: 0.50, v: -0.24, radius: 0.26 },
  v: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.25 },
  w: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.28 },
  x: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.27 },
  y: { wrapSideBias: -1, u: 0.50, v: -0.26, radius: 0.26 },
  z: { wrapSideBias: 0, u: 0.50, v: -0.26, radius: 0.27 },
  A: { wrapSideBias: -1, u: 0.50, v: -0.34, radius: 0.34 },
  B: { wrapSideBias: 1, u: 0.52, v: -0.38, radius: 0.34 },
  C: { wrapSideBias: -1, u: 0.50, v: -0.38, radius: 0.32 },
  D: { wrapSideBias: 1, u: 0.52, v: -0.38, radius: 0.34 },
  E: { wrapSideBias: -1, u: 0.48, v: -0.38, radius: 0.32 },
  F: { wrapSideBias: -1, u: 0.48, v: -0.44, radius: 0.30 },
  G: { wrapSideBias: -1, u: 0.50, v: -0.36, radius: 0.34 },
  H: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.32 },
  I: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.24 },
  J: { wrapSideBias: -1, u: 0.52, v: -0.34, radius: 0.28 },
  K: { wrapSideBias: 1, u: 0.52, v: -0.38, radius: 0.30 },
  L: { wrapSideBias: 1, u: 0.44, v: -0.34, radius: 0.26 },
  M: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.34 },
  N: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.32 },
  O: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.35 },
  P: { wrapSideBias: 1, u: 0.52, v: -0.46, radius: 0.32 },
  Q: { wrapSideBias: -1, u: 0.50, v: -0.38, radius: 0.35 },
  R: { wrapSideBias: 1, u: 0.50, v: -0.42, radius: 0.33 },
  S: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.33 },
  T: { wrapSideBias: 0, u: 0.50, v: -0.52, radius: 0.28 },
  U: { wrapSideBias: 0, u: 0.50, v: -0.36, radius: 0.30 },
  V: { wrapSideBias: 0, u: 0.50, v: -0.40, radius: 0.28 },
  W: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.32 },
  X: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.30 },
  Y: { wrapSideBias: 0, u: 0.50, v: -0.46, radius: 0.28 },
  Z: { wrapSideBias: 0, u: 0.50, v: -0.38, radius: 0.30 },
};

export function getLetterAnatomy(char: string): LetterAnatomyProfile {
  if (!char || char === ' ') {
    return {
      hasLeftAscender: false,
      hasRightAscender: false,
      hasTallCenter: false,
      hasDescender: false,
      hasTittle: false,
      openUpperRight: false,
      openUpperLeft: false,
      isXHeight: false,
      isWide: false,
      hasProtectedCenter: false,
      wrapSideBias: 0,
      legibilityCenter: { u: 0.5, v: -0.32, radius: 0.24 },
    };
  }

  const hasLeftAscender = LEFT_ASCENDERS.has(char);
  const hasRightAscender = RIGHT_ASCENDERS.has(char);
  const hasTallCenter = TALL_CENTER.has(char);
  const hasDescender = DESCENDERS.has(char);
  const hasTittle = TITTLES.has(char);
  const isWide = WIDE_CHARS.has(char);
  const isTall = hasLeftAscender || hasRightAscender || hasTallCenter;
  const zone = CHAR_ZONES[char];

  return {
    hasLeftAscender,
    hasRightAscender,
    hasTallCenter,
    hasDescender,
    hasTittle,
    openUpperRight: char === 'b' || char === 'h' || char === 'k' || char === 'l',
    openUpperLeft: char === 'd' || char === 'q',
    isXHeight: !isTall && !hasTittle,
    isWide,
    hasProtectedCenter: PROTECTED_CENTERS.has(char),
    wrapSideBias: zone?.wrapSideBias ?? 0,
    legibilityCenter: zone
      ? { u: zone.u, v: zone.v, radius: zone.radius }
      : { u: 0.5, v: isTall ? -0.38 : -0.26, radius: 0.26 },
  };
}

const NARROW_CHARS = new Set(['i', 'j', 'l', 'I', 'f', 't', 'r', '1']);

/** Approximate rendered glyph advance width divided by fontSize for accurate 2D clearance math. */
export function getGlyphWidthRatio(char: string): number {
  if (!char || char === ' ') return 0.34;
  if (WIDE_CHARS.has(char)) return 0.80;
  if (NARROW_CHARS.has(char)) return 0.32;
  if (char >= 'A' && char <= 'Z') return 0.66;
  return 0.54;
}

/**
 * Check whether a flower head of radius `flowerSize` (in fontSize units) centered at
 * `(anchorU * wRatio + reachX, anchorV + reachY)` would visibly bury or cover a letter's
 * critical stroke body (bowl/counter or tall ascender/cap-height spine).
 */
export function isBloomOverlappingLetterBody(
  char: string,
  anchorU: number,
  anchorV: number,
  reachX: number,
  reachY: number,
  flowerSize = 0.16
): boolean {
  if (!char || char === ' ') return false;
  const profile = getLetterAnatomy(char);
  const wRatio = getGlyphWidthRatio(char);
  const tipX = anchorU * wRatio + reachX;
  const tipY = anchorV + reachY;

  // 1. Primary bowl / enclosed counter zone in true font-size space
  const cx = profile.legibilityCenter.u * wRatio;
  const cy = profile.legibilityCenter.v;
  const coreRadius = profile.legibilityCenter.radius * 0.56 + flowerSize * 0.82;
  if (Math.hypot(tipX - cx, tipY - cy) < coreRadius) {
    return true;
  }

  // 2. Tall ascender / cap-height spine protection (e.g. 'd', 'b', 'h', 'k', 'l', capitals)
  const isTall = profile.hasLeftAscender || profile.hasRightAscender || profile.hasTallCenter;
  if (isTall) {
    const spineU = profile.hasRightAscender && !profile.hasLeftAscender
      ? 0.78
      : profile.hasLeftAscender && !profile.hasRightAscender
        ? 0.22
        : 0.50;
    const sx = spineU * wRatio;
    const sy = -0.50;
    const spineClear = 0.14 + flowerSize * 0.78;
    if (Math.hypot(tipX - sx, tipY - sy) < spineClear) {
      return true;
    }
  }

  // 3. General stroke bounding box intrusion for large flowers
  const topV = isTall ? -0.68 : -0.46;
  const pad = Math.max(0.02, flowerSize * 0.42);
  if (
    tipX > -pad &&
    tipX < wRatio + pad &&
    tipY > topV - pad &&
    tipY < 0.02 + pad * 0.4
  ) {
    return true;
  }

  return false;
}

/**
 * Push a flower tip smoothly outward from a character's legibility-critical core
 * (enclosed counters, crossbars, tall ascenders like 'd'/'b'/'h', or 'i'/'j' tittles)
 * using true font-size proportions so every letter remains unmistakably legible.
 */
export function ensureFlowerLegibilityClearance(
  char: string,
  anchorU: number,
  anchorV: number,
  reachX: number,
  reachY: number,
  preferDownward = false,
  flowerSize = 0.16
): { reachX: number; reachY: number } {
  const profile = getLetterAnatomy(char);
  const wRatio = getGlyphWidthRatio(char);
  let rx = reachX;
  let ry = reachY;

  const isTall = profile.hasLeftAscender || profile.hasRightAscender || profile.hasTallCenter;

  // Build 1-2 protected exclusion zones in font-size units (bowl/counter + tall spine)
  const zones: Array<{ x: number; y: number; r: number }> = [
    {
      x: profile.legibilityCenter.u * wRatio,
      y: profile.legibilityCenter.v,
      r: profile.legibilityCenter.radius * 0.62 + (profile.hasProtectedCenter ? 0.11 : 0.06) + flowerSize * 0.72,
    },
  ];
  if (isTall) {
    const spineU = profile.hasRightAscender && !profile.hasLeftAscender
      ? 0.76
      : profile.hasLeftAscender && !profile.hasRightAscender
        ? 0.24
        : 0.50;
    zones.push({
      x: spineU * wRatio,
      y: -0.50,
      r: 0.15 + flowerSize * 0.68,
    });
  }

  // Two gentle passes resolve both bowl + tall-stem clearance cleanly without over-shooting
  for (let pass = 0; pass < 2; pass++) {
    for (const z of zones) {
      const tipX = anchorU * wRatio + rx;
      const tipY = anchorV + ry;
      const dx = tipX - z.x;
      const dy = tipY - z.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= z.r) continue;

      let pushAngle: number;
      if (preferDownward && dy >= -0.08) {
        pushAngle = Math.PI * 0.5 + (dx < 0 ? 0.28 : -0.28);
      } else if (dist > 0.03) {
        pushAngle = Math.atan2(dy, dx);
        // If trapped inside the upper half of a tall letter like 'd', favor lifting cleanly above the crown
        if (isTall && tipY < -0.28 && Math.abs(Math.sin(pushAngle)) < 0.45) {
          pushAngle = profile.openUpperLeft ? -Math.PI * 0.68 : profile.openUpperRight ? -Math.PI * 0.32 : -Math.PI * 0.5;
        }
      } else {
        pushAngle = preferDownward
          ? Math.PI * 0.52
          : profile.openUpperLeft
            ? -Math.PI * 0.66
            : profile.openUpperRight
              ? -Math.PI * 0.34
              : -Math.PI * 0.5;
      }

      const pushDist = (z.r - dist) + 0.04;
      rx += Math.cos(pushAngle) * pushDist;
      ry += Math.sin(pushAngle) * pushDist;
    }
  }

  return { reachX: rx, reachY: ry };
}

/**
 * Compute explicit spatial & angular botanical growth rules for `currChar` given
 * its immediate `prevChar` and `nextChar` (plus whether the text spans multiple lines).
 *
 * Examples:
 * - 'h' followed by 'k': 'h' avoids rightward growth into 'k''s tall left ascender,
 *   while 'k' blocks leftward & upper-left growth and blooms gracefully up-right.
 * - 'd' followed by 'b': both tall stems face each other across the gap, so 'd' steers
 *   up-left and 'b' steers up-right so their flowers crown rather than collide.
 * - 'g'/'p'/'q'/'y': avoid growing stems straight into their own or neighbor descenders.
 * - 'i'/'j': protect the tittle dot so the letter stays unmistakable.
 */
export function computeNeighborConstraint(
  prevChar: string | null,
  currChar: string,
  nextChar: string | null,
  isMultiLine = false
): NeighborGrowthConstraint {
  const curr = getLetterAnatomy(currChar);
  const prev = prevChar && prevChar !== ' ' ? getLetterAnatomy(prevChar) : null;
  const next = nextChar && nextChar !== ' ' ? getLetterAnatomy(nextChar) : null;

  const hasPrevLetter = prev !== null;
  const hasNextLetter = next !== null;

  // Adjacent letters inside a word must not shoot stems horizontally into each other
  const blockLeftMid = hasPrevLetter;
  const blockRightMid = hasNextLetter;

  // Upper-left collision risk: e.g. 'k' right after 'h', 'b' after 'd', 'l' after 'f', 'h' after 'A'
  const prevIsTallRight = !!(
    prev &&
    (prev.hasRightAscender || prev.hasTallCenter || prev.hasLeftAscender || prev.hasTittle)
  );
  const blockLeftUpper =
    hasPrevLetter &&
    (prevIsTallRight || curr.hasLeftAscender || curr.hasTallCenter);

  // Upper-right collision risk: e.g. 'h' right before 'k', 'd' before 'b', 'a' before 'l'
  const nextIsTallLeft = !!(
    next &&
    (next.hasLeftAscender || next.hasTallCenter || next.hasTittle)
  );
  const blockRightUpper =
    hasNextLetter &&
    (nextIsTallLeft || curr.hasRightAscender || curr.hasTallCenter);

  // Only block downward growth directly on a letter's own descender tail;
  // multi-line layouts (Speed mode) use gentle compact under-loops instead of pushing every flower to the top!
  const blockLower = curr.hasDescender && !isMultiLine ? true : curr.hasDescender;

  // Choose an ideal open sky growth sector for this letter
  let preferredAngleCenter = -Math.PI / 2; // straight up
  let preferredAngleSpread = 0.82;

  if (!hasPrevLetter && hasNextLetter) {
    // Word-initial letter: open sky on the left & top-left (e.g. 'h' in "hk" or "hello")
    preferredAngleCenter = -Math.PI * 0.68;
    preferredAngleSpread = 0.62;
  } else if (hasPrevLetter && !hasNextLetter) {
    // Word-final letter: open sky on the right & top-right (e.g. 'k' in "hk" or "bloom")
    preferredAngleCenter = -Math.PI * 0.32;
    preferredAngleSpread = 0.62;
  } else if (blockLeftUpper && !blockRightUpper) {
    // Tall neighbor on left (like 'k' after 'h'): fan cleanly up-and-right
    preferredAngleCenter = -Math.PI * 0.34;
    preferredAngleSpread = 0.54;
  } else if (blockRightUpper && !blockLeftUpper) {
    // Tall neighbor on right (like 'h' before 'k'): fan cleanly up-and-left
    preferredAngleCenter = -Math.PI * 0.66;
    preferredAngleSpread = 0.54;
  } else if (blockLeftUpper && blockRightUpper) {
    // Sandwiched between two tall neighbors (like 'l' in "hlk"): grow tall & crisp vertically
    preferredAngleCenter = -Math.PI / 2;
    preferredAngleSpread = 0.34;
  } else if (curr.openUpperRight && !blockRightUpper) {
    preferredAngleCenter = -Math.PI * 0.38;
    preferredAngleSpread = 0.58;
  } else if (curr.openUpperLeft && !blockLeftUpper) {
    preferredAngleCenter = -Math.PI * 0.62;
    preferredAngleSpread = 0.58;
  }

  return {
    blockLeftMid,
    blockLeftUpper,
    blockRightMid,
    blockRightUpper,
    blockLower,
    protectTittle: curr.hasTittle,
    preferredAngleCenter,
    preferredAngleSpread,
  };
}

/**
 * Score a candidate contour anchor point on a letter given its neighbor constraints.
 * Lower score = better anchor (keeps stems out of crowded inter-letter valleys).
 */
export function scoreAnchorWithConstraint(
  anchor: AnchorPoint,
  constraint: NeighborGrowthConstraint,
  jitter: number
): number {
  let score = jitter * 0.48;

  // Keep slight preference for perimeter balance without forcing all blooms to the top
  if (constraint.blockLower && anchor.v > -0.14) score += 0.45;

  // Penalize anchors facing directly into a blocked left neighbor (e.g. left edge of 'k' after 'h')
  if (constraint.blockLeftMid && anchor.u < 0.34 && anchor.nx < -0.15) {
    score += 1.25;
  }
  if (constraint.blockLeftUpper && anchor.u < 0.42 && anchor.v < -0.35) {
    score += 1.05;
  }

  // Penalize anchors facing directly into a blocked right neighbor (e.g. right edge of 'h' before 'k')
  if (constraint.blockRightMid && anchor.u > 0.66 && anchor.nx > 0.15) {
    score += 1.25;
  }
  if (constraint.blockRightUpper && anchor.u > 0.58 && anchor.v < -0.35) {
    score += 1.05;
  }

  // Avoid downward anchors when descenders or lower lines exist
  if (constraint.blockLower && anchor.v > -0.15 && anchor.ny > 0.25) {
    score += 1.4;
  }

  // Protect the tittle dot of 'i' and 'j' so stems sprout cleanly from the stem shoulder or base
  if (constraint.protectTittle && anchor.v < -0.58 && anchor.u > 0.28 && anchor.u < 0.72) {
    score += 1.3;
  }

  return score;
}

/**
 * Clamp/steer a candidate stem growth angle (in radians) so it respects neighbor exclusion zones.
 * Canvas coordinates: 0 = right, -PI/2 = up, +/-PI = left, +PI/2 = down.
 */
export function constrainStemAngle(
  rawAngle: number,
  constraint: NeighborGrowthConstraint
): number {
  // Normalize to [-PI, PI]
  let a = Math.atan2(Math.sin(rawAngle), Math.cos(rawAngle));

  // If downward growth is blocked, reflect into upper hemisphere
  if (constraint.blockLower && a > 0.18 && a < Math.PI - 0.18) {
    a = -Math.abs(a);
  }

  // If left corridor is blocked and stem points strongly left, steer toward preferred upward arc
  const pointsLeft = a < -Math.PI * 0.68 || a > Math.PI * 0.68;
  if ((constraint.blockLeftMid || constraint.blockLeftUpper) && pointsLeft) {
    a = constraint.preferredAngleCenter + (Math.sin(rawAngle * 3.1) * 0.22);
  }

  // If right corridor is blocked and stem points strongly right, steer toward preferred upward arc
  const pointsRight = a > -Math.PI * 0.32 && a < Math.PI * 0.32;
  if ((constraint.blockRightMid || constraint.blockRightUpper) && pointsRight) {
    a = constraint.preferredAngleCenter + (Math.cos(rawAngle * 3.1) * 0.22);
  }

  // Gently pull toward the letter's ideal open-sky cone
  const minAllowed = constraint.preferredAngleCenter - constraint.preferredAngleSpread;
  const maxAllowed = constraint.preferredAngleCenter + constraint.preferredAngleSpread;
  if (a < minAllowed || a > maxAllowed) {
    a = Math.max(minAllowed, Math.min(maxAllowed, a));
  }

  return a;
}

/**
 * Retroactively deflect rightward-reaching stems on `prevChar` when `newChar` is typed
 * right after it (for example: user types 'h', then types 'k' immediately after — any
 * stem on 'h' leaning right into 'k''s ascender smoothly bends upward-left into open sky).
 */
export function deflectPrevLetterStems(
  prevChar: string,
  prevStems: StemNode[],
  newChar: string
): StemNode[] {
  if (!prevChar || prevChar === ' ' || !newChar || newChar === ' ') return prevStems;
  const nextProfile = getLetterAnatomy(newChar);
  const prevProfile = getLetterAnatomy(prevChar);

  // Determine how aggressively the right corridor of prevChar just got crowded
  const tallRightCollision =
    nextProfile.hasLeftAscender || nextProfile.hasTallCenter || nextProfile.hasTittle;
  const rightThresholdX = tallRightCollision ? 0.14 : 0.28;

  return prevStems.map((stem) => {
    if (stem.cut) return stem;

    // Does this stem reach into the newly occupied space on the right?
    const reachesRight = stem.reachX > rightThresholdX;
    const reachesIntoDescender = nextProfile.hasDescender && stem.reachX > 0.08 && stem.reachY > 0.05;

    if (!reachesRight && !reachesIntoDescender) {
      return stem;
    }

    const len = Math.hypot(stem.reachX, stem.reachY) || 0.55;
    const isDownwardStem =
      stem.reachY > 0.08 || stem.curveStyle === 'under-swag' || stem.curveStyle === 'top-drape';

    // Keep downward stems gracefully curved BELOW-left rather than flipping every stem onto the top!
    const targetAngle = isDownwardStem
      ? Math.PI * 0.64
      : prevProfile.openUpperLeft
        ? -Math.PI * 0.66
        : tallRightCollision
          ? -Math.PI * 0.62
          : -Math.PI * 0.54;

    let nextReachX = Math.cos(targetAngle) * len * 0.92;
    let nextReachY = Math.sin(targetAngle) * len * 0.96;

    // Ensure retroactive deflection never swings a flower back onto prevChar's bowl or ascender
    const cleared = ensureFlowerLegibilityClearance(
      prevChar,
      stem.anchor.u,
      stem.anchor.v,
      nextReachX,
      nextReachY,
      isDownwardStem,
      stem.flowerSize
    );
    nextReachX = cleared.reachX;
    nextReachY = cleared.reachY;
    const deflectedLen = Math.hypot(nextReachX, nextReachY);
    const maxDeflect = Math.max(0.50, len * 0.96);
    if (deflectedLen > maxDeflect) {
      const cap = maxDeflect / deflectedLen;
      nextReachX *= cap;
      nextReachY *= cap;
    }

    const overlapsBody =
      stem.hasFlower &&
      stem.flowerSize > 0.105 &&
      isBloomOverlappingLetterBody(
        prevChar,
        stem.anchor.u,
        stem.anchor.v,
        nextReachX,
        nextReachY,
        stem.flowerSize
      );

    const perpX = -nextReachY;
    const perpY = nextReachX;
    const bendSign = stem.id % 2 === 0 ? 1 : -1;

    return {
      ...stem,
      reachX: nextReachX,
      reachY: nextReachY,
      ctrl1X: nextReachX * 0.28 + perpX * 0.62 * bendSign,
      ctrl1Y: isDownwardStem
        ? nextReachY * 1.18 + Math.abs(perpY) * 0.25
        : Math.min(stem.ctrl1Y, nextReachY * 0.30 + perpY * 0.56 * bendSign),
      ctrl2X: nextReachX * 0.78 - perpX * 0.52 * bendSign,
      ctrl2Y: isDownwardStem
        ? nextReachY * 1.08
        : Math.min(stem.ctrl2Y, nextReachY * 0.78 - perpY * 0.48 * bendSign),
      layer: overlapsBody ? 'back' : stem.layer,
      swayVel: stem.swayVel - 0.14, // subtle organic recoil away from new letter
    };
  });
}
