import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  type Butterfly,
  type FallingPetal,
  type GardenSettings,
  type GardenState,
  type PerchPoint,
  type PollenMote,
  type ShearSpark,
  type StampedFlower,
  type WitherAshParticle,
  WITHER_DURATION_MS,
  addLetterToGarden,
  clearGarden,
  createInitialGardenState,
  createStampedFlower,
  cutStemsForNewGarden,
  evalCubicBezier,
  findBestPerch,
  getGardenMetrics,
  pruneFinishedLetters,
  witherGardenCascade,
  witherLastLetter,
} from '../engine/gardenLogic';
import {
  GlyphContourCache,
  computeGardenLayout,
  type SafeInsets,
} from '../engine/glyphSampler';
import {
  buildGardenSVG,
  computeStemGeometry,
  renderGardenFrame,
} from '../engine/canvasRenderer';
import {
  type GardenPalette,
  type ResolvedFlowerVariant,
  getCanvasFont,
  interpolatePalette,
} from '../engine/palettes';

const SENTINEL = '\u200b';
const BUTTERFLY_TINTS = ['#FF8A00', '#FFB7C5', '#9FB4FF', '#FFE2B8', '#7FD18B', '#FFD23F'];
const WILD_ORDER: ResolvedFlowerVariant[] = [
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

export interface TypeGardenCanvasHandle {
  typeChar: (ch: string) => void;
  spaceCut: () => void;
  backspaceWither: () => void;
  enterClear: () => void;
  witherForNewSentence: () => void;
  resetImmediate: () => void;
  saveTypeSession: () => void;
  restoreTypeSession: () => void;
  celebrateCompletion: () => void;
  exportPNG: () => void;
  exportSVG: () => void;
  focusInput: () => void;
  getCurrentText: () => string;
}

interface TypeGardenCanvasProps {
  palette: GardenPalette;
  settings: GardenSettings;
  mode: 'type' | 'speed' | 'poster';
  paused?: boolean;
  speedSentence?: string;
  onSpeedKey?: (key: string) => void;
  onTextChange?: (text: string) => void;
  onReady?: () => void;
}

export const TypeGardenCanvas = forwardRef<TypeGardenCanvasHandle, TypeGardenCanvasProps>(
  function TypeGardenCanvas(
    { palette, settings, mode, paused = false, speedSentence, onSpeedKey, onTextChange, onReady },
    ref
  ) {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const inputRef = useRef<HTMLInputElement | null>(null);

    const active = (mode === 'type' || mode === 'speed') && !paused;

    const paletteRef = useRef(palette);
    const displayPaletteRef = useRef(palette);
    const paletteTransitionRef = useRef<{
      from: GardenPalette;
      to: GardenPalette;
      startAt: number;
      durationMs: number;
    } | null>(null);
    const settingsRef = useRef(settings);
    const modeRef = useRef(mode);
    const speedSentenceRef = useRef(speedSentence);
    const activeRef = useRef(active);
    const onSpeedKeyRef = useRef(onSpeedKey);
    const onTextChangeRef = useRef(onTextChange);
    const onReadyRef = useRef(onReady);

    if (paletteRef.current.id !== palette.id) {
      paletteTransitionRef.current = {
        from: displayPaletteRef.current,
        to: palette,
        startAt: typeof performance !== 'undefined' ? performance.now() : 0,
        durationMs: 560,
      };
    }
    paletteRef.current = palette;
    settingsRef.current = settings;
    modeRef.current = mode;
    speedSentenceRef.current = speedSentence;
    activeRef.current = active;
    onSpeedKeyRef.current = onSpeedKey;
    onTextChangeRef.current = onTextChange;
    onReadyRef.current = onReady;

    const stateRef = useRef<GardenState>(createInitialGardenState());
    const contourCacheRef = useRef<GlyphContourCache>(new GlyphContourCache());
    const fontSizeRef = useRef<number>(170);
    const targetFontSizeRef = useRef<number>(170);
    const sizeRef = useRef<{ w: number; h: number }>({ w: 1280, h: 800 });

    const pointerRef = useRef<{ x: number; y: number } | null>(null);
    const smoothPointerRef = useRef<{ x: number; y: number } | null>(null);
    const petalsRef = useRef<FallingPetal[]>([]);
    const motesRef = useRef<PollenMote[]>([]);
    const sparksRef = useRef<ShearSpark[]>([]);
    const butterfliesRef = useRef<Butterfly[]>([]);
    const stampedFlowersRef = useRef<StampedFlower[]>([]);
    const witherAshRef = useRef<WitherAshParticle[]>([]);
    const stampedIdRef = useRef(1);
    const singleClickTimerRef = useRef<number>(0);
    const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
    const perchesRef = useRef<PerchPoint[]>([]);
    const butterflyIdRef = useRef(1);
    const celebrateAtRef = useRef<number>(0);
    const composingRef = useRef(false);
    const lastMoteSpawnRef = useRef(0);
    const wakeLoopRef = useRef<(() => void) | null>(null);
    const lastCanvasDimRef = useRef({ w: 0, h: 0, dpr: 0 });
    const keyboardInsetRef = useRef(0);
    const savedTypeSessionRef = useRef<{
      state: GardenState;
      stampedFlowers: StampedFlower[];
      fontSize: number;
    } | null>(null);

    const [metrics, setMetrics] = useState({
      activeLetterCount: 0,
      gardenCount: 0,
      wordCount: 0,
      stampedCount: 0,
      isDemo: true,
    });

    const syncMetrics = () => {
      const m = getGardenMetrics(stateRef.current);
      const activeStamps = stampedFlowersRef.current.filter((f) => f.status === 'active').length;
      setMetrics({
        activeLetterCount: m.activeLetterCount,
        gardenCount: m.gardenCount,
        wordCount: m.wordCount,
        stampedCount: activeStamps,
        isDemo: stateRef.current.isDemo,
      });
      if (modeRef.current === 'type' && onTextChangeRef.current && m.text.trim().length > 0) {
        onTextChangeRef.current(m.text.trim());
      }
    };

    const getSafeInsets = (w: number): SafeInsets => {
      const isNarrow = w < 640;
      const isSpeed = modeRef.current === 'speed';
      const kb = isNarrow ? keyboardInsetRef.current : 0;
      if (isSpeed) {
        return {
          top: isNarrow ? 192 : 168,
          bottom: (isNarrow ? 156 : 112) + kb,
          horizontal: isNarrow ? 24 : Math.max(56, w * 0.10),
        };
      }
      return {
        top: isNarrow ? 72 : 88,
        bottom: (isNarrow ? 160 : 108) + kb,
        horizontal: isNarrow ? 24 : Math.max(56, w * 0.10),
      };
    };

    const runLayout = (snapFont = false) => {
      const cv = canvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;
      const res = computeGardenLayout(
        ctx,
        stateRef.current.letters,
        sizeRef.current.w,
        sizeRef.current.h,
        false,
        getSafeInsets(sizeRef.current.w),
        modeRef.current === 'speed' ? speedSentenceRef.current : undefined,
        settingsRef.current.fontId,
        settingsRef.current.italic
      );
      targetFontSizeRef.current = res.fontSize;
      if (snapFont || stateRef.current.letters.length <= 1) {
        fontSizeRef.current = res.fontSize;
        if (snapFont) {
          for (const letter of stateRef.current.letters) {
            if (letter.layoutInitialized) {
              letter.x = letter.targetX;
              letter.y = letter.targetY;
            }
          }
        }
      }
    };

    const emitPetalsFromLetter = (letterIdx: number, countPerStem: number) => {
      const letter = stateRef.current.letters[letterIdx];
      if (!letter || letter.char === ' ') return;
      const now = performance.now();
      const fs = fontSizeRef.current;

      for (const stem of letter.stems) {
        const geom = computeStemGeometry(
          letter,
          stem,
          fs,
          now,
          settingsRef.current,
          smoothPointerRef.current
        );
        const tip = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, Math.max(0.2, geom.growth));
        for (let k = 0; k < countPerStem; k++) {
          petalsRef.current.push({
            x: tip.x + (Math.random() - 0.5) * fs * 0.10,
            y: tip.y + (Math.random() - 0.5) * fs * 0.08,
            vx: (Math.random() - 0.5) * 0.85,
            vy: 0.14 + Math.random() * 0.44,
            size: Math.max(5.0, stem.flowerSize * fs * (0.36 + Math.random() * 0.18)),
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.055,
            flip: Math.random() * Math.PI,
            vFlip: 0.045 + Math.random() * 0.055,
            alpha: 0.88,
            life: 0,
            maxLife: 86 + Math.random() * 48,
            color: displayPaletteRef.current.flower,
            lineColor: displayPaletteRef.current.line,
          });
        }
      }

      // Shed petals smoothly from withering flowers/stems (text itself disappears cleanly without ash scatter)
    };

    const spawnButterfly = (cx: number, cy: number) => {
      const now = performance.now();
      const perches = perchesRef.current;
      if (perches.length === 0) return;

      if (butterfliesRef.current.length >= 6) {
        const oldest = butterfliesRef.current.find((b) => b.state !== 'leave');
        if (oldest) {
          oldest.state = 'leave';
          oldest.stateAt = now;
          oldest.targetX = oldest.x < sizeRef.current.w * 0.5 ? -80 : sizeRef.current.w + 80;
          oldest.targetY = oldest.y - 140;
        }
      }

      const taken = new Set(
        butterfliesRef.current
          .filter((b) => b.state !== 'leave' && b.targetId)
          .map((b) => b.targetId as string)
      );
      const best =
        findBestPerch(perches, taken, cx, cy) ??
        perches[Math.floor(Math.random() * perches.length)];
      if (!best) return;

      const fromLeft = cx < sizeRef.current.w * 0.5;
      const size = Math.max(10, Math.min(19, fontSizeRef.current * 0.11));
      const tint =
        Math.random() < 0.45
          ? paletteRef.current.line
          : BUTTERFLY_TINTS[butterflyIdRef.current % BUTTERFLY_TINTS.length];

      butterfliesRef.current.push({
        id: butterflyIdRef.current++,
        x: fromLeft ? -48 : sizeRef.current.w + 48,
        y: Math.max(80, Math.min(sizeRef.current.h - 120, cy + (Math.random() - 0.5) * 140)),
        vx: fromLeft ? 2.6 : -2.6,
        vy: -0.5,
        targetId: best.id,
        targetX: best.x,
        targetY: best.y,
        state: 'arrive',
        stateAt: now,
        flapPhase: Math.random() * Math.PI * 2,
        size,
        hueTint: tint,
        angle: fromLeft ? 0 : Math.PI,
      });
    };

    const handleTypeChar = (char: string) => {
      const now = performance.now();
      if (stateRef.current.isDemo) {
        stateRef.current = createInitialGardenState();
        butterfliesRef.current = [];
      }
      const anchors = contourCacheRef.current.getAnchors(
        char,
        settingsRef.current.fontId,
        settingsRef.current.italic
      );
      const { state } = addLetterToGarden(
        stateRef.current,
        char,
        anchors,
        now,
        settingsRef.current
      );
      stateRef.current = state;
      runLayout();
      syncMetrics();
    };

    const handleSpaceCut = () => {
      const now = performance.now();
      if (stateRef.current.isDemo) {
        stateRef.current = { ...stateRef.current, isDemo: false };
      }

      const fs = fontSizeRef.current;
      const pal = paletteRef.current;
      for (const letter of stateRef.current.letters) {
        if (letter.status !== 'active' || letter.gardenId !== stateRef.current.currentGardenId) continue;
        for (const stem of letter.stems) {
          if (stem.cut) continue;
          const geom = computeStemGeometry(
            letter,
            stem,
            fs,
            now,
            settingsRef.current,
            smoothPointerRef.current
          );
          const cutPt = evalCubicBezier(geom.p0, geom.p1, geom.p2, geom.p3, 0.1);
          sparksRef.current.push({
            x: cutPt.x,
            y: cutPt.y,
            angle: -0.45 + (Math.random() - 0.5) * 0.4,
            createdAt: now,
            color: pal.line,
          });
          // Release delicate dew-spore sparks from severed stems
          if (motesRef.current.length < 34) {
            motesRef.current.push({
              x: cutPt.x,
              y: cutPt.y,
              vx: (Math.random() - 0.5) * 1.1,
              vy: -0.6 - Math.random() * 0.9,
              radius: 1.5 + Math.random() * 1.3,
              phase: Math.random() * Math.PI * 2,
              life: 0,
              maxLife: 68 + Math.random() * 36,
              color: pal.line,
            });
          }
        }
      }

      const { state } = cutStemsForNewGarden(stateRef.current, now);
      stateRef.current = state;
      runLayout();
      syncMetrics();
    };

    const handleBackspaceWither = () => {
      const now = performance.now();
      if (stateRef.current.isDemo) {
        stateRef.current = { ...stateRef.current, isDemo: false };
      }

      let idx = -1;
      for (let i = stateRef.current.letters.length - 1; i >= 0; i--) {
        if (stateRef.current.letters[i].status === 'active') {
          idx = i;
          break;
        }
      }
      if (idx !== -1 && stateRef.current.letters[idx].char !== ' ') {
        emitPetalsFromLetter(idx, 2);
      }

      const { state } = witherLastLetter(stateRef.current, now);
      stateRef.current = state;
      runLayout();
      syncMetrics();
    };

    const witherAllStampedFlowers = (now: number) => {
      const pal = displayPaletteRef.current;
      stampedFlowersRef.current = stampedFlowersRef.current.map((sf, idx) => {
        if (sf.status !== 'active') return sf;
        for (let k = 0; k < 2; k++) {
          petalsRef.current.push({
            x: sf.x + (Math.random() - 0.5) * sf.size * 0.6,
            y: sf.y + (Math.random() - 0.5) * sf.size * 0.5,
            vx: (Math.random() - 0.5) * 0.9,
            vy: 0.14 + Math.random() * 0.45,
            size: Math.max(5, sf.size * (0.38 + Math.random() * 0.18)),
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 0.06,
            flip: Math.random() * Math.PI,
            vFlip: 0.05 + Math.random() * 0.055,
            alpha: 0.9,
            life: 0,
            maxLife: 92 + Math.random() * 48,
            color: pal.flower,
            lineColor: pal.line,
          });
        }
        return { ...sf, status: 'withering', witherAt: now + Math.min(180, idx * 25) };
      });
    };

    const handleEnterClear = () => {
      const now = performance.now();
      for (let i = 0; i < stateRef.current.letters.length; i++) {
        if (stateRef.current.letters[i].status === 'active') {
          emitPetalsFromLetter(i, 3);
        }
      }
      stateRef.current = clearGarden(stateRef.current, now);
      witherAllStampedFlowers(now);
      butterfliesRef.current.forEach((b) => {
        b.state = 'leave';
        b.stateAt = now;
        b.targetX = b.x < sizeRef.current.w * 0.5 ? -80 : sizeRef.current.w + 80;
        b.targetY = -60;
      });
      syncMetrics();
    };

    const handleWitherForNewSentence = () => {
      const now = performance.now();
      for (let i = 0; i < stateRef.current.letters.length; i++) {
        if (stateRef.current.letters[i].status === 'active') {
          emitPetalsFromLetter(i, 3);
        }
      }
      stateRef.current = witherGardenCascade(stateRef.current, now);
      witherAllStampedFlowers(now);
      celebrateAtRef.current = 0;
      butterfliesRef.current.forEach((b) => {
        b.state = 'leave';
        b.stateAt = now;
        b.targetX = b.x < sizeRef.current.w * 0.5 ? -80 : sizeRef.current.w + 80;
        b.targetY = -60;
      });
      syncMetrics();
    };

    const handleResetImmediate = () => {
      stateRef.current = createInitialGardenState();
      stampedFlowersRef.current = [];
      butterfliesRef.current = [];
      petalsRef.current = [];
      witherAshRef.current = [];
      sparksRef.current = [];
      celebrateAtRef.current = 0;
      runLayout(true);
      syncMetrics();
    };

    const handleSaveTypeSession = () => {
      const activeLetters = stateRef.current.letters
        .filter((l) => l.status === 'active')
        .map((l) => ({
          ...l,
          recoilX: 0,
          recoilY: 0,
          recoilVx: 0,
          recoilVy: 0,
          stems: l.stems.map((s) => ({ ...s, swayOffset: 0, swayVel: 0 })),
        }));
      savedTypeSessionRef.current = {
        state: {
          ...stateRef.current,
          letters: activeLetters,
        },
        stampedFlowers: stampedFlowersRef.current
          .filter((sf) => sf.status === 'active')
          .map((sf) => ({ ...sf })),
        fontSize: fontSizeRef.current,
      };
    };

    const handleRestoreTypeSession = () => {
      const saved = savedTypeSessionRef.current;
      butterfliesRef.current = [];
      petalsRef.current = [];
      witherAshRef.current = [];
      sparksRef.current = [];
      celebrateAtRef.current = 0;
      if (saved) {
        stateRef.current = {
          ...saved.state,
          letters: saved.state.letters.map((l) => ({
            ...l,
            stems: l.stems.map((s) => ({ ...s })),
          })),
        };
        stampedFlowersRef.current = saved.stampedFlowers.map((sf) => ({ ...sf }));
        fontSizeRef.current = saved.fontSize;
        targetFontSizeRef.current = saved.fontSize;
      } else {
        stateRef.current = createInitialGardenState();
        stampedFlowersRef.current = [];
      }
      runLayout(true);
      syncMetrics();
    };

    const bloomFlowerAtPoint = (x: number, y: number) => {
      const now = performance.now();
      const sf = createStampedFlower(
        stampedIdRef.current++,
        x,
        y,
        now,
        fontSizeRef.current,
        settingsRef.current.flowerStyle
      );
      stampedFlowersRef.current = [...stampedFlowersRef.current, sf].slice(-36);
      const pal = paletteRef.current;
      for (let k = 0; k < 5; k++) {
        motesRef.current.push({
          x: x + (Math.random() - 0.5) * sf.size * 0.9,
          y: y + (Math.random() - 0.5) * sf.size * 0.9,
          vx: (Math.random() - 0.5) * 1.1,
          vy: -0.55 - Math.random() * 0.9,
          radius: 1.4 + Math.random() * 1.8,
          phase: Math.random() * Math.PI * 2,
          life: 0,
          maxLife: 85 + Math.random() * 50,
          color: k % 2 === 0 ? pal.line : pal.flower,
        });
      }
      syncMetrics();
    };

    const dispatchInputKey = (key: string) => {
      if (modeRef.current === 'speed' && onSpeedKeyRef.current) {
        onSpeedKeyRef.current(key);
        return;
      }
      if (key === 'Enter') handleEnterClear();
      else if (key === 'Backspace') handleBackspaceWither();
      else if (key === ' ') handleSpaceCut();
      else if (key.length === 1) handleTypeChar(key);
    };

    useImperativeHandle(ref, () => ({
      typeChar: handleTypeChar,
      spaceCut: handleSpaceCut,
      backspaceWither: handleBackspaceWither,
      enterClear: handleEnterClear,
      witherForNewSentence: handleWitherForNewSentence,
      resetImmediate: handleResetImmediate,
      saveTypeSession: handleSaveTypeSession,
      restoreTypeSession: handleRestoreTypeSession,
      celebrateCompletion: () => {
        const now = performance.now();
        celebrateAtRef.current = now;
        const w = sizeRef.current.w;
        const h = sizeRef.current.h;
        const pal = paletteRef.current;

        // Release a joyful bloom wave of shimmering golden pollen & buoyant petals from every flower
        for (const p of perchesRef.current) {
          for (let k = 0; k < 2; k++) {
            motesRef.current.push({
              x: p.x + (Math.random() - 0.5) * p.flowerSize * 1.2,
              y: p.y + (Math.random() - 0.5) * p.flowerSize * 1.2,
              vx: (Math.random() - 0.5) * 1.4,
              vy: -0.9 - Math.random() * 1.4,
              radius: 1.6 + Math.random() * 2.0,
              phase: Math.random() * Math.PI * 2,
              life: 0,
              maxLife: 110 + Math.random() * 60,
              color: k === 0 ? '#FFE699' : pal.line,
            });
          }
          if (Math.random() < 0.45) {
            petalsRef.current.push({
              x: p.x,
              y: p.y,
              vx: (Math.random() - 0.5) * 2.2,
              vy: -1.4 - Math.random() * 1.3,
              size: Math.max(5, p.flowerSize * 0.45),
              rot: Math.random() * Math.PI * 2,
              vRot: (Math.random() - 0.5) * 0.08,
              flip: Math.random() * Math.PI,
              vFlip: 0.06 + Math.random() * 0.07,
              alpha: 0.92,
              life: 0,
              maxLife: 110 + Math.random() * 60,
              color: pal.flower,
              lineColor: pal.line,
            });
          }
        }

        // Summon 3 graceful celebratory butterflies
        spawnButterfly(w * 0.16, h * 0.36);
        window.setTimeout(() => spawnButterfly(w * 0.84, h * 0.34), 220);
        window.setTimeout(() => spawnButterfly(w * 0.50, h * 0.28), 460);
      },
      exportPNG: () => {
        const cv = canvasRef.current;
        if (!cv) return;
        const out = document.createElement('canvas');
        const scale = Math.min(2, window.devicePixelRatio || 1);
        out.width = Math.round(sizeRef.current.w * scale);
        out.height = Math.round(sizeRef.current.h * scale);
        const ctx = out.getContext('2d');
        if (!ctx) return;
        ctx.scale(scale, scale);
        renderGardenFrame({
          ctx,
          width: sizeRef.current.w,
          height: sizeRef.current.h,
          now: performance.now(),
          fontSize: fontSizeRef.current,
          letters: stateRef.current.letters,
          palette: paletteRef.current,
          settings: settingsRef.current,
          pointer: null,
          petals: petalsRef.current,
          motes: motesRef.current,
          sparks: [],
          butterflies: butterfliesRef.current,
          stampedFlowers: stampedFlowersRef.current,
          witherAsh: witherAshRef.current,
          paintBackground: true,
        });
        const filename = `type-garden-${Date.now()}.png`;
        if (out.toBlob) {
          out.toBlob((blob) => {
            if (!blob || blob.size === 0) return;
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.style.display = 'none';
            link.download = filename;
            link.href = url;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
          }, 'image/png');
        } else {
          const link = document.createElement('a');
          link.download = filename;
          link.href = out.toDataURL('image/png');
          link.click();
        }
      },
      exportSVG: () => {
        const svg = buildGardenSVG(
          sizeRef.current.w,
          sizeRef.current.h,
          fontSizeRef.current,
          stateRef.current.letters,
          paletteRef.current,
          settingsRef.current,
          performance.now(),
          stampedFlowersRef.current
        );
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.style.display = 'none';
        link.download = `type-garden-${Date.now()}.svg`;
        link.href = url;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      },
      focusInput: () => {
        inputRef.current?.focus({ preventScroll: true });
      },
      getCurrentText: () => getGardenMetrics(stateRef.current).text.trim(),
    }));

    // Re-layout when switching modes, sentence, font family, or italic style
    useEffect(() => {
      if (document.fonts) {
        document.fonts
          .load(getCanvasFont(120, settings.fontId, settings.italic))
          .then(() => {
            contourCacheRef.current.clear();
            runLayout();
          })
          .catch(() => {});
      }
      runLayout();
    }, [mode, speedSentence, settings.fontId, settings.italic]);

    // Sync flower collection choice live across all existing blooms & stamped flowers
    useEffect(() => {
      const style = settings.flowerStyle;
      const letters = stateRef.current.letters;
      for (const l of letters) {
        for (const s of l.stems) {
          if (style === 'wildflower') {
            s.flowerVariant = WILD_ORDER[s.id % WILD_ORDER.length];
          } else {
            s.flowerVariant = style;
          }
        }
      }
      for (const sf of stampedFlowersRef.current) {
        sf.flowerVariant =
          style === 'wildflower' ? WILD_ORDER[sf.id % WILD_ORDER.length] : style;
      }
    }, [settings.flowerStyle]);

    // Main canvas lifecycle, visualViewport mobile keyboard tracking, and animation loop
    useEffect(() => {
      const cv = canvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;

      const handleResize = () => {
        // Match canvas backing buffer strictly to its rendered CSS box so mobile keyboards NEVER stretch text
        const rect = cv.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width || window.innerWidth));
        const h = Math.max(1, Math.round(rect.height || window.innerHeight));
        const rawDpr = window.devicePixelRatio || 1;
        const dpr = w < 640 ? Math.min(1.5, rawDpr) : Math.min(2, rawDpr);

        // Compute mobile soft-keyboard inset from visualViewport so bottom controls & text lift smoothly above it
        const vv = window.visualViewport;
        let kbInset = 0;
        if (vv && w < 640) {
          const rawDelta = Math.round(h - (vv.height + vv.offsetTop));
          // Ignore tiny browser toolbar fluctuations (< 90px); lift cleanly when soft keyboard is open
          kbInset = rawDelta > 90 ? Math.min(rawDelta, Math.round(h * 0.56)) : 0;
        }
        const kbChanged = kbInset !== keyboardInsetRef.current;
        if (kbChanged) {
          keyboardInsetRef.current = kbInset;
          document.documentElement.style.setProperty('--tg-kb-inset', `${kbInset}px`);
        }

        const prev = lastCanvasDimRef.current;
        const dimChanged = prev.w !== w || prev.h !== h || prev.dpr !== dpr;
        if (dimChanged) {
          lastCanvasDimRef.current = { w, h, dpr };
          sizeRef.current = { w, h };
          cv.width = Math.round(w * dpr);
          cv.height = Math.round(h * dpr);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }

        if (dimChanged || kbChanged) {
          // Smoothly glide layout above keyboard instead of abruptly snapping/stretching
          runLayout(dimChanged && !kbChanged);
        }
      };

      handleResize();
      window.addEventListener('resize', handleResize, { passive: true });
      window.visualViewport?.addEventListener('resize', handleResize, { passive: true });
      window.visualViewport?.addEventListener('scroll', handleResize, { passive: true });

      // Wait briefly for the display font before blooming the opening specimen so there is zero font-swap jump
      const demoTimers: number[] = [];
      let bootCancelled = false;
      stateRef.current = { ...createInitialGardenState(), isDemo: true };

      const startOpeningBloom = () => {
        if (bootCancelled) return;
        contourCacheRef.current.clear();
        runLayout();
        onReadyRef.current?.();

        if (!stateRef.current.isDemo) return;
        const demoPhrase = 'in bloom';
        demoPhrase.split('').forEach((ch, idx) => {
          const tid = window.setTimeout(() => {
            if (bootCancelled || !stateRef.current.isDemo) return;
            const now = performance.now();
            if (ch === ' ') {
              const { state } = cutStemsForNewGarden(stateRef.current, now);
              stateRef.current = state;
            } else {
              const anchors = contourCacheRef.current.getAnchors(
                ch,
                settingsRef.current.fontId,
                settingsRef.current.italic
              );
              const { state } = addLetterToGarden(
                stateRef.current,
                ch,
                anchors,
                now,
                settingsRef.current
              );
              stateRef.current = state;
            }
            runLayout();
            syncMetrics();
          }, 55 + idx * 72);
          demoTimers.push(tid);
        });
      };

      const fontSpec = getCanvasFont(120, settingsRef.current.fontId, settingsRef.current.italic);
      const fontReadyPromise =
        typeof document !== 'undefined' && document.fonts
          ? Promise.race([
              document.fonts.load(fontSpec).catch(() => undefined),
              new Promise<void>((resolve) => {
                const tid = window.setTimeout(resolve, 650);
                demoTimers.push(tid);
              }),
            ])
          : Promise.resolve();

      fontReadyPromise.then(startOpeningBloom);

      const onKeyDown = (e: KeyboardEvent) => {
        if (!activeRef.current) return;
        const target = e.target as HTMLElement | null;
        if (
          target &&
          target !== inputRef.current &&
          (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
        ) {
          return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey) return;

        if (e.key === 'Enter' || e.key === 'Backspace' || e.key === ' ' || e.key.length === 1) {
          e.preventDefault();
          dispatchInputKey(e.key);
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!activeRef.current) return;
        const prev = pointerRef.current;
        pointerRef.current = { x: e.clientX, y: e.clientY };
        if (
          prev &&
          settingsRef.current.glow > 0.08 &&
          motesRef.current.length < (sizeRef.current.w < 640 ? 14 : 32) &&
          Math.hypot(e.clientX - prev.x, e.clientY - prev.y) > 10 &&
          Math.random() < 0.28
        ) {
          motesRef.current.push({
            x: e.clientX + (Math.random() - 0.5) * 18,
            y: e.clientY + (Math.random() - 0.5) * 18,
            vx: (e.clientX - prev.x) * 0.03 + (Math.random() - 0.5) * 0.3,
            vy: -0.22 - Math.random() * 0.35,
            radius: 1.1 + Math.random() * 1.15,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 56 + Math.random() * 38,
            color:
              Math.random() < 0.55
                ? displayPaletteRef.current.line
                : displayPaletteRef.current.flower,
          });
        }
      };
      const onPointerLeave = () => {
        pointerRef.current = null;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (e.pointerType && e.pointerType !== 'mouse') {
          pointerRef.current = null;
        }
      };

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerup', onPointerUp, { passive: true });
      document.addEventListener('pointerleave', onPointerLeave, { passive: true });

      let rafId = 0;
      let yieldTimer = 0;
      let disposed = false;
      let loopScheduled = false;
      let prevTime = performance.now();

      const scheduleNext = (renderMs: number) => {
        if (disposed || !activeRef.current || document.hidden) {
          loopScheduled = false;
          return;
        }
        loopScheduled = true;
        if (renderMs > 22) {
          yieldTimer = window.setTimeout(() => {
            if (!disposed && activeRef.current && !document.hidden) {
              rafId = requestAnimationFrame(tick);
            } else {
              loopScheduled = false;
            }
          }, Math.min(64, Math.round(renderMs * 0.55)));
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };

      const wakeLoop = () => {
        if (disposed || loopScheduled || !activeRef.current || document.hidden) return;
        loopScheduled = true;
        prevTime = performance.now();
        rafId = requestAnimationFrame(tick);
      };
      wakeLoopRef.current = wakeLoop;

      const onVisibilityChange = () => {
        if (!document.hidden && activeRef.current) {
          wakeLoop();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      const tick = (now: number) => {
        if (disposed) return;
        if (!activeRef.current || document.hidden) {
          loopScheduled = false;
          return;
        }
        const turnaroundMs = now - prevTime;
        const dt = Math.min(0.05, Math.max(0.004, turnaroundMs / 1000));
        prevTime = now;

        if (pointerRef.current) {
          if (!smoothPointerRef.current) {
            smoothPointerRef.current = { ...pointerRef.current };
          } else {
            smoothPointerRef.current.x += (pointerRef.current.x - smoothPointerRef.current.x) * 0.14;
            smoothPointerRef.current.y += (pointerRef.current.y - smoothPointerRef.current.y) * 0.14;
          }
        } else {
          smoothPointerRef.current = null;
        }

        const beforeLen = stateRef.current.letters.length;
        stateRef.current = pruneFinishedLetters(stateRef.current, now);

        const stamps = stampedFlowersRef.current;
        const beforeStamps = stamps.length;
        let sw = 0;
        for (let i = 0; i < stamps.length; i++) {
          const sf = stamps[i];
          if (!(sf.status === 'withering' && now - sf.witherAt >= WITHER_DURATION_MS)) {
            stamps[sw++] = sf;
          }
        }
        stamps.length = sw;

        if (stateRef.current.letters.length !== beforeLen || sw !== beforeStamps) {
          runLayout();
          syncMetrics();
        }

        const glide = 1 - Math.exp(-15 * dt);
        fontSizeRef.current += (targetFontSizeRef.current - fontSizeRef.current) * glide;
        for (const letter of stateRef.current.letters) {
          if (letter.status === 'active') {
            if (letter.layoutInitialized) {
              letter.x += (letter.targetX - letter.x) * glide;
              letter.y += (letter.targetY - letter.y) * glide;
            }
            const k = 108;
            const damp = 14.2;
            letter.recoilVx += (-k * letter.recoilX - damp * letter.recoilVx) * dt;
            letter.recoilVy += (-k * letter.recoilY - damp * letter.recoilVy) * dt;
            letter.recoilX += letter.recoilVx * dt;
            letter.recoilY += letter.recoilVy * dt;
          } else {
            letter.recoilX = 0;
            letter.recoilY = 0;
            letter.recoilVx = 0;
            letter.recoilVy = 0;
          }

          for (const stem of letter.stems) {
            stem.swayVel += (-22 * stem.swayOffset - 5.2 * stem.swayVel) * dt;
            stem.swayOffset += stem.swayVel * dt;
          }
        }

        const maxH = sizeRef.current.h + 60;
        const petals = petalsRef.current;
        let pw = 0;
        for (let i = 0; i < petals.length; i++) {
          const p = petals[i];
          p.life += 1;
          p.vy += 0.028;
          p.vx *= 0.992;
          p.x += p.vx + Math.sin(p.life * 0.056 + p.flip) * 0.56;
          p.y += p.vy;
          p.rot += p.vRot * 0.85;
          p.flip += p.vFlip;
          if (p.life < p.maxLife && p.y < maxH) {
            petals[pw++] = p;
          }
        }
        petals.length = pw;

        const ash = witherAshRef.current;
        let aw = 0;
        for (let i = 0; i < ash.length; i++) {
          const p = ash[i];
          p.life += 1;
          p.vy += p.kind === 'shard' ? 0.024 : 0.006;
          p.vx *= 0.992;
          p.x += p.vx + Math.sin(p.life * 0.042 + p.swirlPhase) * 0.44;
          p.y += p.vy;
          p.rot += p.vRot * 0.68;
          if (p.life < p.maxLife && p.y < maxH) {
            ash[aw++] = p;
          }
        }
        ash.length = aw;

        const isCompactViewport = sizeRef.current.w < 640;
        const maxMotes = isCompactViewport ? 12 : 28;
        if (
          perchesRef.current.length > 0 &&
          settingsRef.current.glow > 0.08 &&
          now - lastMoteSpawnRef.current > (isCompactViewport ? 340 : 190) &&
          motesRef.current.length < maxMotes
        ) {
          lastMoteSpawnRef.current = now;
          const pick = perchesRef.current[Math.floor(Math.random() * perchesRef.current.length)];
          const isBokeh = Math.random() < 0.34;
          motesRef.current.push({
            x: pick.x + (Math.random() - 0.5) * pick.flowerSize * 1.6,
            y: pick.y + (Math.random() - 0.5) * pick.flowerSize * 1.3,
            vx: (Math.random() - 0.5) * 0.28,
            vy: -0.24 - Math.random() * 0.38,
            radius: isBokeh ? 2.1 + Math.random() * 1.4 : 1.05 + Math.random() * 1.0,
            phase: Math.random() * Math.PI * 2,
            life: 0,
            maxLife: 120 + Math.random() * 85,
            color:
              Math.random() < 0.58
                ? displayPaletteRef.current.line
                : Math.random() < 0.72
                  ? displayPaletteRef.current.flower
                  : displayPaletteRef.current.stem,
          });
        }

        const motes = motesRef.current;
        let mw = 0;
        for (let i = 0; i < motes.length; i++) {
          const m = motes[i];
          m.life += 1;
          m.x += m.vx + Math.sin(m.life * 0.04 + m.phase) * 0.26;
          m.y += m.vy;
          if (m.life < m.maxLife) {
            motes[mw++] = m;
          }
        }
        motes.length = mw;

        const sparks = sparksRef.current;
        let spw = 0;
        for (let i = 0; i < sparks.length; i++) {
          const s = sparks[i];
          if (now - s.createdAt < 380) {
            sparks[spw++] = s;
          }
        }
        sparks.length = spw;

        const bflies = butterfliesRef.current;
        let bw = 0;
        const viewW = sizeRef.current.w;
        const viewH = sizeRef.current.h;
        for (let i = 0; i < bflies.length; i++) {
          const b = bflies[i];
          if (b.state !== 'leave' && b.targetId) {
            const livePerch = perchesRef.current.find((p) => p.id === b.targetId);
            if (livePerch) {
              b.targetX = livePerch.x;
              b.targetY = livePerch.y - livePerch.flowerSize * 0.35;
            }
          }

          let keep = true;
          if (b.state === 'arrive') {
            const dx = b.targetX - b.x;
            const dy = b.targetY - b.y;
            const dist = Math.hypot(dx, dy);
            if (dist < 10) {
              b.state = 'perch';
              b.stateAt = now;
              b.vx = 0;
              b.vy = 0;
            } else {
              const speed = Math.min(3.8, Math.max(1.15, dist * 0.042));
              const wingLift = Math.sin(b.flapPhase) * 0.48;
              const desiredVx = (dx / dist) * speed + Math.sin(now * 0.0055 + b.id) * 0.52;
              const desiredVy = (dy / dist) * speed - wingLift + Math.cos(now * 0.0048 + b.id) * 0.36;
              b.vx += (desiredVx - b.vx) * 0.095;
              b.vy += (desiredVy - b.vy) * 0.095;
              b.x += b.vx;
              b.y += b.vy;
              const desiredAng = Math.atan2(b.vy, b.vx);
              let diff = desiredAng - b.angle;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              b.angle += diff * 0.16;
            }
            b.flapPhase += dt * 18.5;
            if (Math.random() < 0.22 && motes.length < maxMotes + 8) {
              motes.push({
                x: b.x + (Math.random() - 0.5) * b.size * 0.7,
                y: b.y + (Math.random() - 0.5) * b.size * 0.7,
                vx: -b.vx * 0.15 + (Math.random() - 0.5) * 0.3,
                vy: 0.12 + Math.random() * 0.25,
                radius: 0.9 + Math.random() * 1.1,
                phase: Math.random() * Math.PI * 2,
                life: 0,
                maxLife: 45 + Math.random() * 35,
                color: b.hueTint,
              });
            }
          } else if (b.state === 'perch') {
            b.x += (b.targetX - b.x) * 0.12;
            b.y += (b.targetY - b.y) * 0.12;
            b.flapPhase += dt * (2.6 + Math.max(0, Math.sin(now * 0.0018 + b.id)) * 2.2);
            if (now - b.stateAt > 6800) {
              b.state = 'leave';
              b.stateAt = now;
              b.targetX = b.x < viewW * 0.5 ? -80 : viewW + 80;
              b.targetY = Math.max(-60, b.y - 180);
            }
          } else {
            const dx = b.targetX - b.x;
            const dy = b.targetY - b.y;
            const dist = Math.hypot(dx, dy) || 1;
            const wingLift = Math.sin(b.flapPhase) * 0.42;
            b.vx += ((dx / dist) * 4.2 - b.vx) * 0.08;
            b.vy += ((dy / dist) * 4.2 - wingLift - b.vy) * 0.08;
            b.x += b.vx;
            b.y += b.vy;
            b.angle = Math.atan2(b.vy, b.vx);
            b.flapPhase += dt * 20.5;
            if (b.x < -90 || b.x > viewW + 90 || b.y < -90 || b.y > viewH + 90) {
              keep = false;
            }
          }
          if (keep) bflies[bw++] = b;
        }
        bflies.length = bw;

        // Smoothly interpolate theme colors across the entire botanical canvas
        let isPaletteTransitioning = false;
        const tr = paletteTransitionRef.current;
        if (tr) {
          const rawT = Math.max(0, Math.min(1, (now - tr.startAt) / tr.durationMs));
          if (rawT >= 1) {
            displayPaletteRef.current = tr.to;
            paletteTransitionRef.current = null;
          } else {
            const easeT = 1 - Math.pow(1 - rawT, 3);
            displayPaletteRef.current = interpolatePalette(tr.from, tr.to, easeT);
            isPaletteTransitioning = true;
          }
        } else {
          displayPaletteRef.current = paletteRef.current;
        }

        const frameStart = performance.now();
        renderGardenFrame({
          ctx,
          width: viewW,
          height: viewH,
          now,
          fontSize: fontSizeRef.current,
          letters: stateRef.current.letters,
          palette: displayPaletteRef.current,
          settings: settingsRef.current,
          pointer: smoothPointerRef.current,
          petals,
          motes,
          sparks,
          butterflies: bflies,
          stampedFlowers: stamps,
          witherAsh: ash,
          celebrateAt: celebrateAtRef.current,
          perchesOut: perchesRef.current,
          paintBackground: false,
          isPaletteTransitioning,
        });

        scheduleNext(performance.now() - frameStart);
      };

      if (activeRef.current && !document.hidden) {
        loopScheduled = true;
        rafId = requestAnimationFrame(tick);
      }

      return () => {
        bootCancelled = true;
        disposed = true;
        wakeLoopRef.current = null;
        cancelAnimationFrame(rafId);
        clearTimeout(yieldTimer);
        clearTimeout(singleClickTimerRef.current);
        demoTimers.forEach((t) => clearTimeout(t));
        window.removeEventListener('resize', handleResize);
        window.visualViewport?.removeEventListener('resize', handleResize);
        window.visualViewport?.removeEventListener('scroll', handleResize);
        document.documentElement.style.setProperty('--tg-kb-inset', '0px');
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointerleave', onPointerLeave);
        document.removeEventListener('visibilitychange', onVisibilityChange);
      };
    }, []);

    // Resume animation loop and resnap layout cleanly whenever canvas becomes active again
    useEffect(() => {
      if (active) {
        runLayout(true);
        wakeLoopRef.current?.();
      }
    }, [active]);

    const handleMobileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
      if (composingRef.current) return;
      const val = e.target.value;
      if (val.length === 0) {
        dispatchInputKey('Backspace');
      } else {
        const clean = val.replaceAll(SENTINEL, '');
        for (const ch of clean) {
          if (ch === '\n' || ch === '\r') dispatchInputKey('Enter');
          else dispatchInputKey(ch);
        }
      }
      e.target.value = SENTINEL;
    };

    const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
      inputRef.current?.focus({ preventScroll: true });
      const cx = e.clientX;
      const cy = e.clientY;
      clearTimeout(singleClickTimerRef.current);
      if (perchesRef.current.length > 0 && modeRef.current === 'type') {
        singleClickTimerRef.current = window.setTimeout(() => {
          spawnButterfly(cx, cy);
        }, 230);
      }
    };

    const handleCanvasDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      clearTimeout(singleClickTimerRef.current);
      bloomFlowerAtPoint(e.clientX, e.clientY);
    };

    const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.pointerType === 'mouse') return;
      const now = performance.now();
      const prev = lastTapRef.current;
      const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
      if (now - prev.time < 340 && dist < 40) {
        clearTimeout(singleClickTimerRef.current);
        bloomFlowerAtPoint(e.clientX, e.clientY);
        lastTapRef.current = { time: 0, x: 0, y: 0 };
      } else {
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
    };

    return (
      <div
        data-testid="type-canvas-stage"
        data-letter-count={metrics.activeLetterCount}
        data-garden-count={metrics.gardenCount}
        data-word-count={metrics.wordCount}
        data-stamped-count={metrics.stampedCount}
        data-demo={metrics.isDemo ? 'true' : 'false'}
        className="fixed inset-0 cursor-text touch-manipulation transition-opacity duration-200 ease-out"
        style={{
          opacity: active ? 1 : 0,
          visibility: active ? 'visible' : 'hidden',
          pointerEvents: active ? 'auto' : 'none',
        }}
        onClick={handleCanvasClick}
        onDoubleClick={handleCanvasDoubleClick}
        onPointerUp={handleStagePointerUp}
      >
        <canvas
          ref={canvasRef}
          data-testid="type-canvas"
          className="absolute inset-0 block h-full w-full"
        />

        {metrics.activeLetterCount === 0 && !metrics.isDemo && mode === 'type' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6">
            <div className="text-center">
              <p
                className="font-display text-3xl font-bold tracking-tight transition-[color,opacity] duration-500 sm:text-5xl"
                style={{ color: palette.text, opacity: 0.22 }}
              >
                type to grow
              </p>
              <p
                className="mt-3 text-xs tracking-[0.06em] transition-[color,opacity] duration-500"
                style={{ color: palette.text, opacity: 0.42 }}
              >
                space cuts · backspace withers · enter clears
              </p>
            </div>
          </div>
        )}

        {metrics.activeLetterCount === 0 && mode === 'speed' && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 pt-24">
            <p
              className="font-display text-2xl font-bold tracking-tight transition-[color,opacity] duration-500 sm:text-4xl"
              style={{ color: palette.text, opacity: 0.18 }}
            >
              start typing the sentence above
            </p>
          </div>
        )}

        <input
          ref={inputRef}
          type="text"
          inputMode="text"
          enterKeyHint="done"
          defaultValue={SENTINEL}
          onChange={handleMobileInput}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={(e) => {
            composingRef.current = false;
            const target = e.currentTarget;
            const clean = target.value.replaceAll(SENTINEL, '');
            for (const ch of clean) {
              dispatchInputKey(ch);
            }
            target.value = SENTINEL;
          }}
          aria-label="Type to grow a garden"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          className="pointer-events-none fixed left-0 top-0 h-px w-px border-0 bg-transparent p-0 text-base text-transparent opacity-0 caret-transparent"
        />
      </div>
    );
  }
);
