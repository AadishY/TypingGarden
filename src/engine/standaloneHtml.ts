import {
  PALETTES,
  getFontOption,
  type FlowerStyle,
  type FontFamilyId,
  type TextRenderStyle,
} from './palettes';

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
}

/**
 * Builds a clean, zero-chrome, single-file embeddable HTML widget of the user's current
 * Type Garden composition: exact text, flowers, climbing vines, mixed ambient glow, and
 * smooth mouse interactivity (cursor ambient light orb, stem breeze attraction, shimmer spores)
 * with NO sidebar, NO writing inputs, and NO below text so it drops straight into any website.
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
  const fontId: FontFamilyId = opts.fontId ?? 'playfair';
  const fontOpt = getFontOption(fontId);
  const textStyle: TextRenderStyle = opts.textStyle ?? 'solid';
  const italic = Boolean(opts.italic);
  const glow = Math.max(0, Math.min(1.4, opts.glow ?? 0.6));
  const density = Math.max(0.5, Math.min(1.5, opts.density ?? 1.0));
  const vinesEnabled = opts.vinesEnabled ?? true;
  const vineLength = Math.max(0.35, Math.min(2.2, opts.vineLength ?? 1.05));
  const rawText = (opts.text ?? 'in bloom').trim() || 'in bloom';

  const safeTitle = rawText
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .slice(0, 48);

  const configJson = JSON.stringify({
    text: rawText.slice(0, 80),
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
  }).replace(/</g, '\\u003c');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${safeTitle} — Type Garden Embed</title>
<!--
  Type Garden Embed — Pure Text + Flowers + Glow + Mouse Interaction
  Zero UI chrome, zero text inputs. Embed directly via <iframe src="..."> or drop
  the #tg-embed markup + <script> straight into your landing hero.
-->
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=${fontOpt.googleSpec}&display=swap" rel="stylesheet" />
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0; padding: 0; width: 100%; height: 100%;
    overflow: hidden; background: ${palette.bg};
    -webkit-user-select: none; user-select: none;
  }
  #tg-embed {
    position: relative; width: 100%; height: 100%;
    overflow: hidden; background: ${palette.bg};
  }
  .tg-aura {
    position: absolute; border-radius: 999px; pointer-events: none;
    will-change: transform;
  }
  #tg-aura-a {
    width: 66vw; height: 66vw; top: -22vw; left: -14vw;
    animation: tgDriftA 18s ease-in-out infinite;
  }
  #tg-aura-b {
    width: 64vw; height: 64vw; bottom: -22vw; right: -14vw;
    animation: tgDriftB 22s ease-in-out infinite;
  }
  #tg-aura-c {
    width: 58vw; height: 50vw; top: 20%; left: 22%;
    animation: tgDriftC 25s ease-in-out infinite;
  }
  @keyframes tgDriftA {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
    50% { transform: translate3d(6%, 5%, 0) scale(1.1); }
  }
  @keyframes tgDriftB {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1.04); }
    50% { transform: translate3d(-6%, -5%, 0) scale(0.95); }
  }
  @keyframes tgDriftC {
    0%, 100% { transform: translate3d(0, 0, 0) scale(1); }
    50% { transform: translate3d(4%, -4%, 0) scale(1.07); }
  }
  canvas#garden {
    position: absolute; inset: 0; width: 100%; height: 100%; display: block;
  }
</style>
</head>
<body>
<div id="tg-embed">
  <div id="tg-aura-a" class="tg-aura"></div>
  <div id="tg-aura-b" class="tg-aura"></div>
  <div id="tg-aura-c" class="tg-aura"></div>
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
  const auraA = document.getElementById('tg-aura-a');
  const auraB = document.getElementById('tg-aura-b');
  const auraC = document.getElementById('tg-aura-c');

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

  // Mixed chromatic ambient lighting
  const blendMode = isLight ? 'multiply' : 'screen';
  const gScale = CFG.glow;
  const bridge = mixHex(PAL.flower, PAL.stem, 0.5);
  auraA.style.mixBlendMode = blendMode;
  auraB.style.mixBlendMode = blendMode;
  auraC.style.mixBlendMode = blendMode;
  auraA.style.background = 'radial-gradient(circle, ' + rgba(PAL.flower, (isLight ? 0.14 : 0.28) * gScale) + ' 0%, ' + rgba(bridge, (isLight ? 0.06 : 0.12) * gScale) + ' 42%, transparent 74%)';
  auraB.style.background = 'radial-gradient(circle, ' + rgba(PAL.stem, (isLight ? 0.12 : 0.26) * gScale) + ' 0%, ' + rgba(bridge, (isLight ? 0.05 : 0.10) * gScale) + ' 44%, transparent 74%)';
  auraC.style.background = 'radial-gradient(ellipse, ' + rgba(PAL.line, (isLight ? 0.08 : 0.14) * gScale) + ' 0%, transparent 70%)';

  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const easeOutQuart = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
  const easeOutQuint = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 5);
  const easeFluidBloom = (t) => {
    const c = clamp(t, 0, 1);
    return easeOutQuint(c) + Math.sin(c * Math.PI) * 0.055 * (1 - c);
  };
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

  let W = 800, H = 500, DPR = Math.min(2, window.devicePixelRatio || 1), fontSize = 128;
  let letters = [], motes = [], perches = [];
  let pointer = null, smoothPtr = null, startAt = performance.now();
  const anchorCache = new Map();

  function getAnchors(ch) {
    if (anchorCache.has(ch)) return anchorCache.get(ch);
    const oc = document.createElement('canvas'); oc.width = 200; oc.height = 200;
    const g = oc.getContext('2d');
    g.font = canvasFont(130); g.fillStyle = '#fff';
    const mw = Math.max(24, g.measureText(ch).width);
    const px = (200 - mw) * 0.5, base = 152;
    g.fillText(ch, px, base);
    const data = g.getImageData(0, 0, 200, 200).data;
    const at = (x, y) => (x < 0 || y < 0 || x >= 200 || y >= 200) ? 0 : data[(y * 200 + x) * 4 + 3];
    const pts = [];
    for (let y = 3; y < 197; y += 3) {
      for (let x = 3; x < 197; x += 3) {
        if (at(x, y) < 128) continue;
        if (at(x-3,y)<128 || at(x+3,y)<128 || at(x,y-3)<128 || at(x,y+3)<128) {
          pts.push({ u: (x - px) / mw, v: (y - base) / 130 });
        }
      }
    }
    const out = pts.length ? pts : [{ u: 0.5, v: -0.6 }, { u: 0.25, v: -0.1 }, { u: 0.75, v: -0.1 }];
    anchorCache.set(ch, out);
    return out;
  }

  function buildGarden() {
    letters = [];
    const chars = CFG.text.split('');
    let sid = 1;
    const vineScale = CFG.vinesEnabled ? clamp(0.56 + CFG.vineLength * 0.40, 0.64, 1.38) : 0.78;
    const nonSpaceCount = chars.filter((c) => c !== ' ').length;
    const effDensity = CFG.density * clamp(1.06 - nonSpaceCount * 0.022, 0.50, 1.04);

    chars.forEach((ch, idx) => {
      const stems = [];
      if (ch !== ' ') {
        const r = rng(hash(ch + ':' + idx + ':' + CFG.text));
        const anchors = getAnchors(ch);
        const count = clamp(Math.round((1.55 + r() * 1.15) * effDensity), 1, 3);
        for (let i = 0; i < count; i++) {
          const modeRoll = (idx + i) % 5;
          let a = anchors[Math.floor(r() * anchors.length)];
          if (modeRoll === 0 || modeRoll === 1) {
            const lower = anchors.filter((pt) => pt.v > -0.25);
            if (lower.length) a = lower[Math.floor(r() * lower.length)];
          } else if (modeRoll === 2 || modeRoll === 4) {
            const upper = anchors.filter((pt) => pt.v < -0.45);
            if (upper.length) a = upper[Math.floor(r() * upper.length)];
          }
          const side = a.u < 0.5 ? -1 : 1;
          let rx, ry, c1x, c1y, c2x, c2y;
          if (modeRoll === 0) {
            // Bottom-wrap climbing vine
            const h = 0.34 + r() * 0.22;
            rx = -side * (0.20 + r() * 0.20);
            ry = -h;
            c1x = side * (0.44 + r() * 0.16);
            c1y = 0.16 + r() * 0.10;
            c2x = -side * (0.38 + r() * 0.16);
            c2y = -h * 0.58;
          } else if (modeRoll === 1 && r() < 0.55) {
            // Gentle under-baseline hanging bloom
            rx = side * (0.20 + r() * 0.22);
            ry = 0.20 + r() * 0.18;
            c1x = -side * (0.20 + r() * 0.14);
            c1y = ry * 1.24;
            c2x = rx * 1.12;
            c2y = ry * 1.08;
          } else if (modeRoll === 3) {
            // Lateral side flourish
            rx = side * (0.30 + r() * 0.16);
            ry = (r() - 0.58) * 0.26;
            c1x = rx * 0.32;
            c1y = ry * 0.28 + (r() < 0.5 ? -0.24 : 0.24);
            c2x = rx * 0.78;
            c2y = ry * 0.74 - (r() < 0.5 ? -0.22 : 0.22);
          } else {
            // Sweeping upper arch crowning letters
            rx = side * (0.20 + r() * 0.24);
            ry = -(0.32 + r() * 0.20);
            c1x = rx * 0.22 - side * (0.22 + r() * 0.16);
            c1y = ry * 0.44;
            c2x = rx * 0.84 + side * (0.20 + r() * 0.16);
            c2y = ry * 0.90;
          }
          const variant = CFG.flowerStyle === 'wildflower' ? WILD[sid % WILD.length] : CFG.flowerStyle;
          const hasFlower = i === 0 ? true : r() < 0.72;
          stems.push({
            id: sid++,
            a,
            layer: i % 2 === 1 ? 'front' : 'back',
            rx: rx * vineScale, ry: ry * vineScale,
            c1x: c1x * vineScale, c1y: c1y * vineScale,
            c2x: c2x * vineScale, c2y: c2y * vineScale,
            delay: idx * 62 + i * 95,
            dur: 740 + r() * 300,
            hasFlower,
            flowerSize: 0.145 + r() * 0.075,
            rot: r() * Math.PI * 2,
            phase: r() * Math.PI * 2,
            seed: Math.floor(r() * 99999),
            variant,
            hasTendril: r() < 0.72,
            tendrilSide: r() < 0.5 ? -1 : 1,
            leaves: [
              { t: 0.34, side: 1, sz: 0.12 + r() * 0.045 },
              { t: 0.64, side: -1, sz: 0.10 + r() * 0.04 }
            ]
          });
        }
      }
      letters.push({ id: idx + 1, ch, stems, x: 0, y: 0, w: 0 });
    });
    layout();
  }

  function layout() {
    fontSize = clamp(Math.min(W * 0.15, H * 0.26), 36, 178);
    ctx.font = canvasFont(fontSize);
    let totalW = 0;
    letters.forEach((l) => { l.w = l.ch === ' ' ? fontSize * 0.28 : ctx.measureText(l.ch).width; totalW += l.w; });
    if (totalW > W * 0.8 && totalW > 0) {
      fontSize = Math.max(28, fontSize * ((W * 0.8) / totalW));
      ctx.font = canvasFont(fontSize);
      totalW = 0;
      letters.forEach((l) => { l.w = l.ch === ' ' ? fontSize * 0.28 : ctx.measureText(l.ch).width; totalW += l.w; });
    }
    let cx = (W - totalW) * 0.5, by = H * 0.5 + fontSize * 0.32;
    letters.forEach((l) => { l.x = cx; l.y = by; cx += l.w; });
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

  function drawFlower(r, variant, seed) {
    if (CFG.glow > 0.04) drawGlow(0, 0, r * 2.3, PAL.flower, (isLight ? 0.14 : 0.30) * CFG.glow);
    const rr = rng(seed);
    const lw = Math.max(0.95, r * 0.052);

    if (variant === 'sakura') {
      const petalSilk = mixHex(PAL.flower, '#FFF5F8', isLight ? 0.24 : 0.40);
      const eyeDeep = mixHex(PAL.flowerDeep, '#9F1239', 0.32);
      const antherGold = mixHex('#FBBF24', PAL.line, 0.32);
      for (let i = 0; i < 5; i++) {
        ctx.save(); ctx.rotate((i / 5) * Math.PI * 2 + (rr() - 0.5) * 0.06);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.26, -r * 0.44, r * 0.88, -r * 0.54, r * 1.02, -r * 0.12);
        ctx.lineTo(r * 0.84, 0);
        ctx.lineTo(r * 1.02, r * 0.12);
        ctx.bezierCurveTo(r * 0.88, r * 0.54, r * 0.26, r * 0.44, 0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? petalSilk : mixHex(petalSilk, PAL.flower, 0.38); ctx.fill();
        ctx.fillStyle = rgba(eyeDeep, 0.38);
        ctx.beginPath(); ctx.ellipse(r * 0.24, 0, r * 0.22, r * 0.16, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.84); ctx.lineWidth = lw * 0.88; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = eyeDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = rgba(PAL.line, 0.85); ctx.lineWidth = Math.max(0.6, r * 0.022);
      for (let k = 0; k < 12; k++) {
        const ka = (k / 12) * Math.PI * 2, kr = r * (0.28 + (k % 2) * 0.06);
        const kx = Math.cos(ka) * kr, ky = Math.sin(ka) * kr;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(kx, ky); ctx.stroke();
        ctx.fillStyle = antherGold;
        ctx.beginPath(); ctx.arc(kx, ky, Math.max(1.0, r * 0.036), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = PAL.line; ctx.beginPath(); ctx.arc(0, 0, Math.max(1.1, r * 0.055), 0, Math.PI * 2); ctx.fill();
      return;
    }

    if (variant === 'tulip') {
      const h = r * 1.36, w = r * 0.96, silkHi = mixHex(PAL.flower, PAL.line, 0.30);
      ctx.save(); ctx.rotate(Math.PI * 0.5);
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, h * 0.44);
        ctx.bezierCurveTo(s * w * 0.42, h * 0.10, s * w * 0.64, -h * 0.66, s * w * 0.24, -h);
        ctx.bezierCurveTo(s * w * 0.04, -h * 0.80, -s * w * 0.08, -h * 0.24, 0, h * 0.44);
        ctx.closePath();
        ctx.fillStyle = mixHex(PAL.flowerDeep, PAL.flower, 0.34); ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.78); ctx.lineWidth = lw * 0.86; ctx.stroke();
      }
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(0, h * 0.48);
        ctx.bezierCurveTo(s * w * 1.12, h * 0.34, s * w * 1.18, -h * 0.52, s * w * 0.50, -h * 0.92);
        ctx.bezierCurveTo(s * w * 0.22, -h * 0.68, s * w * 0.04, -h * 0.18, 0, h * 0.48);
        ctx.closePath();
        ctx.fillStyle = s === -1 ? PAL.flower : silkHi; ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.88); ctx.lineWidth = lw; ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(0, h * 0.52);
      ctx.bezierCurveTo(-w * 0.72, h * 0.28, -w * 0.60, -h * 0.56, 0, -h * 0.86);
      ctx.bezierCurveTo(w * 0.60, -h * 0.56, w * 0.72, h * 0.28, 0, h * 0.52);
      ctx.closePath(); ctx.fillStyle = PAL.flower; ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.stroke();
      ctx.fillStyle = PAL.stem;
      ctx.beginPath(); ctx.moveTo(-w * 0.36, h * 0.38); ctx.quadraticCurveTo(0, h * 0.70, w * 0.36, h * 0.38); ctx.quadraticCurveTo(0, h * 0.48, -w * 0.36, h * 0.38); ctx.fill();
      ctx.restore();
      return;
    }

    if (variant === 'poppy') {
      const blotch = mixHex(PAL.flowerDeep, '#140C10', 0.50);
      for (let i = 0; i < 5; i++) {
        ctx.save(); ctx.rotate((i / 5) * Math.PI * 2 + (rr() - 0.5) * 0.14);
        const pw = r * 0.76;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.24, -pw * 0.78, r * 0.74, -pw, r * 0.96, -pw * 0.38);
        ctx.quadraticCurveTo(r * 1.05, 0, r * 0.96, pw * 0.38);
        ctx.bezierCurveTo(r * 0.74, pw, r * 0.24, pw * 0.78, 0, 0);
        ctx.closePath();
        ctx.fillStyle = PAL.flower; ctx.fill();
        ctx.fillStyle = rgba(blotch, 0.48);
        ctx.beginPath(); ctx.ellipse(r * 0.26, 0, r * 0.18, pw * 0.26, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = rgba(PAL.line, 0.82); ctx.lineWidth = lw * 0.9; ctx.stroke();
        ctx.restore();
      }
      for (let s = 0; s < 12; s++) {
        const sa = (s / 12) * Math.PI * 2, sr = r * 0.30;
        ctx.fillStyle = PAL.line; ctx.beginPath(); ctx.arc(Math.cos(sa) * sr, Math.sin(sa) * sr, Math.max(0.9, r * 0.034), 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = PAL.stem; ctx.beginPath(); ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 0.75; ctx.stroke();
      return;
    }

    if (variant === 'lotus') {
      const porcelain = mixHex(PAL.flower, PAL.line, 0.38);
      const goldPod = mixHex('#F5C84B', PAL.line, 0.32);
      [[8, 1.12, 0.42, 0, PAL.flower], [8, 0.86, 0.40, Math.PI / 8, porcelain], [6, 0.60, 0.38, 0.22, mixHex(PAL.flower, '#FFFFFF', 0.45)]].forEach(([cnt, sc, pwF, rot, fill]) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc, pw = pr * pwF;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.24, -pw * 0.96, pr * 0.74, -pw * 0.80, pr * 1.04, 0);
          ctx.bezierCurveTo(pr * 0.74, pw * 0.80, pr * 0.24, pw * 0.96, 0, 0);
          ctx.closePath();
          ctx.fillStyle = fill; ctx.fill();
          ctx.strokeStyle = rgba(PAL.line, 0.86); ctx.lineWidth = lw * 0.82; ctx.stroke();
          ctx.restore();
        }
      });
      ctx.fillStyle = goldPod; ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.flowerDeep; ctx.lineWidth = lw * 0.7; ctx.stroke();
      return;
    }

    if (variant === 'dahlia') {
      const midTint = mixHex(PAL.flower, PAL.line, 0.22), innerTint = mixHex(PAL.flower, PAL.line, 0.40);
      [[15, 1.08, 0.24, 0, PAL.flower], [12, 0.82, 0.26, Math.PI / 12, midTint], [9, 0.56, 0.29, 0.28, innerTint]].forEach(([cnt, sc, pwF, rot, fill]) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc, pw = pr * pwF;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.30, -pw * 0.44, pr * 0.80, -pw * 1.15, pr, 0);
          ctx.bezierCurveTo(pr * 0.80, pw * 1.15, pr * 0.30, pw * 0.44, 0, 0);
          ctx.closePath();
          ctx.fillStyle = fill; ctx.fill();
          ctx.strokeStyle = rgba(PAL.line, 0.78); ctx.lineWidth = lw * 0.72; ctx.stroke();
          ctx.restore();
        }
      });
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
      return;
    }

    if (variant === 'cosmos' || variant === 'doodle-daisy') {
      const petals = variant === 'doodle-daisy' ? 10 : 8;
      const pwF = variant === 'doodle-daisy' ? 0.26 : 0.33;
      for (let i = 0; i < petals; i++) {
        const pr = r * (0.92 + rr() * 0.14), pw = pr * pwF;
        ctx.save(); ctx.rotate((i / petals) * Math.PI * 2 + (rr() - 0.5) * 0.14);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.32, -pw * 0.90, pr * 0.86, -pw * 0.96, pr, 0);
        ctx.bezierCurveTo(pr * 0.86, pw * 0.96, pr * 0.32, pw * 0.90, 0, 0);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? PAL.flower : mixHex(PAL.flower, PAL.line, 0.14); ctx.fill();
        ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 0.85; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.stroke();
      return;
    }

    if (variant === 'doodle') {
      const cnt = 5 + (seed % 2);
      for (let i = 0; i < cnt; i++) {
        ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + (rr() - 0.5) * 0.22);
        const pr = r * (0.86 + rr() * 0.20), pw = pr * 0.62;
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(pr * 0.34, -pw * 0.85, pr * 0.98, -pw * 0.72, pr, 0);
        ctx.bezierCurveTo(pr * 0.92, pw * 0.78, pr * 0.34, pw * 0.82, 0, 0);
        ctx.closePath();
        ctx.fillStyle = PAL.flower; ctx.fill();
        ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 0.9; ctx.stroke();
        ctx.restore();
      }
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 28; i++) {
        const f = i / 28, th = f * 2.2 * Math.PI * 2, sr = r * 0.38 * f;
        if (i === 0) ctx.moveTo(0, 0); else ctx.lineTo(Math.cos(th) * sr, Math.sin(th) * sr);
      }
      ctx.stroke();
      return;
    }

    if (variant === 'peony' || variant === 'camellia') {
      const blush = mixHex(PAL.flower, PAL.line, 0.30);
      [[7, 1.04, 0, PAL.flower], [7, 0.76, 0.42, blush], [6, 0.48, 0.20, PAL.flowerDeep]].forEach(([cnt, sc, rot, fill]) => {
        for (let i = 0; i < cnt; i++) {
          const pr = r * sc;
          ctx.save(); ctx.rotate((i / cnt) * Math.PI * 2 + rot);
          ctx.beginPath(); ctx.moveTo(0, 0);
          ctx.bezierCurveTo(pr * 0.40, -pr * 0.60, pr * 1.04, -pr * 0.48, pr, 0);
          ctx.bezierCurveTo(pr * 1.04, pr * 0.48, pr * 0.40, pr * 0.60, 0, 0);
          ctx.closePath();
          ctx.fillStyle = fill; ctx.fill();
          ctx.strokeStyle = rgba(PAL.line, 0.84); ctx.lineWidth = lw * 0.86; ctx.stroke();
          ctx.restore();
        }
      });
      ctx.fillStyle = mixHex('#F5C84B', PAL.line, 0.35);
      ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2); ctx.fill();
      return;
    }

    // Sculpted Rose
    for (let i = 0; i < 6; i++) {
      ctx.save(); ctx.rotate((i / 6) * Math.PI * 2 + (rr() - 0.5) * 0.12);
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(r * 0.44, -r * 0.60, r * 1.05, -r * 0.50, r, 0);
      ctx.bezierCurveTo(r * 1.05, r * 0.50, r * 0.44, r * 0.60, 0, 0);
      ctx.fillStyle = i % 2 === 0 ? PAL.flower : mixHex(PAL.flower, PAL.flowerDeep, 0.18);
      ctx.fill();
      ctx.strokeStyle = rgba(PAL.line, 0.86); ctx.lineWidth = lw * 0.9; ctx.stroke();
      ctx.restore();
    }
    ctx.fillStyle = rgba(PAL.flowerDeep, 0.26);
    ctx.beginPath(); ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath();
    for (let i = 0; i <= 32; i++) {
      const f = i / 32, th = f * 2.4 * Math.PI * 2, sr = r * 0.44 * f;
      if (i === 0) ctx.moveTo(0, 0); else ctx.lineTo(Math.cos(th) * sr, Math.sin(th) * sr);
    }
    ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    W = Math.max(1, rect.width); H = Math.max(1, rect.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout();
  }

  let prevNow = performance.now(), lastMote = 0, rafRunning = true;
  const backS = [], frontS = [], backF = [], frontF = [];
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
      drawGlow(smoothPtr.x, smoothPtr.y, Math.max(170, fontSize * 2.2), PAL.flower, (isLight ? 0.09 : 0.14) * CFG.glow);
      drawGlow(smoothPtr.x, smoothPtr.y, Math.max(120, fontSize * 1.55), PAL.line, (isLight ? 0.13 : 0.22) * CFG.glow);
    }

    backS.length = 0; frontS.length = 0; backF.length = 0; frontF.length = 0;
    perches.length = 0;
    const elapsed = now - startAt;

    letters.forEach((l) => {
      if (l.ch === ' ') return;
      l.stems.forEach((s) => {
        const grow = easeOutQuart((elapsed - s.delay) / s.dur);
        if (grow <= 0.02) return;
        const bx = l.x + s.a.u * l.w, by = l.y + s.a.v * fontSize;
        const tSec = now * 0.001;
        let swX = (Math.sin(tSec * 1.1 - bx * 0.0025 + s.phase) + Math.sin(tSec * 0.62 + s.phase * 1.4) * 0.4) * fontSize * 0.026;
        let swY = Math.cos(tSec * 0.9 + s.phase) * fontSize * 0.012;
        if (smoothPtr) {
          const tx = bx + s.rx * fontSize, ty = by + s.ry * fontSize;
          const dx = smoothPtr.x - tx, dy = smoothPtr.y - ty, d = Math.hypot(dx, dy);
          const rad = Math.max(240, fontSize * 2.6);
          if (d < rad && d > 1) {
            const pull = Math.pow(1 - d / rad, 1.72) * fontSize * 0.18;
            swX += (dx / d) * pull; swY += (dy / d) * pull * 0.72;
          }
        }
        const p0 = { x: bx, y: by };
        const p1 = { x: bx + s.c1x * fontSize + swX * 0.36, y: by + s.c1y * fontSize + swY * 0.36 };
        const p2 = { x: bx + s.c2x * fontSize + swX * 0.78, y: by + s.c2y * fontSize + swY * 0.78 };
        const p3 = { x: bx + s.rx * fontSize + swX, y: by + s.ry * fontSize + swY };
        const item = { s, p0, p1, p2, p3, grow };
        (s.layer === 'front' ? frontS : backS).push(item);

        const rawBloom = clamp((grow - 0.52) / 0.48, 0, 1);
        if (s.hasFlower && rawBloom > 0.02) {
          const tip = bez(p0, p1, p2, p3, grow);
          const tan = bezTan(p0, p1, p2, p3, grow);
          const bScale = easeFluidBloom(rawBloom);
          const breath = 1 + Math.sin(tSec * 2.1 + s.phase) * 0.024;
          const radius = s.flowerSize * fontSize * bScale * breath;
          const twist = (1 - rawBloom) * (1 - rawBloom) * -0.45;
          const fItem = { tip, ang: Math.atan2(tan.y, tan.x) + s.rot + twist, r: radius, variant: s.variant, seed: s.seed };
          (s.layer === 'front' ? frontF : backF).push(fItem);
          if (rawBloom > 0.72) perches.push({ x: tip.x, y: tip.y, r: radius });
        }
      });
    });

    const paintEmbedLeaf = (x, y, ang, len, variant) => {
      const wf = variant === 'tulip' ? 0.24 : 0.38;
      const lf = variant === 'tulip' ? len * 1.28 : len;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(lf * 0.5, -lf * wf, lf, 0);
      ctx.quadraticCurveTo(lf * 0.5, lf * wf, 0, 0);
      ctx.fillStyle = PAL.stem; ctx.fill();
      if (CFG.vinesEnabled) {
        ctx.beginPath(); ctx.moveTo(lf * 0.08, 0); ctx.lineTo(lf * 0.86, 0);
        ctx.strokeStyle = rgba(PAL.vein, 0.78); ctx.lineWidth = Math.max(0.8, lf * 0.052); ctx.lineCap = 'round'; ctx.stroke();
      }
      ctx.restore();
    };

    const paintStem = ({ s, p0, p1, p2, p3, grow }) => {
      const steps = 22;
      const stemW = Math.max(2.0, fontSize * 0.017);
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const pt = bez(p0, p1, p2, p3, grow * (i / steps));
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = PAL.stem; ctx.lineWidth = stemW; ctx.lineCap = 'round'; ctx.stroke();

      // Curved rose thorns on rose / doodle stems
      if (s.variant === 'rose' || s.variant === 'doodle') {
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

      if (CFG.vinesEnabled && s.hasTendril && grow > 0.56) {
        const tp = bez(p0, p1, p2, p3, 0.52), tt = bezTan(p0, p1, p2, p3, 0.52);
        const prog = clamp((grow - 0.52) / 0.34, 0, 1);
        const sz = fontSize * 0.12;
        ctx.save(); ctx.translate(tp.x, tp.y); ctx.rotate(Math.atan2(tt.y, tt.x) + s.tendrilSide * 0.72);
        ctx.beginPath();
        for (let k = 0; k <= Math.floor(20 * prog); k++) {
          const f = k / 20;
          const cs = clamp((f - 0.34) / 0.66, 0, 1);
          const sr = sz * 0.32 * (1 - cs * 0.68) * cs;
          const th = cs * cs * 2.1 * Math.PI * 2 * s.tendrilSide;
          const x = f * sz * 1.2 + (cs > 0 ? Math.cos(th) * sr : 0);
          const y = Math.sin(f * Math.PI) * sz * 0.2 * s.tendrilSide + (cs > 0 ? Math.sin(th) * sr : 0);
          if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(PAL.stem, 0.88); ctx.lineWidth = Math.max(1.1, fontSize * 0.009); ctx.stroke(); ctx.restore();
      }
      s.leaves.forEach((lf) => {
        if (grow < lf.t + 0.05) return;
        const pt = bez(p0, p1, p2, p3, lf.t), tan = bezTan(p0, p1, p2, p3, lf.t);
        const len = lf.sz * fontSize * easeFluidBloom(clamp((grow - lf.t) / 0.28, 0, 1));
        paintEmbedLeaf(pt.x, pt.y, Math.atan2(tan.y, tan.x) + lf.side * 0.65, len, s.variant);
      });
      if (!s.hasFlower && grow > 0.42) {
        const tip = bez(p0, p1, p2, p3, grow), tan = bezTan(p0, p1, p2, p3, grow);
        const ang = Math.atan2(tan.y, tan.x);
        const tLen = fontSize * 0.15 * easeFluidBloom(clamp((grow - 0.42) / 0.48, 0, 1));
        paintEmbedLeaf(tip.x, tip.y, ang - 0.46, tLen, s.variant);
        paintEmbedLeaf(tip.x, tip.y, ang + 0.50, tLen * 0.88, s.variant);
      }
    };
    const paintFl = (fl) => {
      ctx.save(); ctx.translate(fl.tip.x, fl.tip.y); ctx.rotate(fl.ang);
      drawFlower(fl.r, fl.variant, fl.seed); ctx.restore();
    };

    backS.forEach(paintStem); backF.forEach(paintFl);

    // Typography
    ctx.save();
    ctx.font = canvasFont(fontSize); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
    const sw = Math.max(1.4, fontSize * 0.02);
    letters.forEach((l) => {
      if (l.ch === ' ') return;
      if (CFG.textStyle === 'outline') {
        ctx.strokeStyle = PAL.text; ctx.lineWidth = sw; ctx.strokeText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'prism') {
        ctx.strokeStyle = rgba('#7CE8FF', 0.35); ctx.lineWidth = sw; ctx.strokeText(l.ch, l.x - 1.1, l.y - 0.5);
        ctx.strokeStyle = rgba(PAL.flower, 0.32); ctx.strokeText(l.ch, l.x + 1.1, l.y + 0.5);
        ctx.fillStyle = rgba('#FFFFFF', isLight ? 0.58 : 0.26); ctx.fillText(l.ch, l.x, l.y);
        ctx.strokeStyle = rgba('#FFFFFF', 0.88); ctx.lineWidth = sw * 0.82; ctx.strokeText(l.ch, l.x - 0.8, l.y - 0.8);
        ctx.strokeStyle = rgba(PAL.line, 0.55); ctx.strokeText(l.ch, l.x + 0.8, l.y + 0.8);
      } else if (CFG.textStyle === 'chrome') {
        const g = ctx.createLinearGradient(l.x, l.y - fontSize * 0.8, l.x, l.y + fontSize * 0.12);
        g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.45, '#334155'); g.addColorStop(0.54, '#FFFFFF'); g.addColorStop(1, PAL.line);
        ctx.fillStyle = g; ctx.fillText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'emboss') {
        ctx.fillStyle = rgba('#FFFFFF', isLight ? 0.85 : 0.32); ctx.fillText(l.ch, l.x - 1.8, l.y - 1.8);
        ctx.fillStyle = rgba('#000000', isLight ? 0.22 : 0.65); ctx.fillText(l.ch, l.x + 1.8, l.y + 1.8);
        ctx.fillStyle = mixHex(PAL.bg, PAL.text, 0.22); ctx.fillText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'glow') {
        ctx.strokeStyle = rgba(PAL.flower, 0.45); ctx.lineWidth = sw * 2.1; ctx.strokeText(l.ch, l.x, l.y);
        ctx.fillStyle = PAL.text; ctx.fillText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'duotone') {
        ctx.fillStyle = rgba(PAL.text, 0.16); ctx.fillText(l.ch, l.x, l.y);
        ctx.strokeStyle = PAL.text; ctx.lineWidth = sw * 0.9; ctx.strokeText(l.ch, l.x, l.y);
      } else if (CFG.textStyle === 'shadow') {
        const off = Math.max(2.5, fontSize * 0.032);
        ctx.fillStyle = rgba(PAL.stem, 0.42); ctx.fillText(l.ch, l.x + off, l.y + off * 0.85);
        ctx.fillStyle = PAL.text; ctx.fillText(l.ch, l.x, l.y);
      } else {
        ctx.fillStyle = PAL.text; ctx.fillText(l.ch, l.x, l.y);
      }
    });
    ctx.restore();

    frontS.forEach(paintStem); frontF.forEach(paintFl);

    // Floating bokeh pollen
    if (perches.length && CFG.glow > 0.08 && now - lastMote > 220 && motes.length < 24) {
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

  wrap.addEventListener('pointermove', (e) => {
    const r = wrap.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (pointer && CFG.glow > 0.06 && motes.length < 28 && Math.hypot(x - pointer.x, y - pointer.y) > 12 && Math.random() < 0.28) {
      motes.push({
        x: x + (Math.random() - 0.5) * 14, y: y + (Math.random() - 0.5) * 14,
        vx: (x - pointer.x) * 0.025, vy: -0.22 - Math.random() * 0.3,
        r: 1.1 + Math.random() * 1.2, ph: Math.random() * 6, life: 0, max: 60 + Math.random() * 40,
        c: Math.random() < 0.55 ? PAL.line : PAL.flower
      });
    }
    pointer = { x, y };
  });
  wrap.addEventListener('pointerleave', () => { pointer = null; });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !rafRunning) {
      rafRunning = true; prevNow = performance.now(); requestAnimationFrame(frame);
    }
  });

  window.addEventListener('resize', resize);
  const init = () => { resize(); buildGarden(); startAt = performance.now(); };
  if (document.fonts) {
    Promise.race([document.fonts.load(canvasFont(120)).catch(() => {}), new Promise((r) => setTimeout(r, 600))]).then(init);
  } else init();
  requestAnimationFrame(frame);
})();
</script>
</body>
</html>`;
}
