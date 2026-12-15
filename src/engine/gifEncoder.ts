import { hexToRgb, type GardenPalette } from './palettes';

const COLOR_SLOTS = 127;
const TRANSPARENT_IDX = 127;

/**
 * Build a 128-entry Global Color Table (127 rich botanical colors + index 127 reserved
 * as the frame-delta transparency index) seeded directly from the active GardenPalette.
 */
export function buildBotanicalGifPalette(palette: GardenPalette): Uint8Array {
  const table = new Uint8Array(128 * 3);
  const stops = [
    hexToRgb(palette.bg),
    hexToRgb(palette.text),
    hexToRgb(palette.flower),
    hexToRgb(palette.flowerDeep),
    hexToRgb(palette.stem),
    hexToRgb(palette.vein),
    hexToRgb(palette.line),
    { r: 255, g: 244, b: 214 }, // warm highlight/dewdrop
    { r: 255, g: 255, b: 255 }, // crisp specular highlight for Sakura/Chrome/Paper
  ];

  let idx = 0;
  const push = (r: number, g: number, b: number) => {
    if (idx >= COLOR_SLOTS) return;
    table[idx * 3] = Math.max(0, Math.min(255, Math.round(r)));
    table[idx * 3 + 1] = Math.max(0, Math.min(255, Math.round(g)));
    table[idx * 3 + 2] = Math.max(0, Math.min(255, Math.round(b)));
    idx++;
  };

  for (const c of stops) push(c.r, c.g, c.b);

  const pairs: Array<[number, number, number]> = [
    [0, 1, 14], // bg -> text (crisp font anti-aliasing)
    [0, 2, 14], // bg -> flower (smooth radial bloom glow)
    [0, 4, 12], // bg -> stem (soft ambient stem aura)
    [2, 3, 12], // flower -> flowerDeep (petal shading)
    [2, 6, 12], // flower -> line (petal highlights & veins)
    [2, 8, 8],  // flower -> specular white highlight (Sakura/Lotus silk sheen)
    [4, 5, 10], // stem -> vein (leaf shading)
    [4, 6, 10], // stem -> line (sap vein highlights)
    [0, 6, 10], // bg -> line (pollen & glow)
    [1, 2, 8],  // text -> flower
    [3, 0, 8],  // flowerDeep -> bg
  ];

  for (const [ai, bi, steps] of pairs) {
    const a = stops[ai];
    const b = stops[bi];
    for (let s = 1; s <= steps && idx < COLOR_SLOTS; s++) {
      const t = s / (steps + 1);
      push(a.r + (b.r - a.r) * t, a.g + (b.g - a.g) * t, a.b + (b.b - a.b) * t);
    }
  }

  while (idx < COLOR_SLOTS) {
    const t = idx / COLOR_SLOTS;
    push(t * 255, t * 255, t * 255);
  }

  return table;
}

/**
 * Quantize an RGBA pixel buffer against the 127-color RGB palette using a fast
 * 15-bit (5-5-5) RGB cache LUT.
 */
function quantizeFrame(
  rgbaPixels: Uint8ClampedArray,
  paletteRgb: Uint8Array,
  lutCache: Int16Array
): Uint8Array {
  const pixelCount = rgbaPixels.length >>> 2;
  const out = new Uint8Array(pixelCount);

  for (let i = 0; i < pixelCount; i++) {
    const o = i << 2;
    const r = rgbaPixels[o];
    const g = rgbaPixels[o + 1];
    const b = rgbaPixels[o + 2];
    const key = ((r & 0xf8) << 7) | ((g & 0xf8) << 2) | (b >> 3);
    let best = lutCache[key];
    if (best === -1) {
      let minD = 0x7fffffff;
      best = 0;
      for (let c = 0; c < COLOR_SLOTS; c++) {
        const co = c * 3;
        const dr = r - paletteRgb[co];
        const dg = g - paletteRgb[co + 1];
        const db = b - paletteRgb[co + 2];
        const d = dr * dr * 2 + dg * dg * 4 + db * db;
        if (d < minD) {
          minD = d;
          best = c;
          if (d === 0) break;
        }
      }
      lutCache[key] = best;
    }
    out[i] = best;
  }

  return out;
}

/** Standard GIF LZW encoder for 7-bit color indices (minCodeSize = 7) using typed byte buffers */
function lzwEncode(indices: Uint8Array, minCodeSize: number): Uint8Array {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxTableSize = 4096;

  const tableKeys = new Int32Array(8192);
  const tableVals = new Int16Array(8192);
  tableKeys.fill(-1);

  let outCap = Math.max(512, (indices.length >> 1) + 256);
  let outBuf = new Uint8Array(outCap);
  let outLen = 0;

  const ensureCap = (extra: number) => {
    if (outLen + extra <= outCap) return;
    while (outLen + extra > outCap) outCap <<= 1;
    const next = new Uint8Array(outCap);
    next.set(outBuf.subarray(0, outLen), 0);
    outBuf = next;
  };

  let bitBuf = 0;
  let bitCount = 0;
  const subBlock = new Uint8Array(255);
  let subLen = 0;

  const flushSubBlock = () => {
    if (subLen > 0) {
      ensureCap(subLen + 1);
      outBuf[outLen++] = subLen;
      outBuf.set(subBlock.subarray(0, subLen), outLen);
      outLen += subLen;
      subLen = 0;
    }
  };

  const emitCode = (code: number, codeSize: number) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      subBlock[subLen++] = bitBuf & 0xff;
      if (subLen === 255) flushSubBlock();
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;

  emitCode(clearCode, codeSize);
  if (indices.length === 0) {
    emitCode(eoiCode, codeSize);
    if (bitCount > 0) subBlock[subLen++] = bitBuf & 0xff;
    flushSubBlock();
    ensureCap(1);
    outBuf[outLen++] = 0;
    return outBuf.subarray(0, outLen);
  }

  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const suffix = indices[i];
    const key = (prefix << 8) | suffix;
    let slot = ((key * 2654435761) >>> 19) & 8191;
    let found = -1;

    while (tableKeys[slot] !== -1) {
      if (tableKeys[slot] === key) {
        found = tableVals[slot];
        break;
      }
      slot = (slot + 1) & 8191;
    }

    if (found !== -1) {
      prefix = found;
    } else {
      emitCode(prefix, codeSize);
      if (nextCode < maxTableSize) {
        tableKeys[slot] = key;
        tableVals[slot] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode, codeSize);
        tableKeys.fill(-1);
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = suffix;
    }
  }

  emitCode(prefix, codeSize);
  emitCode(eoiCode, codeSize);

  if (bitCount > 0) {
    subBlock[subLen++] = bitBuf & 0xff;
  }
  flushSubBlock();
  ensureCap(1);
  outBuf[outLen++] = 0;

  return outBuf.subarray(0, outLen);
}

/**
 * Compute tight bounding-box delta frame with transparency masking for unchanged pixels,
 * cutting GIF file sizes by 60–80% and eliminating decoder playback lag.
 */
function buildDeltaSubFrame(
  curr: Uint8Array,
  prev: Uint8Array,
  width: number,
  height: number
): { left: number; top: number; w: number; h: number; pixels: Uint8Array; useTransparency: boolean } {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      if (curr[idx] !== prev[idx]) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return {
      left: 0,
      top: 0,
      w: 1,
      h: 1,
      pixels: new Uint8Array([TRANSPARENT_IDX]),
      useTransparency: true,
    };
  }

  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const pixels = new Uint8Array(w * h);

  for (let y = 0; y < h; y++) {
    const srcRow = (minY + y) * width + minX;
    const dstRow = y * w;
    for (let x = 0; x < w; x++) {
      const c = curr[srcRow + x];
      pixels[dstRow + x] = c === prev[srcRow + x] ? TRANSPARENT_IDX : c;
    }
  }

  return { left: minX, top: minY, w, h, pixels, useTransparency: true };
}

export interface GifEncodeOptions {
  width: number;
  height: number;
  frames: Uint8ClampedArray[];
  delayMs: number;
  palette: GardenPalette;
}

/**
 * Encode an array of RGBA pixel buffers into a smooth, compact looping GIF89a binary
 * using frame-delta bounding boxes and transparent unchanged pixels.
 */
export function encodeAnimatedGif(opts: GifEncodeOptions): Uint8Array {
  const { width, height, frames, delayMs, palette } = opts;
  const paletteRgb = buildBotanicalGifPalette(palette);
  const lutCache = new Int16Array(32768);
  lutCache.fill(-1);

  const chunks: Uint8Array[] = [];
  const delayCs = Math.max(2, Math.round(delayMs / 10));

  // Header + Logical Screen Descriptor (128 colors => packed = 0xF6)
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0);
  header[6] = width & 0xff;
  header[7] = (width >> 8) & 0xff;
  header[8] = height & 0xff;
  header[9] = (height >> 8) & 0xff;
  header[10] = 0xf6;
  header[11] = 0;
  header[12] = 0;
  chunks.push(header);
  chunks.push(paletteRgb);

  // NETSCAPE2.0 Application Extension for infinite looping
  chunks.push(
    new Uint8Array([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
    ])
  );

  let prevIndexed: Uint8Array | null = null;

  for (let f = 0; f < frames.length; f++) {
    const indexed = quantizeFrame(frames[f], paletteRgb, lutCache);

    let left = 0;
    let top = 0;
    let frameW = width;
    let frameH = height;
    let payload = indexed;
    let useTrans = false;

    if (prevIndexed !== null) {
      const delta = buildDeltaSubFrame(indexed, prevIndexed, width, height);
      left = delta.left;
      top = delta.top;
      frameW = delta.w;
      frameH = delta.h;
      payload = delta.pixels;
      useTrans = delta.useTransparency;
    }

    prevIndexed = indexed;

    // Graphic Control Extension (dispose = 1 do-not-dispose, optional transparency flag)
    chunks.push(
      new Uint8Array([
        0x21, 0xf9, 0x04,
        useTrans ? 0x05 : 0x04,
        delayCs & 0xff,
        (delayCs >> 8) & 0xff,
        useTrans ? TRANSPARENT_IDX : 0x00,
        0x00,
      ])
    );

    // Image Descriptor
    chunks.push(
      new Uint8Array([
        0x2c,
        left & 0xff, (left >> 8) & 0xff,
        top & 0xff, (top >> 8) & 0xff,
        frameW & 0xff, (frameW >> 8) & 0xff,
        frameH & 0xff, (frameH >> 8) & 0xff,
        0x00,
      ])
    );

    chunks.push(new Uint8Array([7]));
    chunks.push(lzwEncode(payload, 7));
  }

  chunks.push(new Uint8Array([0x3b]));

  let totalLen = 0;
  for (const c of chunks) totalLen += c.length;
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}
