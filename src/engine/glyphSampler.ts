import {
  type AnchorPoint,
  type GardenLetter,
  clamp,
  createRng,
  fallbackAnchorsForChar,
  hashString,
} from './gardenLogic';
import {
  type FontFamilyId,
  getCanvasFont,
} from './palettes';
import { splitSentenceIntoLines } from './speedTyping';

export const DISPLAY_FONT = '"Cormorant Garamond", Georgia, "Times New Roman", serif';

export class GlyphContourCache {
  private static readonly MAX_ENTRIES = 160;
  private cache = new Map<string, AnchorPoint[]>();
  private offscreen: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  clear(): void {
    this.cache.clear();
  }

  dispose(): void {
    this.cache.clear();
    if (this.offscreen) {
      this.offscreen.width = 0;
      this.offscreen.height = 0;
      this.offscreen = null;
    }
    this.ctx = null;
  }

  private setEntry(key: string, value: AnchorPoint[]): void {
    if (this.cache.size >= GlyphContourCache.MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, value);
  }

  getAnchors(
    char: string,
    fontId: FontFamilyId = 'cormorant',
    italic = false
  ): AnchorPoint[] {
    if (char === ' ') return [];
    const cacheKey = `${fontId}:${italic ? 1 : 0}:${char}`;
    const hit = this.cache.get(cacheKey);
    if (hit) {
      this.cache.delete(cacheKey);
      this.cache.set(cacheKey, hit);
      return hit;
    }

    if (typeof document === 'undefined') {
      const fb = fallbackAnchorsForChar(char);
      this.setEntry(cacheKey, fb);
      return fb;
    }

    if (!this.offscreen) {
      this.offscreen = document.createElement('canvas');
      this.offscreen.width = 160;
      this.offscreen.height = 160;
      this.ctx = this.offscreen.getContext('2d', { willReadFrequently: true });
    }

    const ctx = this.ctx;
    const cv = this.offscreen;
    if (!ctx || !cv) {
      return fallbackAnchorsForChar(char);
    }

    const size = 100;
    const baseline = 118;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.font = getCanvasFont(size, fontId, italic);
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#ffffff';
    const metrics = ctx.measureText(char);
    const glyphW = Math.max(16, metrics.width);
    const padX = Math.max(12, (cv.width - glyphW) * 0.5);
    ctx.fillText(char, padX, baseline);

    const img = ctx.getImageData(0, 0, cv.width, cv.height).data;
    const w = cv.width;
    const h = cv.height;
    const alphaAt = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= w || y >= h) return 0;
      return img[(y * w + x) * 4 + 3];
    };

    const edgePoints: AnchorPoint[] = [];
    const step = 2;
    for (let y = step; y < h - step; y += step) {
      for (let x = step; x < w - step; x += step) {
        if (alphaAt(x, y) < 128) continue;
        const left = alphaAt(x - step, y) < 128;
        const right = alphaAt(x + step, y) < 128;
        const up = alphaAt(x, y - step) < 128;
        const down = alphaAt(x, y + step) < 128;
        if (left || right || up || down) {
          let nx = (right ? 1 : 0) - (left ? 1 : 0);
          let ny = (down ? 1 : 0) - (up ? 1 : 0);
          const mag = Math.hypot(nx, ny) || 1;
          nx /= mag;
          ny /= mag;
          const u = (x - padX) / glyphW;
          const v = (y - baseline) / size;
          edgePoints.push({ u, v, nx, ny });
        }
      }
    }

    if (edgePoints.length < 4) {
      const fb = fallbackAnchorsForChar(char);
      this.setEntry(cacheKey, fb);
      return fb;
    }

    const rng = createRng(hashString(char) + 911);
    const sampled: AnchorPoint[] = [];
    const targetCount = Math.min(36, edgePoints.length);
    for (let i = 0; i < targetCount; i++) {
      const idx = Math.floor(((i + rng() * 0.7) / targetCount) * edgePoints.length);
      sampled.push(edgePoints[clamp(idx, 0, edgePoints.length - 1)]);
    }

    this.setEntry(cacheKey, sampled);
    return sampled;
  }
}

export interface SafeInsets {
  top: number;
  bottom: number;
  horizontal: number;
}

export interface LayoutResult {
  fontSize: number;
  lineHeight: number;
  wrapped: boolean;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

/**
 * Measure and lay out all letters responsively inside safe viewport margins so every
 * word and bloom stays completely visible without overlapping top/bottom glass controls.
 * When `speedTargetSentence` is provided, pre-wraps the entire sentence into balanced lines
 * so words start cleanly on the next line as soon as the previous line finishes — with zero
 * mid-typing line-jump or sudden font-size shrink.
 */
export function computeGardenLayout(
  ctx: CanvasRenderingContext2D,
  letters: GardenLetter[],
  width: number,
  height: number,
  isSquarePoster = false,
  safeInsets?: SafeInsets,
  speedTargetSentence?: string,
  fontId: FontFamilyId = 'cormorant',
  italic = false
): LayoutResult {
  const isNarrow = width < 640;
  const isTablet = !isNarrow && width < 1024;
  const insets: SafeInsets = safeInsets ?? (
    isSquarePoster
      ? { top: height * 0.14, bottom: height * 0.14, horizontal: width * 0.12 }
      : {
          top: isNarrow ? 76 : isTablet ? 88 : 96,
          bottom: isNarrow ? 164 : isTablet ? 124 : 112,
          horizontal: isNarrow ? 22 : isTablet ? Math.max(40, width * 0.075) : Math.max(56, width * 0.10),
        }
  );

  const usableW = Math.max(180, width - insets.horizontal * 2);
  const usableH = Math.max(160, height - insets.top - insets.bottom);
  const maxTextH = usableH * (isSquarePoster ? 0.64 : 0.68);

  // Pre-wrapped structured multi-line layout for Speed Typing mode with dynamic font scaling
  if (speedTargetSentence && speedTargetSentence.length > 0) {
    const maxCharsPerLine = isNarrow ? 17 : width < 1024 ? 22 : 26;
    const segments = splitSentenceIntoLines(speedTargetSentence, maxCharsPerLine);

    const measurePlanned = (fs: number, subset = segments) => {
      ctx.font = getCanvasFont(fs, fontId, italic);
      const charW = new Map<string, number>();
      const segWidths = subset.map((seg) => {
        let sum = 0;
        for (const ch of seg.text) {
          if (ch === ' ') {
            sum += fs * 0.30;
          } else {
            let cw = charW.get(ch);
            if (cw === undefined) {
              cw = Math.max(fs * 0.18, ctx.measureText(ch).width);
              charW.set(ch, cw);
            }
            sum += cw;
          }
        }
        return sum;
      });
      const widest = Math.max(0, ...segWidths);
      const lh = fs * 1.28;
      return { segWidths, widest, lh, totalH: subset.length * lh };
    };

    // Fit size for the complete target sentence (raised ceiling so full phrases stay bold)
    let fullSentenceSize = clamp(Math.min(usableW * 0.145, usableH * 0.27), 28, isNarrow ? 64 : 102);
    let plannedFull = measurePlanned(fullSentenceSize, segments);
    let guard = 0;
    while ((plannedFull.widest > usableW || plannedFull.totalH > maxTextH) && fullSentenceSize > 24 && guard < 30) {
      const sW = plannedFull.widest > usableW ? usableW / plannedFull.widest : 1;
      const sH = plannedFull.totalH > maxTextH ? maxTextH / plannedFull.totalH : 1;
      fullSentenceSize = Math.max(24, fullSentenceSize * Math.min(sW, sH) * 0.95);
      plannedFull = measurePlanned(fullSentenceSize, segments);
      guard++;
    }

    const activeLetters = letters.filter((l) => l.status === 'active');
    const activeLineCount = Math.max(
      1,
      segments.filter((s) => activeLetters.length > s.startCharIndex).length
    );

    // Start noticeably larger for early keystrokes and decrease smoothly as the user keeps typing
    const startMaxSize = clamp(
      Math.min(usableW * (isNarrow ? 0.24 : 0.19), usableH * 0.34),
      Math.max(48, fullSentenceSize),
      isNarrow ? 104 : 164
    );
    const typedNonSpace = activeLetters.filter((l) => l.char !== ' ').length;
    const totalChars = Math.max(8, speedTargetSentence.replace(/\s+/g, '').length);
    const shrinkProgress = clamp(Math.max(0, typedNonSpace - 1) / (totalChars * 0.86), 0, 1);
    let fontSize = startMaxSize - (startMaxSize - fullSentenceSize) * Math.pow(shrinkProgress, 0.82);

    const activeSegs = segments.slice(0, activeLineCount).map((seg) => {
      const typedLen = Math.max(0, Math.min(seg.text.length, activeLetters.length - seg.startCharIndex));
      return {
        ...seg,
        text: seg.text.slice(0, Math.max(1, typedLen)),
      };
    });
    let planned = measurePlanned(fontSize, activeSegs);
    let activeGuard = 0;
    while ((planned.widest > usableW || planned.totalH > maxTextH) && fontSize > fullSentenceSize && activeGuard < 24) {
      const sW = planned.widest > usableW ? usableW / planned.widest : 1;
      const sH = planned.totalH > maxTextH ? maxTextH / planned.totalH : 1;
      fontSize = Math.max(fullSentenceSize, fontSize * Math.min(sW, sH) * 0.95);
      planned = measurePlanned(fontSize, activeSegs);
      activeGuard++;
    }

    ctx.font = getCanvasFont(fontSize, fontId, italic);

    const activeTotalH = activeLineCount * planned.lh;
    const centerRegionY = insets.top + usableH * 0.52;
    const startY = centerRegionY - activeTotalH * 0.5 + fontSize * 0.84;

    // Assign each active letter sequentially to its exact planned line segment
    const linesLetters: GardenLetter[][] = Array.from({ length: segments.length }, () => []);
    for (let i = 0; i < activeLetters.length; i++) {
      const segIdx = segments.findIndex((s) => i >= s.startCharIndex && i < s.endCharIndex);
      const targetLine = segIdx >= 0 ? segIdx : segments.length - 1;
      linesLetters[targetLine].push(activeLetters[i]);
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    linesLetters.forEach((line, lineIdx) => {
      if (line.length === 0) return;
      const widths = line.map((l) =>
        l.char === ' ' ? fontSize * 0.31 : Math.max(fontSize * 0.18, ctx.measureText(l.char).width)
      );
      let trimmedEnd = line.length;
      while (trimmedEnd > 0 && line[trimmedEnd - 1].char === ' ') trimmedEnd--;
      let lw = 0;
      for (let i = 0; i < trimmedEnd; i++) lw += widths[i];

      let cursorX = (width - lw) * 0.5;
      const baselineY = startY + lineIdx * planned.lh;

      for (let i = 0; i < line.length; i++) {
        const l = line[i];
        const w = widths[i];
        l.targetX = cursorX;
        l.targetY = baselineY;
        if (!l.layoutInitialized || isSquarePoster) {
          l.x = cursorX;
          l.y = baselineY;
          l.layoutInitialized = true;
        }
        l.width = w;
        if (l.char !== ' ') {
          minX = Math.min(minX, cursorX);
          maxX = Math.max(maxX, cursorX + w);
          minY = Math.min(minY, baselineY - fontSize * 0.78);
          maxY = Math.max(maxY, baselineY + fontSize * 0.12);
        }
        cursorX += w;
      }
    });

    if (!isFinite(minX)) {
      minX = width / 2;
      maxX = width / 2;
      minY = height / 2;
      maxY = height / 2;
    }

    return {
      fontSize,
      lineHeight: planned.lh,
      wrapped: activeLineCount > 1,
      bounds: { minX, maxX, minY, maxY },
    };
  }

  const activeLetters = letters.filter((l) => l.status === 'active');
  if (activeLetters.length === 0) {
    const defaultSize = clamp(Math.min(usableW * 0.25, usableH * 0.42), 54, 240);
    return {
      fontSize: defaultSize,
      lineHeight: defaultSize * 1.2,
      wrapped: false,
      bounds: { minX: width / 2, maxX: width / 2, minY: height / 2, maxY: height / 2 },
    };
  }

  const tokens: GardenLetter[][] = [];
  let current: GardenLetter[] = [];
  for (const letter of activeLetters) {
    if (letter.char === ' ') {
      if (current.length > 0) {
        tokens.push(current);
        current = [];
      }
      tokens.push([letter]);
    } else {
      current.push(letter);
    }
  }
  if (current.length > 0) tokens.push(current);

  const measureAt = (fontSize: number) => {
    ctx.font = getCanvasFont(fontSize, fontId, italic);
    const charW = new Map<string, number>();
    const letterWidths = new Map<number, number>();
    for (const l of activeLetters) {
      if (l.char === ' ') {
        letterWidths.set(l.id, fontSize * 0.31);
      } else {
        let cw = charW.get(l.char);
        if (cw === undefined) {
          cw = Math.max(fontSize * 0.18, ctx.measureText(l.char).width);
          charW.set(l.char, cw);
        }
        letterWidths.set(l.id, cw);
      }
    }

    const lines: GardenLetter[][] = [[]];
    let lineW = 0;

    for (const token of tokens) {
      const tokenW = token.reduce((acc, l) => acc + (letterWidths.get(l.id) || 0), 0);
      const isSpaceToken = token.length === 1 && token[0].char === ' ';

      if (lines[lines.length - 1].length === 0 && isSpaceToken) {
        continue;
      }

      if (lines[lines.length - 1].length > 0 && !isSpaceToken && lineW + tokenW > usableW) {
        lines.push([...token]);
        lineW = tokenW;
      } else {
        lines[lines.length - 1].push(...token);
        lineW += tokenW;
      }
    }

    const lineWidths = lines.map((line) => {
      let end = line.length;
      while (end > 0 && line[end - 1].char === ' ') end--;
      let sum = 0;
      for (let i = 0; i < end; i++) {
        sum += letterWidths.get(line[i].id) || 0;
      }
      return sum;
    });

    const widestLine = Math.max(0, ...lineWidths);
    const lineHeight = fontSize * 1.24;
    const totalHeight = lines.length * lineHeight;

    return { lines, lineWidths, letterWidths, widestLine, totalHeight, lineHeight };
  };

  const nonSpaceCount = activeLetters.filter((l) => l.char !== ' ').length;
  const maxStartingSize = clamp(
    Math.min(
      usableW * (isSquarePoster ? 0.27 : isNarrow ? 0.34 : 0.25),
      usableH * (isSquarePoster ? 0.30 : 0.42)
    ),
    36,
    isSquarePoster ? 215 : isNarrow ? 176 : 254
  );
  // Smoothly taper down font size as the user keeps typing so longer words breathe naturally
  const dynamicTypingTaper = isSquarePoster
    ? clamp(1.0 - Math.max(0, nonSpaceCount - 4) * 0.015, 0.56, 1.0)
    : clamp(1.0 - Math.max(0, nonSpaceCount - 2) * 0.022, 0.42, 1.0);

  let fontSize = Math.max(26, maxStartingSize * dynamicTypingTaper);

  let layout = measureAt(fontSize);
  let guard = 0;
  while (
    (layout.widestLine > usableW || layout.totalHeight > maxTextH) &&
    fontSize > 24 &&
    guard < 34
  ) {
    const scaleW = layout.widestLine > usableW ? usableW / layout.widestLine : 1;
    const scaleH = layout.totalHeight > maxTextH ? maxTextH / layout.totalHeight : 1;
    fontSize = Math.max(24, fontSize * Math.min(scaleW, scaleH) * 0.95);
    layout = measureAt(fontSize);
    guard++;
  }

  const totalTextHeight = layout.lines.length * layout.lineHeight;
  const centerRegionY = insets.top + usableH * 0.54;
  const startY = centerRegionY - totalTextHeight * 0.5 + fontSize * 0.84;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  layout.lines.forEach((line, lineIdx) => {
    const lw = layout.lineWidths[lineIdx];
    let cursorX = (width - lw) * 0.5;
    const baselineY = startY + lineIdx * layout.lineHeight;

    for (const letter of line) {
      const w = layout.letterWidths.get(letter.id) || fontSize * 0.3;
      letter.targetX = cursorX;
      letter.targetY = baselineY;
      if (!letter.layoutInitialized || isSquarePoster) {
        letter.x = cursorX;
        letter.y = baselineY;
        letter.layoutInitialized = true;
      }
      letter.width = w;
      if (letter.char !== ' ') {
        minX = Math.min(minX, cursorX);
        maxX = Math.max(maxX, cursorX + w);
        minY = Math.min(minY, baselineY - fontSize * 0.78);
        maxY = Math.max(maxY, baselineY + fontSize * 0.12);
      }
      cursorX += w;
    }
  });

  if (!isFinite(minX)) {
    minX = width / 2;
    maxX = width / 2;
    minY = height / 2;
    maxY = height / 2;
  }

  return {
    fontSize,
    lineHeight: layout.lineHeight,
    wrapped: layout.lines.length > 1,
    bounds: { minX, maxX, minY, maxY },
  };
}
