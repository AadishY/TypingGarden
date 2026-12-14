import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import {
  DEFAULT_GARDEN_SETTINGS,
  type FallingPetal,
  type GardenLetter,
  type GardenSettings,
  type GardenState,
  type PerchPoint,
  type PollenMote,
  type WitherAshParticle,
  addLetterToGarden,
  createInitialGardenState,
  createTextWitherParticles,
  evalCubicBezier,
  pruneFinishedLetters,
  witherGardenCascade,
} from '../engine/gardenLogic';
import { GlyphContourCache } from '../engine/glyphSampler';
import { computeStemGeometry, renderGardenFrame } from '../engine/canvasRenderer';
import {
  type GardenPalette,
  getCanvasFont,
  rgba,
} from '../engine/palettes';

interface IntroLoaderProps {
  palette: GardenPalette;
  onComplete: () => void;
}

const LINE_ONE = 'Typing';
const LINE_TWO = 'Garden';
const SEQUENCE = [...LINE_ONE.split(''), ...LINE_TWO.split('')];

const INTRO_SETTINGS: GardenSettings = {
  ...DEFAULT_GARDEN_SETTINGS,
  flowerStyle: 'rose',
  vinesEnabled: true,
  vineLength: 1.0,
  density: 0.56,
  glow: 0.84,
  boil: false,
  recoil: 10,
  fontId: 'cormorant',
  textStyle: 'solid',
  italic: false,
};

const CHAR_STEP_MS = 122;
const WITHER_START_MS = 3250;
const CYCLE_MS = 5150;
const MIN_SHOWCASE_MS = 2750;

export function IntroLoader({ palette, onComplete }: IntroLoaderProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const paletteRef = useRef(palette);
  const onCompleteRef = useRef(onComplete);
  paletteRef.current = palette;
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const contourCache = new GlyphContourCache();
    let size = { w: window.innerWidth, h: window.innerHeight };
    let fontSize = 116;

    let state: GardenState = createInitialGardenState();
    let petals: FallingPetal[] = [];
    let motes: PollenMote[] = [];
    let witherAsh: WitherAshParticle[] = [];
    const perches: PerchPoint[] = [];

    let cycleStart = performance.now();
    let typedIndex = 0;
    let witheredThisCycle = false;
    let cycleCount = 0;
    let lastMoteAt = 0;

    let dismissed = false;
    const mountedAt = performance.now();
    let fontsLoaded = false;

    const triggerDismiss = () => {
      if (dismissed) return;
      dismissed = true;
      onCompleteRef.current();
    };

    // Wait for Google display fonts so "Typing / Garden" renders crisply, then exit smoothly
    const fontLoadPromise = document.fonts
      ? Promise.all([
          document.fonts.load(getCanvasFont(120, 'cormorant', false)),
          document.fonts.ready,
        ]).catch(() => {})
      : Promise.resolve();

    let autoExitTimer = 0;
    fontLoadPromise.then(() => {
      fontsLoaded = true;
      contourCache.clear();
      layoutIntroLetters();
      const elapsed = performance.now() - mountedAt;
      const remaining = Math.max(0, MIN_SHOWCASE_MS - elapsed);
      autoExitTimer = window.setTimeout(() => {
        triggerDismiss();
      }, remaining);
    });

    // Safety ceiling if fonts take unusually long on a slow connection
    const maxWaitTimer = window.setTimeout(() => {
      if (!fontsLoaded) {
        triggerDismiss();
      }
    }, 6200);

    const computeStaggeredPositions = () => {
      const { w, h } = size;
      const isNarrow = w < 640;
      const maxFs = isNarrow ? Math.min(82, w * 0.175) : Math.min(148, w * 0.125, h * 0.21);
      let fs = Math.max(46, Math.round(maxFs));

      const padX = isNarrow ? 28 : Math.max(64, w * 0.10);
      const maxUsableW = Math.max(180, w - padX * 2);

      // Fit both lines + subtle rightward stagger comfortably inside viewport width
      for (let attempt = 0; attempt < 6; attempt++) {
        ctx.font = getCanvasFont(fs, INTRO_SETTINGS.fontId, INTRO_SETTINGS.italic);
        const w1 = ctx.measureText(LINE_ONE).width;
        const w2 = ctx.measureText(LINE_TWO).width;
        const indent = fs * (isNarrow ? 0.56 : 0.78);
        const totalFootprint = Math.max(w1, indent + w2);
        if (totalFootprint <= maxUsableW) break;
        fs = Math.max(40, Math.floor(fs * (maxUsableW / totalFootprint) * 0.96));
      }

      ctx.font = getCanvasFont(fs, INTRO_SETTINGS.fontId, INTRO_SETTINGS.italic);
      const widths1 = LINE_ONE.split('').map((ch) => Math.max(fs * 0.22, ctx.measureText(ch).width));
      const widths2 = LINE_TWO.split('').map((ch) => Math.max(fs * 0.22, ctx.measureText(ch).width));
      const totalW1 = widths1.reduce((a, b) => a + b, 0);
      const totalW2 = widths2.reduce((a, b) => a + b, 0);

      // "Garden" sits on the next line slightly more to the right than "Typing"
      const indent = fs * (isNarrow ? 0.56 : 0.78);
      const combinedW = Math.max(totalW1, indent + totalW2);
      const blockLeft = (w - combinedW) * 0.5;

      const line1X = blockLeft;
      const line2X = blockLeft + indent;

      const lineGap = fs * (isNarrow ? 1.14 : 1.08);
      const line1Y = h * 0.5 - lineGap * 0.18;
      const line2Y = line1Y + lineGap;

      const slots: Array<{ x: number; y: number; width: number; line: number }> = [];
      let cursor = line1X;
      for (let i = 0; i < widths1.length; i++) {
        slots.push({ x: cursor, y: line1Y, width: widths1[i], line: 0 });
        cursor += widths1[i];
      }
      cursor = line2X;
      for (let i = 0; i < widths2.length; i++) {
        slots.push({ x: cursor, y: line2Y, width: widths2[i], line: 1 });
        cursor += widths2[i];
      }

      return { fs, slots, line1Y, line2Y };
    };

    let cachedSlots = computeStaggeredPositions();
    fontSize = cachedSlots.fs;

    const layoutIntroLetters = () => {
      cachedSlots = computeStaggeredPositions();
      fontSize = cachedSlots.fs;
      const letters = state.letters;
      for (let i = 0; i < letters.length && i < cachedSlots.slots.length; i++) {
        const slot = cachedSlots.slots[i];
        letters[i].x = slot.x;
        letters[i].y = slot.y;
        letters[i].width = slot.width;
      }
    };

    const handleResize = () => {
      const vv = window.visualViewport;
      const w = vv ? Math.round(vv.width) : window.innerWidth;
      const h = vv ? Math.round(vv.height) : window.innerHeight;
      const maxDpr = w < 640 ? 1.75 : 2;
      const dpr = Math.min(maxDpr, window.devicePixelRatio || 1);
      size = { w, h };
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layoutIntroLetters();
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const onEarlySkipKey = () => {
      if (performance.now() - mountedAt > 550) {
        triggerDismiss();
      }
    };
    window.addEventListener('keydown', onEarlySkipKey);

    const emitWitherBursts = (letters: GardenLetter[], now: number) => {
      const pal = paletteRef.current;
      const isNarrow = size.w < 640;
      const petalsPerStem = isNarrow ? 1 : 2;
      for (const letter of letters) {
        if (letter.status !== 'active') continue;
        for (const stem of letter.stems) {
          const geom = computeStemGeometry(letter, stem, fontSize, now, INTRO_SETTINGS, null);
          const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, Math.max(0.25, geom.growth));
          for (let k = 0; k < petalsPerStem; k++) {
            petals.push({
              x: tip.x + (Math.random() - 0.5) * fontSize * 0.1,
              y: tip.y + (Math.random() - 0.5) * fontSize * 0.1,
              vx: (Math.random() - 0.5) * 1.6,
              vy: -0.6 - Math.random() * 1.0,
              size: Math.max(5, stem.flowerSize * fontSize * (0.38 + Math.random() * 0.2)),
              rot: Math.random() * Math.PI * 2,
              vRot: (Math.random() - 0.5) * 0.065,
              flip: Math.random() * Math.PI,
              vFlip: 0.055 + Math.random() * 0.06,
              alpha: 0.94,
              life: 0,
              maxLife: 88 + Math.random() * 48,
              color: pal.flower,
              lineColor: pal.line,
            });
          }
        }
        witherAsh.push(
          ...createTextWitherParticles(
            letter,
            fontSize,
            pal.text,
            pal.line,
            INTRO_SETTINGS.textStyle,
            isNarrow ? 4 : 6
          )
        );
      }
      if (petals.length > 64) petals = petals.slice(-64);
      if (witherAsh.length > 110) witherAsh = witherAsh.slice(-110);
    };

    let rafId = 0;
    let disposed = false;
    let prevTime = performance.now();

    const tick = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, Math.max(0.004, (now - prevTime) / 1000));
      prevTime = now;

      const elapsed = now - cycleStart;

      // Reset for next seamless loop cycle
      if (elapsed >= CYCLE_MS) {
        cycleStart = now;
        typedIndex = 0;
        witheredThisCycle = false;
        cycleCount += 1;
        state = createInitialGardenState();
      }

      // Phase 1: Typing "Typing" then "Garden" letter-by-letter with blooming roses & vines
      const targetChars = Math.min(SEQUENCE.length, Math.floor((now - cycleStart) / CHAR_STEP_MS) + 1);
      while (typedIndex < targetChars && !witheredThisCycle) {
        const ch = SEQUENCE[typedIndex];
        const anchors = contourCache.getAnchors(ch, INTRO_SETTINGS.fontId, INTRO_SETTINGS.italic);
        const res = addLetterToGarden(
          state,
          ch,
          anchors,
          now,
          INTRO_SETTINGS,
          17 + cycleCount * 31
        );
        state = res.state;
        // Assign exact staggered coordinates immediately
        const slot = cachedSlots.slots[typedIndex];
        if (slot) {
          const added = state.letters[state.letters.length - 1];
          added.x = slot.x;
          added.y = slot.y;
          added.width = slot.width;
          // Soft blossom sparkle burst on each typed letter
          const pal = paletteRef.current;
          for (let m = 0; m < 2; m++) {
            motes.push({
              x: slot.x + slot.width * 0.5 + (Math.random() - 0.5) * fontSize * 0.35,
              y: slot.y - fontSize * 0.38 + (Math.random() - 0.5) * fontSize * 0.3,
              vx: (Math.random() - 0.5) * 0.45,
              vy: -0.35 - Math.random() * 0.45,
              radius: 1.5 + Math.random() * 1.4,
              phase: Math.random() * Math.PI * 2,
              life: 0,
              maxLife: 80 + Math.random() * 45,
              color: m === 0 ? pal.line : pal.flower,
            });
          }
        }
        typedIndex += 1;
      }

      // Phase 3: Smooth cascading withering of roses, vines, and typography before loop repeats
      if (!witheredThisCycle && now - cycleStart >= WITHER_START_MS) {
        witheredThisCycle = true;
        emitWitherBursts(state.letters, now);
        state = witherGardenCascade(state, now);
      }

      state = pruneFinishedLetters(state, now);

      // Smooth spring settling for subtle keystroke recoil
      for (const letter of state.letters) {
        letter.recoilVx += (-120 * letter.recoilX - 13 * letter.recoilVx) * dt;
        letter.recoilVy += (-120 * letter.recoilY - 13 * letter.recoilVy) * dt;
        letter.recoilX += letter.recoilVx * dt;
        letter.recoilY += letter.recoilVy * dt;
        for (const stem of letter.stems) {
          stem.swayVel += (-24 * stem.swayOffset - 4.8 * stem.swayVel) * dt;
          stem.swayOffset += stem.swayVel * dt;
        }
      }

      // Ambient firefly pollen drifting from rose blooms
      const maxMotes = size.w < 640 ? 12 : 20;
      if (perches.length > 0 && now - lastMoteAt > 260 && motes.length < maxMotes) {
        lastMoteAt = now;
        const p = perches[Math.floor(Math.random() * perches.length)];
        const pal = paletteRef.current;
        motes.push({
          x: p.x + (Math.random() - 0.5) * p.flowerSize * 1.3,
          y: p.y + (Math.random() - 0.5) * p.flowerSize,
          vx: (Math.random() - 0.5) * 0.25,
          vy: -0.24 - Math.random() * 0.34,
          radius: 1.3 + Math.random() * 1.6,
          phase: Math.random() * Math.PI * 2,
          life: 0,
          maxLife: 95 + Math.random() * 55,
          color: Math.random() < 0.6 ? pal.line : pal.flower,
        });
      }

      motes = motes.filter((m) => {
        m.life += 1;
        m.x += m.vx + Math.sin(m.life * 0.045 + m.phase) * 0.26;
        m.y += m.vy;
        return m.life < m.maxLife;
      });

      petals = petals.filter((p) => {
        p.life += 1;
        p.vy += 0.032;
        p.vx *= 0.99;
        p.x += p.vx + Math.sin(p.life * 0.075 + p.flip) * 0.55;
        p.y += p.vy;
        p.rot += p.vRot;
        p.flip += p.vFlip;
        return p.life < p.maxLife && p.y < size.h + 50;
      });

      witherAsh = witherAsh.filter((p) => {
        p.life += 1;
        p.vy += 0.012;
        p.vx *= 0.985;
        p.x += p.vx + Math.sin(p.life * 0.09 + p.swirlPhase) * 0.52;
        p.y += p.vy;
        p.rot += p.vRot;
        return p.life < p.maxLife && p.y < size.h + 50;
      });

      renderGardenFrame({
        ctx,
        width: size.w,
        height: size.h,
        now,
        fontSize,
        letters: state.letters,
        palette: paletteRef.current,
        settings: INTRO_SETTINGS,
        pointer: null,
        petals,
        motes,
        sparks: [],
        butterflies: [],
        witherAsh,
        perchesOut: perches,
        paintBackground: true,
      });

      // Sleek blinking typing caret during typing & bloom hold phase
      if (!witheredThisCycle && typedIndex > 0) {
        const lastSlot = cachedSlots.slots[Math.min(typedIndex - 1, cachedSlots.slots.length - 1)];
        if (lastSlot) {
          const blink = Math.sin(now * 0.0085) > -0.25 ? 0.82 : 0.16;
          const caretX = lastSlot.x + lastSlot.width + fontSize * 0.04;
          const caretTop = lastSlot.y - fontSize * 0.72;
          const caretBot = lastSlot.y + fontSize * 0.08;
          ctx.save();
          ctx.strokeStyle = rgba(paletteRef.current.text, blink);
          ctx.lineWidth = Math.max(1.8, fontSize * 0.022);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(caretX, caretTop);
          ctx.lineTo(caretX, caretBot);
          ctx.stroke();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(autoExitTimer);
      clearTimeout(maxWaitTimer);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', onEarlySkipKey);
    };
  }, []);

  return (
    <motion.div
      data-testid="intro-loader"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.018 }}
      transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
      onClick={onComplete}
      className="fixed inset-0 z-50 cursor-pointer overflow-hidden select-none"
      style={{ backgroundColor: palette.bg }}
      aria-label="Loading Type Garden"
    >
      <canvas
        ref={canvasRef}
        data-testid="intro-loader-canvas"
        className="block h-full w-full"
      />
      <div className="pointer-events-none fixed inset-x-0 bottom-7 flex justify-center px-6">
        <span
          className="text-[11px] tracking-[0.14em] uppercase opacity-45"
          style={{ color: palette.text }}
        >
          preparing garden · tap to enter
        </span>
      </div>
    </motion.div>
  );
}
