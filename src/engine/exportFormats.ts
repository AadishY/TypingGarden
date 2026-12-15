import {
  type GardenLetter,
  type GardenSettings,
  type StampedFlower,
  clamp,
  evalCubicBezier,
} from './gardenLogic';
import {
  type SafeInsets,
  computeGardenLayout,
} from './glyphSampler';
import { type FontFamilyId } from './palettes';
import { computeStemGeometry } from './canvasRenderer';

export type ExportFormatId =
  | 'canvas'
  | '1:1'
  | '4:5'
  | '9:16'
  | '16:9'
  | '3:2'
  | '4:3'
  | '21:9';

export interface ExportFormatPreset {
  id: ExportFormatId;
  label: string;
  subtitle: string;
  aspectW: number;
  aspectH: number;
  exportW: number;
  exportH: number;
}

export const EXPORT_FORMAT_PRESETS: readonly ExportFormatPreset[] = [
  {
    id: 'canvas',
    label: 'Current',
    subtitle: 'Live view',
    aspectW: 16,
    aspectH: 10,
    exportW: 0,
    exportH: 0,
  },
  {
    id: '1:1',
    label: '1:1',
    subtitle: 'Square',
    aspectW: 1,
    aspectH: 1,
    exportW: 1440,
    exportH: 1440,
  },
  {
    id: '4:5',
    label: '4:5',
    subtitle: 'Portrait',
    aspectW: 4,
    aspectH: 5,
    exportW: 1200,
    exportH: 1500,
  },
  {
    id: '9:16',
    label: '9:16',
    subtitle: 'Story / Reel',
    aspectW: 9,
    aspectH: 16,
    exportW: 1080,
    exportH: 1920,
  },
  {
    id: '16:9',
    label: '16:9',
    subtitle: 'Widescreen',
    aspectW: 16,
    aspectH: 9,
    exportW: 1920,
    exportH: 1080,
  },
  {
    id: '3:2',
    label: '3:2',
    subtitle: 'Editorial',
    aspectW: 3,
    aspectH: 2,
    exportW: 1800,
    exportH: 1200,
  },
  {
    id: '4:3',
    label: '4:3',
    subtitle: 'Classic',
    aspectW: 4,
    aspectH: 3,
    exportW: 1600,
    exportH: 1200,
  },
  {
    id: '21:9',
    label: '21:9',
    subtitle: 'Cinema',
    aspectW: 21,
    aspectH: 9,
    exportW: 2100,
    exportH: 900,
  },
] as const;

export interface ResolvedExportDimensions {
  id: ExportFormatId;
  label: string;
  fileSlug: string;
  width: number;
  height: number;
  /** Safe typographic insets tuned for this aspect ratio */
  safeInsets: SafeInsets;
  /** High-DPI pixel multiplier for PNG rasterization */
  pixelRatio: number;
}

export function getExportFormatPreset(id: ExportFormatId): ExportFormatPreset {
  return EXPORT_FORMAT_PRESETS.find((p) => p.id === id) ?? EXPORT_FORMAT_PRESETS[0];
}

export function resolveExportDimensions(
  formatId: ExportFormatId,
  canvasW: number,
  canvasH: number
): ResolvedExportDimensions {
  const safeW = Math.max(320, Math.round(canvasW || 1280));
  const safeH = Math.max(320, Math.round(canvasH || 800));

  if (formatId === 'canvas') {
    const aspect = safeW / safeH;
    const isPortrait = aspect < 0.85;
    return {
      id: 'canvas',
      label: `${safeW} × ${safeH}`,
      fileSlug: 'canvas',
      width: safeW,
      height: safeH,
      safeInsets: {
        top: Math.round(safeH * (isPortrait ? 0.13 : 0.14)),
        bottom: Math.round(safeH * (isPortrait ? 0.13 : 0.14)),
        horizontal: Math.round(safeW * (isPortrait ? 0.10 : 0.095)),
      },
      pixelRatio: 2,
    };
  }

  const preset = getExportFormatPreset(formatId);
  const w = preset.exportW;
  const h = preset.exportH;
  const aspect = w / h;

  let horizFrac = 0.115;
  let vertFrac = 0.13;
  if (aspect <= 0.65) {
    // 9:16 vertical story: clean side breathing room + generous top/bottom gallery space
    horizFrac = 0.115;
    vertFrac = 0.135;
  } else if (aspect < 0.92) {
    // 4:5 portrait
    horizFrac = 0.11;
    vertFrac = 0.13;
  } else if (aspect >= 2.0) {
    // 21:9 cinema banner
    horizFrac = 0.085;
    vertFrac = 0.16;
  } else if (aspect >= 1.55) {
    // 16:9 widescreen
    horizFrac = 0.095;
    vertFrac = 0.14;
  }

  return {
    id: preset.id,
    label: `${w} × ${h}`,
    fileSlug: preset.id.replace(':', 'x'),
    width: w,
    height: h,
    safeInsets: {
      top: Math.round(h * vertFrac),
      bottom: Math.round(h * vertFrac),
      horizontal: Math.round(w * horizFrac),
    },
    // Presets are already high-resolution (1080–2100px), so 1x rasterization is crisp and memory-lean on mobile
    pixelRatio: 1,
  };
}

function cloneLettersForExport(letters: GardenLetter[]): GardenLetter[] {
  const cloned: GardenLetter[] = [];
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (l.status !== 'active') continue;
    cloned.push({
      ...l,
      layoutInitialized: false,
      recoilX: 0,
      recoilY: 0,
      recoilVx: 0,
      recoilVy: 0,
      stems: l.stems.map((s) => ({
        ...s,
        anchor: { ...s.anchor },
        leaves: s.leaves.map((lf) => ({ ...lf })),
        tendrils: s.tendrils.map((td) => ({ ...td })),
        buds: s.buds.map((bd) => ({ ...bd })),
        sideFlowers: s.sideFlowers ? s.sideFlowers.map((sf) => ({ ...sf })) : undefined,
        swayOffset: 0,
        swayVel: 0,
      })),
    });
  }
  return cloned;
}

export interface VisualBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Computes the complete visual envelope of all active letters, curved stems, leaves, and flowers
 * so exports can auto-fit & center the entire botanical composition inside any aspect ratio.
 */
export function computeVisualBounds(
  letters: GardenLetter[],
  fontSize: number,
  settings: GardenSettings,
  now: number
): VisualBounds {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const include = (x: number, y: number, pad = 0) => {
    if (x - pad < minX) minX = x - pad;
    if (x + pad > maxX) maxX = x + pad;
    if (y - pad < minY) minY = y - pad;
    if (y + pad > maxY) maxY = y + pad;
  };

  const stemGeoms = new Map<number, ReturnType<typeof computeStemGeometry>>();
  for (let li = 0; li < letters.length; li++) {
    const letter = letters[li];
    if (letter.status !== 'active' || letter.char === ' ') continue;
    const lw = Math.max(fontSize * 0.2, letter.width || fontSize * 0.55);
    include(letter.x, letter.y - fontSize * 0.82, 0);
    include(letter.x + lw, letter.y + fontSize * 0.16, 0);

    stemGeoms.clear();
    for (let si = 0; si < letter.stems.length; si++) {
      const stem = letter.stems[si];
      const geom = computeStemGeometry(
        letter,
        stem,
        fontSize,
        now,
        { ...settings, boil: false },
        null,
        undefined,
        stemGeoms
      );
      stemGeoms.set(stem.id, geom);
      if (geom.growth <= 0.04) continue;

      const sampleTs = [0.25, 0.5, 0.75, geom.growth];
      for (let k = 0; k < sampleTs.length; k++) {
        const t = Math.min(geom.growth, sampleTs[k]);
        const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, t);
        include(pt.x, pt.y, fontSize * 0.06);
      }

      if (stem.hasFlower && geom.bloomScale > 0.05) {
        const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        const flowerPad = stem.flowerSize * fontSize * Math.max(0.8, geom.bloomScale) * 1.18;
        include(tip.x, tip.y, flowerPad);
      } else if (!stem.hasFlower) {
        const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, geom.growth);
        include(tip.x, tip.y, fontSize * 0.16);
      }

      if (stem.sideFlowers) {
        for (let sfi = 0; sfi < stem.sideFlowers.length; sfi++) {
          const sf = stem.sideFlowers[sfi];
          if (sf.t > geom.growth) continue;
          const pt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, sf.t);
          include(pt.x, pt.y, (sf.stalkLen + sf.size * 1.2) * fontSize);
        }
      }
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  }
  return { minX, maxX, minY, maxY };
}

export interface PreparedExportScene {
  width: number;
  height: number;
  pixelRatio: number;
  fileSlug: string;
  fontSize: number;
  letters: GardenLetter[];
  stampedFlowers: StampedFlower[];
}

export interface PrepareExportSceneOptions {
  ctx: CanvasRenderingContext2D;
  letters: GardenLetter[];
  stampedFlowers: StampedFlower[];
  sourceWidth: number;
  sourceHeight: number;
  formatId: ExportFormatId;
  fontId: FontFamilyId;
  italic: boolean;
  settings: GardenSettings;
  now: number;
}

/**
 * Re-lays out the entire garden text, stems, flowers, and stamped blooms to cleanly fit
 * any chosen export aspect ratio (1:1, 4:5, 9:16, 16:9, 3:2, 4:3, 21:9, or current canvas)
 * without mutating the live interactive canvas state.
 */
export function prepareExportScene(opts: PrepareExportSceneOptions): PreparedExportScene {
  const {
    ctx,
    letters,
    stampedFlowers,
    sourceWidth,
    sourceHeight,
    formatId,
    fontId,
    italic,
    settings,
    now,
  } = opts;

  const dims = resolveExportDimensions(formatId, sourceWidth, sourceHeight);
  const cloned = cloneLettersForExport(letters);

  // Measure source active text bounding box so stamped flowers map accurately into the new ratio
  let srcMinX = Infinity;
  let srcMaxX = -Infinity;
  let srcMinY = Infinity;
  let srcMaxY = -Infinity;
  for (let i = 0; i < letters.length; i++) {
    const l = letters[i];
    if (l.status !== 'active' || l.char === ' ') continue;
    if (l.x < srcMinX) srcMinX = l.x;
    if (l.x + l.width > srcMaxX) srcMaxX = l.x + l.width;
    if (l.y < srcMinY) srcMinY = l.y;
    if (l.y > srcMaxY) srcMaxY = l.y;
  }

  // First layout pass with format-tuned safe margins
  const firstPass = computeGardenLayout(
    ctx,
    cloned,
    dims.width,
    dims.height,
    true,
    dims.safeInsets,
    undefined,
    fontId,
    italic
  );

  let finalFontSize = firstPass.fontSize;

  // Check full botanical visual envelope (including overhanging stems, watered branches, & flowers)
  // and gently refine scale + re-center if any bloom approaches the outer frame edge
  if (cloned.some((l) => l.char !== ' ')) {
    const vBounds = computeVisualBounds(cloned, finalFontSize, settings, now);
    const padX = dims.width * 0.06;
    const padY = dims.height * 0.06;
    const availW = Math.max(120, dims.width - padX * 2);
    const availH = Math.max(120, dims.height - padY * 2);
    const visualW = Math.max(1, vBounds.maxX - vBounds.minX);
    const visualH = Math.max(1, vBounds.maxY - vBounds.minY);

    const overflowScale = Math.min(1, availW / visualW, availH / visualH);
    if (overflowScale < 0.985) {
      // Scale typography & letter coordinates uniformly around the visual center to fit cleanly
      const safeScale = clamp(overflowScale * 0.97, 0.45, 0.985);
      const oldCx = (vBounds.minX + vBounds.maxX) * 0.5;
      const oldCy = (vBounds.minY + vBounds.maxY) * 0.5;
      const newCx = dims.width * 0.5;
      const newCy = dims.height * 0.5;

      finalFontSize = Math.max(22, finalFontSize * safeScale);
      for (let i = 0; i < cloned.length; i++) {
        const l = cloned[i];
        l.x = newCx + (l.x - oldCx) * safeScale;
        l.y = newCy + (l.y - oldCy) * safeScale;
        l.targetX = l.x;
        l.targetY = l.y;
        l.width *= safeScale;
      }
    } else {
      // Center the entire botanical composition (text + stems + blooms) optically inside the frame
      const visualCx = (vBounds.minX + vBounds.maxX) * 0.5;
      const visualCy = (vBounds.minY + vBounds.maxY) * 0.5;
      const shiftX = clamp((dims.width * 0.5 - visualCx) * 0.72, -dims.width * 0.08, dims.width * 0.08);
      const shiftY = clamp((dims.height * 0.5 - visualCy) * 0.72, -dims.height * 0.08, dims.height * 0.08);
      for (let i = 0; i < cloned.length; i++) {
        cloned[i].x += shiftX;
        cloned[i].y += shiftY;
        cloned[i].targetX = cloned[i].x;
        cloned[i].targetY = cloned[i].y;
      }
    }
  }

  // Proportionally map active stamped flowers into the target aspect ratio frame
  const mappedStamps: StampedFlower[] = [];
  const scaleRatio = Math.sqrt(
    (dims.width * dims.height) / Math.max(1, sourceWidth * sourceHeight)
  );
  const hasSrcCenter = Number.isFinite(srcMinX);
  const srcCx = hasSrcCenter ? (srcMinX + srcMaxX) * 0.5 : sourceWidth * 0.5;
  const srcCy = hasSrcCenter ? (srcMinY + srcMaxY) * 0.5 : sourceHeight * 0.5;

  for (let i = 0; i < stampedFlowers.length; i++) {
    const sf = stampedFlowers[i];
    if (sf.status !== 'active') continue;
    const relX = (sf.x - srcCx) / Math.max(1, sourceWidth);
    const relY = (sf.y - srcCy) / Math.max(1, sourceHeight);
    mappedStamps.push({
      ...sf,
      x: clamp(dims.width * 0.5 + relX * dims.width * 0.92, dims.width * 0.07, dims.width * 0.93),
      y: clamp(dims.height * 0.5 + relY * dims.height * 0.92, dims.height * 0.07, dims.height * 0.93),
      size: clamp(sf.size * clamp(scaleRatio, 0.75, 1.45), 11, 34),
    });
  }

  return {
    width: dims.width,
    height: dims.height,
    pixelRatio: dims.pixelRatio,
    fileSlug: dims.fileSlug,
    fontSize: finalFontSize,
    letters: cloned,
    stampedFlowers: mappedStamps,
  };
}
