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
 * mouse interactivity (cursor light, breeze attraction, click-to-summon butterfly, double-click
 * petite bloom) with NO sidebar, controls, or typing input so it drops straight into any website.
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
  const glow = Math.max(0, Math.min(1.4, opts.glow ?? 0.9));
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
  Type Garden Embed
  Drop this file into an <iframe> or paste the #tg-embed container + <script>
  straight into your hero section. Pure canvas + ambient glow + mouse interaction.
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
  const WILD = ['rose', 'sakura', 'doodle', 'doodle-daisy', 'doodle-tulip', 'tulip', 'poppy', 'cosmos', 'peony', 'camellia', 'lotus', 'dahlia'];

  const wrap = document.getElementById('tg-embed');
  const cv = document.getElementById('garden');
  const ctx = cv.getContext('2d');
  const auraA = document.getElementById('tg-aura-a');
  const auraB = document.getElementById('tg-aura-b');
  const auraC = document.getElementById('tg-aura-c');

  function hexRgb(hex) {
    const n = parseInt(hex.replace('#', ''), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }
  function rgba(hex, a) {
    const c = hexRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a.toFixed(3) + ')';
  }
  function mixHex(a, b, t) {
    const ca = hexRgb(a), cb = hexRgb(b);
    const r = Math.round(ca.r + (cb.r - ca.r) * t);
    const g = Math.round(ca.g + (cb.g - ca.g) * t);
    const bl = Math.round(ca.b + (cb.b - ca.b) * t);
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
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
  let letters = [], stamped = [], motes = [], butterflies = [], perches = [];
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
    const vineScale = CFG.vinesEnabled ? clamp(0.58 + CFG.vineLength * 0.42, 0.66, 1.52) : 0.78;
    const nonSpaceCount = chars.filter((c) => c !== ' ').length;
    const effDensity = CFG.density * clamp(1.06 - nonSpaceCount * 0.022, 0.52, 1.05);

    chars.forEach((ch, idx) => {
      const stems = [];
      if (ch !== ' ') {
        const r = rng(hash(ch + ':' + idx + ':' + CFG.text));
        const anchors = getAnchors(ch);
        const count = clamp(Math.round((2.0 + r() * 1.4) * effDensity), 1, 4);
        for (let i = 0; i < count; i++) {
          const modeRoll = (idx + i) % 4;
          let a = anchors[Math.floor(r() * anchors.length)];
          if (modeRoll === 0 || modeRoll === 1) {
            const lower = anchors.filter((pt) => pt.v > -0.25);
            if (lower.length) a = lower[Math.floor(r() * lower.length)];
          } else if (modeRoll === 2) {
            const upper = anchors.filter((pt) => pt.v < -0.45);
            if (upper.length) a = upper[Math.floor(r() * upper.length)];
          }
          const side = a.u < 0.5 ? -1 : 1;
          let rx, ry, c1x, c1y, c2x, c2y;
          if (modeRoll === 0) {
            // Bottom-wrap climbing vine
            const h = 0.62 + r() * 0.38;
            rx = -side * (0.22 + r() * 0.34);
            ry = -h;
            c1x = side * (0.56 + r() * 0.28);
            c1y = 0.24 + r() * 0.18;
            c2x = -side * (0.44 + r() * 0.26);
            c2y = -h * 0.58;
          } else if (modeRoll === 1) {
            // Under-baseline hanging bloom
            rx = side * (0.28 + r() * 0.42);
            ry = 0.28 + r() * 0.32;
            c1x = -side * (0.26 + r() * 0.20);
            c1y = ry * 1.28;
            c2x = rx * 1.08;
            c2y = ry * 1.1;
          } else if (modeRoll === 2) {
            // Sweeping upper arch
            rx = side * (0.24 + r() * 0.44);
            ry = -(0.46 + r() * 0.44);
            c1x = rx * 0.2 - side * (0.26 + r() * 0.22);
            c1y = ry * 0.42;
            c2x = rx * 0.85 + side * (0.24 + r() * 0.2);
            c2y = ry * 0.92;
          } else {
            // Lateral side flourish
            rx = side * (0.52 + r() * 0.36);
            ry = (r() - 0.52) * 0.42;
            c1x = rx * 0.36;
            c1y = ry * 0.3 + (r() < 0.5 ? -0.34 : 0.34);
            c2x = rx * 0.74;
            c2y = ry * 0.7 - (r() < 0.5 ? -0.28 : 0.28);
          }
          const variant = CFG.flowerStyle === 'wildflower' ? WILD[sid % WILD.length] : CFG.flowerStyle;
          stems.push({
            id: sid++,
            a,
            layer: i % 2 === 1 ? 'front' : 'back',
            rx: rx * vineScale, ry: ry * vineScale,
            c1x: c1x * vineScale, c1y: c1y * vineScale,
            c2x: c2x * vineScale, c2y: c2y * vineScale,
            delay: idx * 62 + i * 95,
            dur: 760 + r() * 340,
            flowerSize: 0.145 + r() * 0.085,
            rot: r() * Math.PI * 2,
            phase: r() * Math.PI * 2,
            seed: Math.floor(r() * 99999),
            variant,
            leaves: [
              { t: 0.34, side: 1, sz: 0.13 + r() * 0.05 },
              { t: 0.64, side: -1, sz: 0.11 + r() * 0.045 }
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
    if (CFG.glow > 0.04) drawGlow(0, 0, r * 2.2, PAL.flower, (isLight ? 0.14 : 0.28) * CFG.glow);
    const rr = rng(seed);
    const lw = Math.max(1.0, r * 0.064);

    if (variant === 'sakura') {
      for (let i = 0; i < 5; i++) {
        ctx.save(); ctx.rotate((i / 5) * Math.PI * 2);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.26, -r * 0.44, r * 0.88, -r * 0.54, r * 1.02, -r * 0.12);
        ctx.lineTo(r * 0.84, 0);
        ctx.lineTo(r * 1.02, r * 0.12);
        ctx.bezierCurveTo(r * 0.88, r * 0.54, r * 0.26, r * 0.44, 0, 0);
        ctx.closePath();
        ctx.fillStyle = mixHex(PAL.flower, '#FFF5F8', 0.34); ctx.fill();
        ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 0.85; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = PAL.flowerDeep; ctx.beginPath(); ctx.arc(0, 0, r * 0.17, 0, Math.PI * 2); ctx.fill();
      for (let k = 0; k < 10; k++) {
        const ka = (k / 10) * Math.PI * 2, kr = r * 0.30;
        ctx.fillStyle = PAL.line;
        ctx.beginPath(); ctx.arc(Math.cos(ka) * kr, Math.sin(ka) * kr, Math.max(1.0, r * 0.045), 0, Math.PI * 2); ctx.fill();
      }
      return;
    }

    if (variant === 'doodle') {
      ctx.beginPath();
      for (let i = 0; i <= 48; i++) {
        const th = (i / 48) * Math.PI * 2;
        const rad = r * (0.78 + 0.24 * Math.abs(Math.sin(th * 3)) + 0.05 * Math.sin(th * 3 + seed));
        if (i === 0) ctx.moveTo(Math.cos(th) * rad, Math.sin(th) * rad);
        else ctx.lineTo(Math.cos(th) * rad, Math.sin(th) * rad);
      }
      ctx.closePath();
      ctx.fillStyle = PAL.flower; ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const f = i / 32, th = f * 2.5 * Math.PI * 2, sr = r * 0.52 * f;
        if (i === 0) ctx.moveTo(0, 0); else ctx.lineTo(Math.cos(th) * sr, Math.sin(th) * sr);
      }
      ctx.stroke();
      return;
    }

    if (variant === 'tulip' || variant === 'doodle-tulip') {
      for (let s = -1; s <= 1; s++) {
        ctx.save(); ctx.rotate(s * 0.34);
        ctx.beginPath(); ctx.moveTo(0, r * 0.38);
        ctx.bezierCurveTo(-r * 0.52, -r * 0.14, -r * 0.40, -r * 0.96, 0, -r * 1.06);
        ctx.bezierCurveTo(r * 0.40, -r * 0.96, r * 0.52, -r * 0.14, 0, r * 0.38);
        ctx.fillStyle = s === 0 ? PAL.flower : mixHex(PAL.flower, PAL.flowerDeep, 0.24);
        ctx.fill(); ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.stroke();
        ctx.restore();
      }
      return;
    }

    if (variant === 'cosmos' || variant === 'doodle-daisy') {
      const petals = variant === 'doodle-daisy' ? 10 : 8;
      for (let i = 0; i < petals; i++) {
        ctx.save(); ctx.rotate((i / petals) * Math.PI * 2);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.bezierCurveTo(r * 0.38, -r * 0.28, r * 0.95, -r * 0.24, r * 1.05, 0);
        ctx.bezierCurveTo(r * 0.95, r * 0.24, r * 0.38, r * 0.28, 0, 0);
        ctx.fillStyle = PAL.flower; ctx.fill();
        ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 0.85; ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = PAL.line; ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2); ctx.fill();
      return;
    }

    const count = variant === 'peony' ? 8 : variant === 'dahlia' ? 12 : variant === 'lotus' ? 7 : variant === 'camellia' ? 7 : 6;
    for (let i = 0; i < count; i++) {
      ctx.save(); ctx.rotate((i / count) * Math.PI * 2 + (rr() - 0.5) * 0.08);
      ctx.beginPath(); ctx.moveTo(0, 0);
      const pw = variant === 'dahlia' ? 0.28 : 0.58;
      ctx.bezierCurveTo(r * 0.42, -r * pw, r * 1.04, -r * pw * 0.84, r, 0);
      ctx.bezierCurveTo(r * 1.04, r * pw * 0.84, r * 0.42, r * pw, 0, 0);
      ctx.fillStyle = i % 2 === 0 ? PAL.flower : mixHex(PAL.flower, PAL.flowerDeep, 0.16);
      ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = lw * 0.92; ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    for (let i = 0; i <= 30; i++) {
      const f = i / 30, th = f * 2.3 * Math.PI * 2, sr = r * 0.42 * f;
      if (i === 0) ctx.moveTo(0, 0); else ctx.lineTo(Math.cos(th) * sr, Math.sin(th) * sr);
    }
    ctx.strokeStyle = PAL.line; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  }

  function drawButterfly(b) {
    const flapF = 0.2 + Math.abs(Math.cos(b.flap)) * 0.8;
    const flapH = 0.22 + Math.abs(Math.cos(b.flap - 0.35)) * 0.78;
    const s = b.size;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    if (CFG.glow > 0.05) drawGlow(0, 0, s * 2.1, b.tint, 0.26 * CFG.glow);
    for (const side of [-1, 1]) {
      // Hindwing
      ctx.save(); ctx.scale(1, side * flapH);
      ctx.beginPath(); ctx.moveTo(-s * 0.06, 0);
      ctx.bezierCurveTo(-s * 0.34, -s * 0.74, -s * 0.96, -s * 0.56, -s * 0.92, -s * 0.22);
      ctx.bezierCurveTo(-s * 1.15, -s * 0.16, -s * 0.72, -s * 0.04, -s * 0.36, 0);
      ctx.closePath();
      ctx.fillStyle = mixHex(b.tint, PAL.flower, 0.25); ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = 0.8; ctx.stroke();
      ctx.restore();
      // Forewing
      ctx.save(); ctx.scale(1, side * flapF);
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.bezierCurveTo(s * 0.32, -s * 0.98, s * 1.24, -s * 0.88, s * 1.05, -s * 0.2);
      ctx.bezierCurveTo(s * 0.72, -s * 0.04, s * 0.28, 0, 0, 0);
      ctx.closePath();
      ctx.fillStyle = b.tint; ctx.fill();
      ctx.strokeStyle = PAL.line; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.restore();
    }
    ctx.strokeStyle = PAL.text; ctx.lineWidth = Math.max(1.2, s * 0.085); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.42, 0); ctx.lineTo(s * 0.44, 0); ctx.stroke();
    ctx.restore();
  }

  function spawnButterfly(cx, cy) {
    if (!perches.length) return;
    let best = perches[0], bestD = 1e9;
    perches.forEach((p) => { const d = Math.hypot(p.x - cx, p.y - cy); if (d < bestD) { bestD = d; best = p; } });
    const left = cx < W * 0.5;
    butterflies = butterflies.slice(-4);
    butterflies.push({
      x: left ? -40 : W + 40, y: clamp(cy, 70, H - 70),
      vx: left ? 2.4 : -2.4, vy: -0.4,
      tx: best.x, ty: best.y - best.r * 0.3,
      state: 'arrive', stateAt: performance.now(),
      flap: Math.random() * 6, size: clamp(fontSize * 0.125, 12, 20),
      tint: Math.random() < 0.5 ? PAL.line : PAL.flower, angle: left ? 0 : Math.PI
    });
  }

  function resize() {
    const rect = wrap.getBoundingClientRect();
    W = Math.max(1, rect.width); H = Math.max(1, rect.height);
    DPR = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    layout();
  }

  let prevNow = performance.now(), lastMote = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0.004, (now - prevNow) / 1000));
    prevNow = now;

    if (pointer) {
      if (!smoothPtr) smoothPtr = { x: pointer.x, y: pointer.y };
      else { smoothPtr.x += (pointer.x - smoothPtr.x) * 0.13; smoothPtr.y += (pointer.y - smoothPtr.y) * 0.13; }
    } else smoothPtr = null;

    ctx.clearRect(0, 0, W, H);
    if (smoothPtr && CFG.glow > 0.04) {
      drawGlow(smoothPtr.x, smoothPtr.y, Math.max(140, fontSize * 1.85), PAL.line, (isLight ? 0.12 : 0.2) * CFG.glow);
    }

    const backS = [], frontS = [], backF = [], frontF = [];
    perches = [];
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
          const rad = Math.max(220, fontSize * 2.4);
          if (d < rad && d > 1) {
            const pull = Math.pow(1 - d / rad, 1.75) * fontSize * 0.16;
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
        if (rawBloom > 0.02) {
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

    const paintStem = ({ s, p0, p1, p2, p3, grow }) => {
      const steps = 20;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const pt = bez(p0, p1, p2, p3, grow * (i / steps));
        if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = PAL.stem; ctx.lineWidth = Math.max(2.0, fontSize * 0.017); ctx.lineCap = 'round'; ctx.stroke();
      s.leaves.forEach((lf) => {
        if (grow < lf.t + 0.05) return;
        const pt = bez(p0, p1, p2, p3, lf.t), tan = bezTan(p0, p1, p2, p3, lf.t);
        const len = lf.sz * fontSize * easeFluidBloom(clamp((grow - lf.t) / 0.28, 0, 1));
        ctx.save(); ctx.translate(pt.x, pt.y); ctx.rotate(Math.atan2(tan.y, tan.x) + lf.side * 0.65);
        ctx.beginPath(); ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(len * 0.5, -len * 0.36, len, 0);
        ctx.quadraticCurveTo(len * 0.5, len * 0.36, 0, 0);
        ctx.fillStyle = PAL.stem; ctx.fill(); ctx.restore();
      });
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

    // Double-click petite blooms
    stamped.forEach((sf) => {
      const p = clamp((now - sf.at) / 440, 0, 1);
      const rad = sf.r * easeFluidBloom(p) * (1 + Math.sin(now * 0.002 + sf.seed) * 0.03);
      ctx.save(); ctx.translate(sf.x, sf.y); ctx.rotate(sf.rot + (1 - p) * -0.4);
      drawFlower(rad, sf.variant, sf.seed); ctx.restore();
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
    motes = motes.filter((m) => {
      m.life++; m.x += m.vx + Math.sin(m.life * 0.04 + m.ph) * 0.25; m.y += m.vy;
      const a = Math.sin((m.life / m.max) * Math.PI) * (isLight ? 0.42 : 0.72) * CFG.glow;
      drawGlow(m.x, m.y, m.r * 3.8, m.c, a * 0.45);
      ctx.fillStyle = rgba(m.c, a); ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 0.8, 0, Math.PI * 2); ctx.fill();
      return m.life < m.max;
    });

    // Butterflies
    butterflies = butterflies.filter((b) => {
      if (b.state === 'arrive') {
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy);
        if (d < 10) { b.state = 'perch'; b.stateAt = now; }
        else {
          const sp = clamp(d * 0.045, 1.2, 3.8);
          b.vx += ((dx / d) * sp - b.vx) * 0.1; b.vy += ((dy / d) * sp - b.vy) * 0.1;
          b.x += b.vx; b.y += b.vy; b.angle = Math.atan2(b.vy, b.vx);
        }
        b.flap += dt * 20;
      } else if (b.state === 'perch') {
        b.flap += dt * 3.6;
        if (now - b.stateAt > 6200) { b.state = 'leave'; b.tx = b.x < W * 0.5 ? -80 : W + 80; b.ty = -60; }
      } else {
        const dx = b.tx - b.x, dy = b.ty - b.y, d = Math.hypot(dx, dy) || 1;
        b.vx += ((dx / d) * 4.2 - b.vx) * 0.08; b.vy += ((dy / d) * 4.2 - b.vy) * 0.08;
        b.x += b.vx; b.y += b.vy; b.angle = Math.atan2(b.vy, b.vx); b.flap += dt * 22;
        if (b.x < -90 || b.x > W + 90 || b.y < -90) return false;
      }
      drawButterfly(b);
      return true;
    });
  }

  let clickTimer = 0;
  wrap.addEventListener('pointermove', (e) => {
    const r = wrap.getBoundingClientRect();
    pointer = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  wrap.addEventListener('pointerleave', () => { pointer = null; });
  wrap.addEventListener('click', (e) => {
    const r = wrap.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    clearTimeout(clickTimer);
    clickTimer = setTimeout(() => spawnButterfly(x, y), 220);
  });
  wrap.addEventListener('dblclick', (e) => {
    clearTimeout(clickTimer);
    const r = wrap.getBoundingClientRect();
    const variant = CFG.flowerStyle === 'wildflower' ? WILD[stamped.length % WILD.length] : CFG.flowerStyle;
    stamped.push({
      x: e.clientX - r.left, y: e.clientY - r.top,
      at: performance.now(), r: clamp(fontSize * 0.13, 11, 22),
      rot: Math.random() * 6.28, seed: Math.floor(Math.random() * 99999), variant
    });
    if (stamped.length > 24) stamped = stamped.slice(-24);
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
