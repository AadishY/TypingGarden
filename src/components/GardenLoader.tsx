import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  DEFAULT_GARDEN_SETTINGS,
  type FallingPetal,
  type GardenSettings,
  type GardenState,
  type PerchPoint,
  type PollenMote,
  type WitherAshParticle,
  addLetterToGarden,
  clamp,
  createInitialGardenState,
  createTextWitherParticles,
  evalCubicBezier,
  pruneFinishedLetters,
  witherGardenCascade,
} from '../engine/gardenLogic';
import { GlyphContourCache } from '../engine/glyphSampler';
import { computeStemGeometry, renderGardenFrame } from '../engine/canvasRenderer';
import { type GardenPalette, getCanvasFont } from '../engine/palettes';

interface GardenLoaderProps {
  palette: GardenPalette;
  onSkip: () => void;
}

const LOADER_SETTINGS: GardenSettings = {
  ...DEFAULT_GARDEN_SETTINGS,
  flowerStyle: 'rose',
  fontId: 'cormorant',
  textStyle: 'solid',
  vinesEnabled: true,
  vineLength: 1.04,
  density: 0.62,
  glow: 0.58,
  recoil: 6,
  boil: false,
};

const LINE_ONE = 'Typing';
const LINE_TWO = 'Garden';

export function GardenLoader({ palette, onSkip }: GardenLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef(palette);
  paletteRef.current = palette;

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const contourCache = new GlyphContourCache();
    let state: GardenState = createInitialGardenState();
    let petals: FallingPetal[] = [];
    let motes: PollenMote[] = [];
    let witherAsh: WitherAshParticle[] = [];
    const perches: PerchPoint[] = [];

    let width = window.innerWidth;
    let height = window.innerHeight;
    let fontSize = 110;
    let cycleTimers: number[] = [];
    let cycleCount = 0;

    // Pre-computed exact staggered 2-line coordinates:
    // Line 1: "Typing" slightly left of center
    // Line 2: "Garden" below and shifted slightly to the right of "Typing"
    let slotPositions: Array<{ char: string; x: number; y: number; width: number }> = [];

    const computeStaggeredSlots = () => {
      const isNarrow = width < 640;
      fontSize = clamp(
        Math.min(width * (isNarrow ? 0.165 : 0.118), height * 0.20),
        46,
        142
      );
      ctx.font = getCanvasFont(fontSize, LOADER_SETTINGS.fontId, false);

      const measureLine = (word: string) => {
        const widths = word.split('').map((c) => Math.max(fontSize * 0.22, ctx.measureText(c).width));
        const total = widths.reduce((a, b) => a + b, 0);
        return { widths, total };
      };

      const m1 = measureLine(LINE_ONE);
      const m2 = measureLine(LINE_TWO);

      const rightShift = fontSize * (isNarrow ? 0.56 : 0.84);
      const groupWidth = Math.max(m1.total, rightShift + m2.total);
      const groupLeft = (width - groupWidth) * 0.5;
      const line1X = groupLeft;
      const line2X = groupLeft + rightShift;

      const lineGap = fontSize * 1.18;
      const centerY = height * 0.5;
      const line1Y = centerY - lineGap * 0.16;
      const line2Y = line1Y + lineGap;

      const nextSlots: Array<{ char: string; x: number; y: number; width: number }> = [];
      let cx = line1X;
      for (let i = 0; i < LINE_ONE.length; i++) {
        nextSlots.push({ char: LINE_ONE[i], x: cx, y: line1Y, width: m1.widths[i] });
        cx += m1.widths[i];
      }
      cx = line2X;
      for (let i = 0; i < LINE_TWO.length; i++) {
        nextSlots.push({ char: LINE_TWO[i], x: cx, y: line2Y, width: m2.widths[i] });
        cx += m2.widths[i];
      }

      slotPositions = nextSlots;

      // Keep any currently rendered letters aligned cleanly on resize
      state.letters.forEach((l, idx) => {
        const slot = slotPositions[idx];
        if (!slot) return;
        l.x = slot.x;
        l.y = slot.y;
        l.targetX = slot.x;
        l.targetY = slot.y;
        l.width = slot.width;
        l.layoutInitialized = true;
      });
    };

    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;

    const handleResize = () => {
      const vv = window.visualViewport;
      const nextW = Math.max(1, vv ? Math.round(vv.width) : window.innerWidth);
      const nextH = Math.max(1, vv ? Math.round(vv.height) : window.innerHeight);
      const dpr = nextW < 640 ? Math.min(1.5, window.devicePixelRatio || 1) : Math.min(2, window.devicePixelRatio || 1);
      if (nextW === lastW && nextH === lastH && dpr === lastDpr) return;
      lastW = nextW;
      lastH = nextH;
      lastDpr = dpr;
      width = nextW;
      height = nextH;
      cv.width = Math.round(width * dpr);
      cv.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      computeStaggeredSlots();
    };

    handleResize();
    window.addEventListener('resize', handleResize, { passive: true });

    const clearCycleTimers = () => {
      cycleTimers.forEach((id) => window.clearTimeout(id));
      cycleTimers = [];
    };

    const runCycle = () => {
      clearCycleTimers();
      cycleCount += 1;
      state = createInitialGardenState();
      const totalChars = LINE_ONE.length + LINE_TWO.length;

      // 1. Typing + Rose/Vine bloom phase ("Typing" then staggered right "Garden")
      for (let i = 0; i < totalChars; i++) {
        const isSecondLine = i >= LINE_ONE.length;
        const delay = isSecondLine ? 120 + i * 82 + 130 : 120 + i * 82;
        const tid = window.setTimeout(() => {
          const slot = slotPositions[i];
          if (!slot) return;
          const now = performance.now();
          const anchors = contourCache.getAnchors(slot.char, LOADER_SETTINGS.fontId, false);
          const res = addLetterToGarden(
            state,
            slot.char,
            anchors,
            now,
            LOADER_SETTINGS,
            cycleCount * 17 + i * 31
          );
          // Keep loader floral density airy (1-2 blooms/letter) & gracefully balanced around all sides
          if (res.added.stems.length > 2) {
            res.added.stems = res.added.stems.slice(0, 2);
          }
          // Guide stems around the 2-line silhouette so blooms appear below, beside, and above (never only on top)
          res.added.stems.forEach((st, si) => {
            const wantUnder =
              (isSecondLine && (i + si) % 2 === 0) ||
              (!isSecondLine && i <= 1 && si === 0);
            const wantSide = (!isSecondLine && i === 0) || (isSecondLine && i === totalChars - 1);
            if (wantUnder && st.reachY < 0.12) {
              const dir = st.reachX >= 0 ? 1 : -1;
              st.curveStyle = 'under-swag';
              st.anchor = { u: clamp(st.anchor.u, 0.18, 0.82), v: -0.04, nx: dir * 0.4, ny: 0.9 };
              st.reachX = dir * (0.28 + (si * 0.14));
              st.reachY = 0.34 + ((i % 3) * 0.08);
              st.ctrl1X = -dir * 0.22;
              st.ctrl1Y = st.reachY * 1.28;
              st.ctrl2X = st.reachX * 1.12;
              st.ctrl2Y = st.reachY * 1.06;
            } else if (wantSide && Math.abs(st.reachX) < 0.42) {
              const dir = isSecondLine ? 1 : -1;
              st.curveStyle = 'side-flourish';
              st.reachX = dir * 0.62;
              st.reachY = isSecondLine ? 0.14 : -0.18;
              st.ctrl1X = dir * 0.28;
              st.ctrl1Y = -0.32;
              st.ctrl2X = dir * 0.54;
              st.ctrl2Y = 0.28;
            }
          });
          res.added.x = slot.x;
          res.added.y = slot.y;
          res.added.targetX = slot.x;
          res.added.targetY = slot.y;
          res.added.width = slot.width;
          res.added.layoutInitialized = true;
          res.added.recoilX = 0;
          res.added.recoilY = -6;
          state = res.state;
        }, delay);
        cycleTimers.push(tid);
      }

      // 2. Smooth fluid withering phase after roses finish blooming
      const witherStartMs = 2850;
      const witherTid = window.setTimeout(() => {
        const now = performance.now();
        const pal = paletteRef.current;
        for (const letter of state.letters) {
          if (letter.status !== 'active') continue;
          for (const stem of letter.stems) {
            const geom = computeStemGeometry(letter, stem, fontSize, now, LOADER_SETTINGS, null);
            const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, Math.max(0.25, geom.growth));
            for (let k = 0; k < 2; k++) {
              petals.push({
                x: tip.x + (Math.random() - 0.5) * fontSize * 0.10,
                y: tip.y + (Math.random() - 0.5) * fontSize * 0.10,
                vx: (Math.random() - 0.5) * 0.85,
                vy: 0.14 + Math.random() * 0.42,
                size: Math.max(5, stem.flowerSize * fontSize * 0.42),
                rot: Math.random() * Math.PI * 2,
                vRot: (Math.random() - 0.5) * 0.06,
                flip: Math.random() * Math.PI,
                vFlip: 0.05 + Math.random() * 0.06,
                alpha: 0.92,
                life: 0,
                maxLife: 88 + Math.random() * 44,
                color: pal.flower,
                lineColor: pal.line,
              });
            }
          }
          witherAsh.push(
            ...createTextWitherParticles(letter, fontSize, pal.text, pal.line, 'solid', 6)
          );
        }
        if (witherAsh.length > 140) witherAsh = witherAsh.slice(-140);
        state = witherGardenCascade(state, now);
      }, witherStartMs);
      cycleTimers.push(witherTid);

      // 3. Repeat cycle seamlessly until app finishes loading
      const repeatTid = window.setTimeout(runCycle, 4350);
      cycleTimers.push(repeatTid);
    };

    runCycle();

    if (document.fonts) {
      document.fonts
        .load(getCanvasFont(120, LOADER_SETTINGS.fontId, false))
        .then(() => {
          contourCache.clear();
          computeStaggeredSlots();
        })
        .catch(() => {});
    }

    let disposed = false;
    let rafId = 0;
    let yieldTimer = 0;
    let prevNow = performance.now();
    let lastMoteAt = 0;

    let cachedSourcePalette: GardenPalette | null = null;
    let pureBlackPalette: GardenPalette = {
      ...paletteRef.current,
      bg: '#000000',
      text: '#FFFFFF',
    };

    const tick = (now: number) => {
      if (disposed) return;
      const turnaroundMs = now - prevNow;
      const dt = Math.min(0.05, Math.max(0.004, turnaroundMs / 1000));
      prevNow = now;

      state = pruneFinishedLetters(state, now);

      for (const letter of state.letters) {
        if (letter.status === 'active') {
          const k = 95;
          const damp = 14;
          letter.recoilVy += (-k * letter.recoilY - damp * letter.recoilVy) * dt;
          letter.recoilY += letter.recoilVy * dt;
        } else {
          letter.recoilX = 0;
          letter.recoilY = 0;
        }
      }

      let pw = 0;
      const maxH = height + 60;
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.life += 1;
        p.vy += 0.025;
        p.vx *= 0.992;
        p.x += p.vx + Math.sin(p.life * 0.052 + p.flip) * 0.5;
        p.y += p.vy;
        p.rot += p.vRot;
        p.flip += p.vFlip;
        if (p.life < p.maxLife && p.y < maxH) {
          petals[pw++] = p;
        }
      }
      petals.length = pw;

      let aw = 0;
      for (let i = 0; i < witherAsh.length; i++) {
        const p = witherAsh[i];
        p.life += 1;
        p.vy += 0.006;
        p.vx *= 0.992;
        p.x += p.vx + Math.sin(p.life * 0.042 + p.swirlPhase) * 0.4;
        p.y += p.vy;
        p.rot += p.vRot * 0.65;
        if (p.life < p.maxLife) {
          witherAsh[aw++] = p;
        }
      }
      witherAsh.length = aw;

      if (perches.length > 0 && now - lastMoteAt > 210 && motes.length < 18) {
        lastMoteAt = now;
        const pick = perches[Math.floor(Math.random() * perches.length)];
        motes.push({
          x: pick.x + (Math.random() - 0.5) * pick.flowerSize * 1.4,
          y: pick.y + (Math.random() - 0.5) * pick.flowerSize * 1.2,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.25 - Math.random() * 0.32,
          radius: Math.random() < 0.4 ? 2.2 : 1.3,
          phase: Math.random() * Math.PI * 2,
          life: 0,
          maxLife: 105 + Math.random() * 65,
          color: Math.random() < 0.6 ? paletteRef.current.line : paletteRef.current.flower,
        });
      }

      let mw = 0;
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.life += 1;
        m.x += m.vx + Math.sin(m.life * 0.04 + m.phase) * 0.25;
        m.y += m.vy;
        if (m.life < m.maxLife) {
          motes[mw++] = m;
        }
      }
      motes.length = mw;

      if (cachedSourcePalette !== paletteRef.current) {
        cachedSourcePalette = paletteRef.current;
        pureBlackPalette = {
          ...cachedSourcePalette,
          bg: '#000000',
          text: '#FFFFFF',
        };
      }

      const frameStart = performance.now();
      renderGardenFrame({
        ctx,
        width,
        height,
        now,
        fontSize,
        letters: state.letters,
        palette: pureBlackPalette,
        settings: LOADER_SETTINGS,
        pointer: null,
        petals,
        motes,
        sparks: [],
        butterflies: [],
        witherAsh,
        perchesOut: perches,
        paintBackground: true,
        disableAmbientBg: true,
      });

      const renderMs = performance.now() - frameStart;
      if (renderMs > 22) {
        yieldTimer = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(tick);
        }, Math.min(60, Math.round(renderMs * 0.55)));
      } else {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(yieldTimer);
      clearCycleTimers();
      window.removeEventListener('resize', handleResize);
      contourCache.dispose();
      petals.length = 0;
      motes.length = 0;
      witherAsh.length = 0;
      perches.length = 0;
      cv.width = 0;
      cv.height = 0;
    };
  }, []);

  return (
    <motion.div
      key="typing-garden-loader"
      data-testid="garden-loader"
      role="status"
      aria-label="Loading Typing Garden"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.015 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      onClick={onSkip}
      className="fixed inset-0 z-50 cursor-pointer overflow-hidden bg-black"
      style={{ backgroundColor: '#000000' }}
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
      <div
        className="pointer-events-none fixed inset-x-0 bottom-8 flex justify-center text-[11px] tracking-[0.14em]"
        style={{ color: '#FFFFFF', opacity: 0.42 }}
      >
        growing your garden · tap or type to enter
      </div>
    </motion.div>
  );
}
