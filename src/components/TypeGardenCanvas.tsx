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
  type RoseHole,
  type ShearSpark,
  type StampedFlower,
  type WaterDrop,
  type WaterSplash,
  type WateringToolState,
  type WitherAshParticle,
  WATER_GRAVITY,
  WATER_JET_SPEED,
  WITHER_DURATION_MS,
  addLetterToGarden,
  addSpaceToGarden,
  applyWaterAtPoint,
  clearGarden,
  createInitialGardenState,
  createStampedFlower,
  emitWaterStreamFromHoles,
  evalCubicBezier,
  findBestPerch,
  getGardenMetrics,
  getWateringCanPose,
  getWateringCanRoseHoles,
  pruneFinishedLetters,
  rebuildGardenForDensity,
  stepWaterParticles,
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
  ensureGoogleFontLoaded,
  getCanvasFont,
  interpolatePalette,
} from '../engine/palettes';
import { soundEngine } from '../engine/soundEngine';
import {
  type ExportFormatId,
  prepareExportScene,
} from '../engine/exportFormats';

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
  insertSpace: () => void;
  spaceCut: () => void;
  backspaceWither: () => void;
  enterClear: () => void;
  witherForNewSentence: () => void;
  resetImmediate: () => void;
  saveTypeSession: () => void;
  restoreTypeSession: () => void;
  celebrateCompletion: () => void;
  exportPNG: (formatId?: ExportFormatId) => void;
  exportSVG: (formatId?: ExportFormatId) => void;
  focusInput: () => void;
  getCurrentText: () => string;
  getExportSnapshot: () => {
    letters: GardenState['letters'];
    stampedFlowers: StampedFlower[];
    width: number;
    height: number;
  };
}

interface TypeGardenCanvasProps {
  palette: GardenPalette;
  settings: GardenSettings;
  mode: 'type' | 'speed' | 'poster';
  wateringMode?: boolean;
  paused?: boolean;
  speedSentence?: string;
  onSpeedKey?: (key: string) => void;
  onTextChange?: (text: string) => void;
  onReady?: () => void;
}

export const TypeGardenCanvas = forwardRef<TypeGardenCanvasHandle, TypeGardenCanvasProps>(
  function TypeGardenCanvas(
    {
      palette,
      settings,
      mode,
      wateringMode = false,
      paused = false,
      speedSentence,
      onSpeedKey,
      onTextChange,
      onReady,
    },
    ref
  ) {
    const stageRef = useRef<HTMLDivElement | null>(null);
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
    const wateringModeRef = useRef(wateringMode);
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
    wateringModeRef.current = wateringMode;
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
    const waterDropsRef = useRef<WaterDrop[]>([]);
    const waterSplashesRef = useRef<WaterSplash[]>([]);
    const wateringToolRef = useRef<WateringToolState>({
      x: 0,
      y: 0,
      pouring: false,
      tilt: -0.12,
      visible: false,
      isTouch: false,
      vx: 0,
      vy: 0,
      pourBlend: 0,
    });
    const isPouringRef = useRef(false);
    const waterEmitAccumRef = useRef(0);
    const waterApplyAccumRef = useRef(0);
    const waterSeedRef = useRef(1);
    const roseHolesRef = useRef<RoseHole[]>([]);
    const lastReportedTextRef = useRef('');
    const stampedIdRef = useRef(1);
    const singleClickTimerRef = useRef<number>(0);
    const lastTapRef = useRef<{ time: number; x: number; y: number }>({ time: 0, x: 0, y: 0 });
    const perchesRef = useRef<PerchPoint[]>([]);
    const butterflyIdRef = useRef(1);
    const celebrateAtRef = useRef<number>(0);
    const composingRef = useRef(false);
    const lastMoteSpawnRef = useRef(0);
    const wakeLoopRef = useRef<((immediate?: boolean) => void) | null>(null);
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
      stemCount: 0,
      branchCount: 0,
      stampedCount: 0,
      isDemo: true,
    });

    const syncMetrics = () => {
      const m = getGardenMetrics(stateRef.current);
      const stamps = stampedFlowersRef.current;
      let activeStamps = 0;
      for (let i = 0; i < stamps.length; i++) {
        if (stamps[i].status === 'active') activeStamps++;
      }
      let stemCount = 0;
      let branchCount = 0;
      const letters = stateRef.current.letters;
      for (let i = 0; i < letters.length; i++) {
        const l = letters[i];
        if (l.status === 'active') {
          stemCount += l.stems.length;
          for (let j = 0; j < l.stems.length; j++) {
            if (l.stems[j].parentStemId != null) branchCount++;
          }
        }
      }
      const nextIsDemo = stateRef.current.isDemo;
      setMetrics((prev) => {
        if (
          prev.activeLetterCount === m.activeLetterCount &&
          prev.gardenCount === m.gardenCount &&
          prev.wordCount === m.wordCount &&
          prev.stemCount === stemCount &&
          prev.branchCount === branchCount &&
          prev.stampedCount === activeStamps &&
          prev.isDemo === nextIsDemo
        ) {
          return prev;
        }
        return {
          activeLetterCount: m.activeLetterCount,
          gardenCount: m.gardenCount,
          wordCount: m.wordCount,
          stemCount,
          branchCount,
          stampedCount: activeStamps,
          isDemo: nextIsDemo,
        };
      });
      if (modeRef.current === 'type' && onTextChangeRef.current) {
        const trimmed = m.text.trim();
        if (trimmed.length > 0 && trimmed !== lastReportedTextRef.current) {
          lastReportedTextRef.current = trimmed;
          onTextChangeRef.current(trimmed);
        }
      }
    };

    const getSafeInsets = (w: number): SafeInsets => {
      const isNarrow = w < 640;
      const isTablet = !isNarrow && w < 1024;
      const isSpeed = modeRef.current === 'speed';
      const kb = isNarrow ? keyboardInsetRef.current : 0;
      if (isSpeed) {
        return {
          top: isNarrow ? 192 : isTablet ? 176 : 168,
          bottom: (isNarrow ? 156 : isTablet ? 124 : 112) + kb,
          horizontal: isNarrow ? 22 : isTablet ? Math.max(40, w * 0.075) : Math.max(56, w * 0.10),
        };
      }
      return {
        top: isNarrow ? 72 : isTablet ? 82 : 88,
        bottom: (isNarrow ? 160 : isTablet ? 120 : 108) + kb,
        horizontal: isNarrow ? 22 : isTablet ? Math.max(40, w * 0.075) : Math.max(56, w * 0.10),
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
      const prevLen = stateRef.current.letters.length;
      const { state } = addLetterToGarden(
        stateRef.current,
        char,
        anchors,
        now,
        settingsRef.current
      );
      stateRef.current = state;
      const pan = (((state.letters.length % 7) - 3) / 3) * 0.24;
      soundEngine.playTypeAndGrow(char, pan);
      const newest = state.letters.length > prevLen ? state.letters[state.letters.length - 1] : null;
      if (newest && newest.stems.some((s) => s.hasFlower)) {
        soundEngine.playFlowerBloom(0.62, 0.34, pan);
      }
      runLayout();
      syncMetrics();
      wakeLoopRef.current?.();
    };

    const handleInsertSpace = () => {
      const now = performance.now();
      if (stateRef.current.isDemo) {
        stateRef.current = { ...stateRef.current, isDemo: false };
      }

      const { state } = addSpaceToGarden(stateRef.current, now);
      stateRef.current = state;
      soundEngine.playSpace();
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

      const { state, withered } = witherLastLetter(stateRef.current, now);
      stateRef.current = state;
      if (withered) {
        soundEngine.playWither();
      }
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
      let hadActive = false;
      for (let i = 0; i < stateRef.current.letters.length; i++) {
        if (stateRef.current.letters[i].status === 'active') {
          hadActive = true;
          emitPetalsFromLetter(i, 3);
        }
      }
      if (hadActive || stampedFlowersRef.current.some((s) => s.status === 'active')) {
        soundEngine.playClearAll();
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
      let hadActive = false;
      for (let i = 0; i < stateRef.current.letters.length; i++) {
        if (stateRef.current.letters[i].status === 'active') {
          hadActive = true;
          emitPetalsFromLetter(i, 3);
        }
      }
      if (hadActive) {
        soundEngine.playClearAll();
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
      const pan = Math.max(-0.34, Math.min(0.34, (x / Math.max(1, sizeRef.current.w) - 0.5) * 0.7));
      soundEngine.playBloomPop(true, pan);
      syncMetrics();
      wakeLoopRef.current?.();
    };

    const dispatchInputKey = (key: string) => {
      if (modeRef.current === 'speed' && onSpeedKeyRef.current) {
        onSpeedKeyRef.current(key);
        return;
      }
      if (key === 'Enter') handleEnterClear();
      else if (key === 'Backspace') handleBackspaceWither();
      else if (key === ' ') handleInsertSpace();
      else if (key.length === 1) handleTypeChar(key);
    };

    useImperativeHandle(ref, () => ({
      typeChar: handleTypeChar,
      insertSpace: handleInsertSpace,
      spaceCut: handleInsertSpace,
      backspaceWither: handleBackspaceWither,
      enterClear: handleEnterClear,
      witherForNewSentence: handleWitherForNewSentence,
      resetImmediate: handleResetImmediate,
      saveTypeSession: handleSaveTypeSession,
      restoreTypeSession: handleRestoreTypeSession,
      celebrateCompletion: () => {
        const now = performance.now();
        celebrateAtRef.current = now;
        soundEngine.playCelebration();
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
      exportPNG: (formatId: ExportFormatId = 'canvas') => {
        const cv = canvasRef.current;
        if (!cv) return;
        const measureCtx = cv.getContext('2d');
        if (!measureCtx) return;

        const now = performance.now();
        const scene = prepareExportScene({
          ctx: measureCtx,
          letters: stateRef.current.letters,
          stampedFlowers: stampedFlowersRef.current,
          sourceWidth: sizeRef.current.w,
          sourceHeight: sizeRef.current.h,
          formatId,
          fontId: settingsRef.current.fontId,
          italic: settingsRef.current.italic,
          settings: settingsRef.current,
          now,
        });

        const out = document.createElement('canvas');
        const scale =
          formatId === 'canvas'
            ? Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
            : scene.pixelRatio;
        out.width = Math.round(scene.width * scale);
        out.height = Math.round(scene.height * scale);
        const ctx = out.getContext('2d');
        if (!ctx) return;
        ctx.scale(scale, scale);

        const isSameCanvas = formatId === 'canvas';
        renderGardenFrame({
          ctx,
          width: scene.width,
          height: scene.height,
          now,
          fontSize: scene.fontSize,
          letters: scene.letters,
          palette: paletteRef.current,
          settings: { ...settingsRef.current, boil: false },
          pointer: null,
          petals: isSameCanvas ? petalsRef.current : [],
          motes: isSameCanvas ? motesRef.current : [],
          sparks: [],
          butterflies: isSameCanvas ? butterfliesRef.current : [],
          stampedFlowers: scene.stampedFlowers,
          witherAsh: [],
          paintBackground: true,
        });

        const filename = `type-garden-${scene.fileSlug}-${scene.width}x${scene.height}.png`;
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
      exportSVG: (formatId: ExportFormatId = 'canvas') => {
        const cv = canvasRef.current;
        const measureCtx = cv?.getContext('2d');
        const now = performance.now();

        let targetW = sizeRef.current.w;
        let targetH = sizeRef.current.h;
        let targetFs = fontSizeRef.current;
        let targetLetters = stateRef.current.letters;
        let targetStamps = stampedFlowersRef.current;
        let slug = 'canvas';

        if (measureCtx) {
          const scene = prepareExportScene({
            ctx: measureCtx,
            letters: stateRef.current.letters,
            stampedFlowers: stampedFlowersRef.current,
            sourceWidth: sizeRef.current.w,
            sourceHeight: sizeRef.current.h,
            formatId,
            fontId: settingsRef.current.fontId,
            italic: settingsRef.current.italic,
            settings: settingsRef.current,
            now,
          });
          targetW = scene.width;
          targetH = scene.height;
          targetFs = scene.fontSize;
          targetLetters = scene.letters;
          targetStamps = scene.stampedFlowers;
          slug = scene.fileSlug;
        }

        const svg = buildGardenSVG(
          targetW,
          targetH,
          targetFs,
          targetLetters,
          paletteRef.current,
          settingsRef.current,
          now,
          targetStamps
        );
        const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.style.display = 'none';
        link.download = `type-garden-${slug}-${targetW}x${targetH}.svg`;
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
      getExportSnapshot: () => ({
        letters: stateRef.current.letters.filter((l) => l.status === 'active'),
        stampedFlowers: stampedFlowersRef.current.filter((sf) => sf.status === 'active'),
        width: sizeRef.current.w,
        height: sizeRef.current.h,
      }),
    }));

    // Re-layout when switching modes, sentence, font family, or italic style
    useEffect(() => {
      ensureGoogleFontLoaded(settings.fontId);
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

    // Sync flower collection choice live across all existing blooms, side blossoms & stamped flowers
    useEffect(() => {
      const style = settings.flowerStyle;
      const letters = stateRef.current.letters;
      for (const l of letters) {
        for (const s of l.stems) {
          s.flowerVariant =
            style === 'wildflower' ? WILD_ORDER[s.id % WILD_ORDER.length] : style;
          if (s.sideFlowers) {
            for (let i = 0; i < s.sideFlowers.length; i++) {
              const sf = s.sideFlowers[i];
              sf.variant =
                style === 'wildflower' ? WILD_ORDER[(s.id + i + 1) % WILD_ORDER.length] : style;
            }
          }
        }
      }
      for (const sf of stampedFlowersRef.current) {
        sf.flowerVariant =
          style === 'wildflower' ? WILD_ORDER[sf.id % WILD_ORDER.length] : style;
      }
      wakeLoopRef.current?.(true);
    }, [settings.flowerStyle]);

    // Immediately render at full speed whenever visual palette or tuning sliders change
    useEffect(() => {
      wakeLoopRef.current?.(true);
    }, [
      palette.id,
      settings.textStyle,
      settings.glow,
      settings.vinesEnabled,
      settings.boil,
      settings.boilStrength,
    ]);

    // Live-update foliage density & max length randomness across ALL active letters immediately as sliders move
    const densityMountedRef = useRef(false);
    useEffect(() => {
      if (!densityMountedRef.current) {
        densityMountedRef.current = true;
        return;
      }
      const changed = rebuildGardenForDensity(
        stateRef.current,
        settings.density,
        settingsRef.current,
        (ch) =>
          contourCacheRef.current.getAnchors(
            ch,
            settingsRef.current.fontId,
            settingsRef.current.italic
          ),
        performance.now()
      );
      if (changed) {
        soundEngine.playGrowRustle();
        wakeLoopRef.current?.();
        syncMetrics();
      }
    }, [settings.density, settings.vineLength]);

    // Main canvas lifecycle, visualViewport mobile keyboard tracking, and animation loop
    useEffect(() => {
      const cv = canvasRef.current;
      if (!cv) return;
      const ctx = cv.getContext('2d');
      if (!ctx) return;

      const isCoarsePointer =
        typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

      const handleResize = () => {
        // Match canvas backing buffer strictly to its rendered CSS box so mobile keyboards NEVER stretch text
        const rect = cv.getBoundingClientRect();
        const w = Math.max(1, Math.round(rect.width || window.innerWidth));
        const h = Math.max(1, Math.round(rect.height || window.innerHeight));
        const rawDpr = window.devicePixelRatio || 1;
        const dpr =
          w < 640 || isCoarsePointer
            ? Math.min(1.5, rawDpr)
            : w < 1024
              ? Math.min(1.65, rawDpr)
              : Math.min(2, rawDpr);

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
              const { state } = addSpaceToGarden(stateRef.current, now);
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

      ensureGoogleFontLoaded(settingsRef.current.fontId);
      const fontSpec = getCanvasFont(120, settingsRef.current.fontId, settingsRef.current.italic);
      const fontReadyPromise =
        typeof document !== 'undefined' && document.fonts
          ? Promise.race([
              document.fonts.load(fontSpec).catch(() => undefined),
              new Promise<void>((resolve) => {
                const tid = window.setTimeout(resolve, 380);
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

        if (wateringModeRef.current) {
          const isTouch = e.pointerType !== 'mouse';
          const targetEl = e.target as Node | null;
          const overStage =
            targetEl === canvasRef.current || targetEl === stageRef.current || isPouringRef.current;
          const tool = wateringToolRef.current;
          tool.isTouch = isTouch;
          if (overStage) {
            const nextX = e.clientX + (isTouch ? 52 : 54);
            const nextY = e.clientY - (isTouch ? 80 : 72);
            if (tool.visible) {
              const dx = nextX - tool.x;
              const dy = nextY - tool.y;
              tool.vx = (tool.vx ?? 0) * 0.55 + dx * 18;
              tool.vy = (tool.vy ?? 0) * 0.55 + dy * 18;
            }
            tool.visible = true;
            // Position can up-right of target so tilted rose head pours directly onto cursor/finger
            tool.x = nextX;
            tool.y = nextY;
            wakeLoop(true);
          } else if (!isTouch) {
            tool.visible = false;
          }
          return;
        }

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
        if (!isPouringRef.current) {
          wateringToolRef.current.visible = false;
        }
      };
      const onPointerUp = (e: PointerEvent) => {
        if (isPouringRef.current) {
          isPouringRef.current = false;
          wateringToolRef.current.pouring = false;
          soundEngine.stopWatering();
          if (e.pointerType && e.pointerType !== 'mouse') {
            wateringToolRef.current.visible = false;
          }
        }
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
      let isYieldScheduled = false;
      let disposed = false;
      let loopScheduled = false;
      let prevTime = performance.now();

      const scheduleNext = (renderMs: number, isIdle: boolean) => {
        if (disposed || !activeRef.current || document.hidden) {
          loopScheduled = false;
          isYieldScheduled = false;
          return;
        }
        loopScheduled = true;
        const isMobile = sizeRef.current.w < 640;
        const yieldThreshold = isMobile ? 10 : 14;
        if (renderMs > yieldThreshold) {
          isYieldScheduled = true;
          yieldTimer = window.setTimeout(() => {
            isYieldScheduled = false;
            if (!disposed && activeRef.current && !document.hidden) {
              rafId = requestAnimationFrame(tick);
            } else {
              loopScheduled = false;
            }
          }, Math.min(54, Math.round(renderMs * 0.62)));
        } else if (isIdle) {
          // Gentle ~32fps ambient cadence when scene is settled at rest (cuts mobile CPU & battery nearly in half)
          isYieldScheduled = true;
          const idleDelay = isMobile ? 30 : 26;
          yieldTimer = window.setTimeout(() => {
            isYieldScheduled = false;
            if (!disposed && activeRef.current && !document.hidden) {
              rafId = requestAnimationFrame(tick);
            } else {
              loopScheduled = false;
            }
          }, idleDelay);
        } else {
          isYieldScheduled = false;
          rafId = requestAnimationFrame(tick);
        }
      };

      const wakeLoop = (immediate = false) => {
        if (disposed || !activeRef.current || document.hidden) return;
        if (loopScheduled) {
          if (immediate && isYieldScheduled) {
            clearTimeout(yieldTimer);
            isYieldScheduled = false;
            prevTime = performance.now();
            rafId = requestAnimationFrame(tick);
          }
          return;
        }
        loopScheduled = true;
        isYieldScheduled = false;
        prevTime = performance.now();
        rafId = requestAnimationFrame(tick);
      };
      wakeLoopRef.current = wakeLoop;

      const onVisibilityChange = () => {
        if (document.hidden) {
          // Drop transient water/spark particles when tab goes to background to keep memory lean
          waterDropsRef.current.length = 0;
          waterSplashesRef.current.length = 0;
          sparksRef.current.length = 0;
        } else if (activeRef.current) {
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

          const waterGlide = 1 - Math.exp(-4.2 * dt);
          for (const stem of letter.stems) {
            stem.swayVel += (-22 * stem.swayOffset - 5.2 * stem.swayVel) * dt;
            stem.swayOffset += stem.swayVel * dt;
            const targetW = stem.targetWaterLevel ?? 0;
            const curW = stem.waterLevel ?? 0;
            if (Math.abs(targetW - curW) > 0.0005) {
              stem.waterLevel = curW + (targetW - curW) * waterGlide;
            }
          }
        }

        // Smooth watering can pouring tilt, inertia decay, parabolic water stream, splashes & botanical growth
        const tool = wateringToolRef.current;
        const pouringNow = wateringModeRef.current && isPouringRef.current && tool.visible;
        tool.pouring = pouringNow;
        const velDecay = Math.exp(-10 * dt);
        tool.vx = (tool.vx ?? 0) * velDecay;
        tool.vy = (tool.vy ?? 0) * velDecay;
        const targetTilt = pouringNow ? -0.64 : -0.12;
        tool.tilt += (targetTilt - tool.tilt) * (1 - Math.exp(-14 * dt));
        const targetPourBlend = pouringNow ? 1 : 0;
        tool.pourBlend = (tool.pourBlend ?? 0) + (targetPourBlend - (tool.pourBlend ?? 0)) * (1 - Math.exp(-15 * dt));

        const wDrops = waterDropsRef.current;
        const wSplashes = waterSplashesRef.current;
        const isNarrowScreen = sizeRef.current.w < 640;
        const maxDrops = isNarrowScreen ? 52 : 116;
        if (pouringNow) {
          const pose = getWateringCanPose(tool, now);
          const holes = getWateringCanRoseHoles(
            pose.x,
            pose.y,
            pose.tilt,
            pose.scale,
            roseHolesRef.current
          );
          waterEmitAccumRef.current += dt;
          const emitInterval = isNarrowScreen ? 0.032 : 0.02;
          if (waterEmitAccumRef.current >= emitInterval && wDrops.length < maxDrops) {
            waterEmitAccumRef.current = 0;
            emitWaterStreamFromHoles(
              holes,
              isNarrowScreen ? 3 : 5,
              waterSeedRef.current++,
              wDrops
            );
          }

          waterApplyAccumRef.current += dt;
          if (waterApplyAccumRef.current >= 0.072) {
            waterApplyAccumRef.current = 0;
            // Exact parabolic landing spot from the center brass perforation (lands directly at cursor/finger)
            const centerHole = holes[2];
            const tLand = 0.20;
            const landX = centerHole.x + centerHole.dirX * WATER_JET_SPEED * tLand;
            const landY = centerHole.y + centerHole.dirY * WATER_JET_SPEED * tLand + 0.5 * WATER_GRAVITY * tLand * tLand;
            const res = applyWaterAtPoint(
              stateRef.current,
              fontSizeRef.current,
              landX,
              landY,
              now,
              settingsRef.current,
              (ch) =>
                contourCacheRef.current.getAnchors(
                  ch,
                  settingsRef.current.fontId,
                  settingsRef.current.italic
                )
            );
            if (res.impactPoints.length > 0) {
              for (let ip = 0; ip < res.impactPoints.length; ip++) {
                const pt = res.impactPoints[ip];
                if (wSplashes.length < 52) {
                  wSplashes.push({
                    x: pt.x + (Math.random() - 0.5) * 14,
                    y: pt.y + (Math.random() - 0.5) * 10,
                    vx: 0,
                    vy: 0,
                    radius: 3,
                    maxRadius: 16 + Math.random() * 15,
                    life: 0,
                    maxLife: 0.38 + Math.random() * 0.16,
                    kind: 'ring',
                  });
                  for (let sd = 0; sd < 2; sd++) {
                    wSplashes.push({
                      x: pt.x + (Math.random() - 0.5) * 10,
                      y: pt.y + (Math.random() - 0.5) * 8,
                      vx: (Math.random() - 0.5) * 92,
                      vy: -48 - Math.random() * 64,
                      radius: 1.45 + Math.random() * 1.15,
                      maxRadius: 2.6,
                      life: 0,
                      maxLife: 0.28 + Math.random() * 0.15,
                      kind: 'droplet',
                    });
                  }
                }
                const moteBurst =
                  res.branchedCount > 0 ||
                  res.bloomedCount > 0 ||
                  res.leavesAddedCount > 0 ||
                  res.sideFlowersAddedCount > 0
                    ? 2
                    : 1;
                for (let mb = 0; mb < moteBurst; mb++) {
                  if (motesRef.current.length < (sizeRef.current.w < 640 ? 22 : 44) && Math.random() < 0.65) {
                    motesRef.current.push({
                      x: pt.x + (Math.random() - 0.5) * 20,
                      y: pt.y + (Math.random() - 0.5) * 14,
                      vx: (Math.random() - 0.5) * 0.55,
                      vy: -0.52 - Math.random() * 0.72,
                      radius: 1.35 + Math.random() * 1.35,
                      phase: Math.random() * Math.PI * 2,
                      life: 0,
                      maxLife: 58 + Math.random() * 36,
                      color: mb === 0 ? '#7DD3FC' : displayPaletteRef.current.line,
                    });
                  }
                }
              }
            }
            if (res.hydratedCount > 0 || res.sproutedCount > 0) {
              soundEngine.playWaterDroplet();
            }
            if (res.bloomedCount > 0 || res.sideFlowersAddedCount > 0) {
              soundEngine.playFlowerBloom(0.84);
              soundEngine.playBloomPop(false);
            } else if (res.branchedCount > 0 || res.sproutedCount > 0 || res.leavesAddedCount > 0) {
              soundEngine.playGrowRustle();
            }
            if (
              res.sproutedCount > 0 ||
              res.bloomedCount > 0 ||
              res.branchedCount > 0 ||
              res.leavesAddedCount > 0 ||
              res.sideFlowersAddedCount > 0
            ) {
              syncMetrics();
            }
          }
        }
        if (wDrops.length > 0 || wSplashes.length > 0) {
          stepWaterParticles(wDrops, wSplashes, dt, sizeRef.current.h + 40);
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
        const maxMotes = isCompactViewport ? 10 : 28;
        if (
          perchesRef.current.length > 0 &&
          settingsRef.current.glow > 0.08 &&
          now - lastMoteSpawnRef.current > (isCompactViewport ? 380 : 190) &&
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
          pointer: wateringModeRef.current ? null : smoothPointerRef.current,
          petals,
          motes,
          sparks,
          butterflies: bflies,
          stampedFlowers: stamps,
          witherAsh: ash,
          waterDrops: wDrops,
          waterSplashes: wSplashes,
          wateringTool: wateringModeRef.current ? tool : null,
          celebrateAt: celebrateAtRef.current,
          perchesOut: perchesRef.current,
          paintBackground: false,
          isPaletteTransitioning,
        });

        let hasActiveMotion =
          pouringNow ||
          wDrops.length > 0 ||
          wSplashes.length > 0 ||
          petals.length > 0 ||
          ash.length > 0 ||
          sparks.length > 0 ||
          bflies.length > 0 ||
          motes.length > 0 ||
          isPaletteTransitioning ||
          pointerRef.current !== null ||
          Math.abs(targetFontSizeRef.current - fontSizeRef.current) > 0.35 ||
          (celebrateAtRef.current > 0 && now - celebrateAtRef.current < 2600);

        if (!hasActiveMotion) {
          const letters = stateRef.current.letters;
          for (let i = 0; i < letters.length && !hasActiveMotion; i++) {
            const l = letters[i];
            if (
              l.status !== 'active' ||
              now - l.createdAt < 1800 ||
              Math.abs(l.x - l.targetX) > 0.35 ||
              Math.abs(l.y - l.targetY) > 0.35 ||
              Math.abs(l.recoilX) > 0.15 ||
              Math.abs(l.recoilY) > 0.15
            ) {
              hasActiveMotion = true;
              break;
            }
            for (let si = 0; si < l.stems.length; si++) {
              const st = l.stems[si];
              if (
                Math.abs(st.swayOffset) > 0.004 ||
                Math.abs((st.targetWaterLevel ?? 0) - (st.waterLevel ?? 0)) > 0.008 ||
                (st.lastWateredAt && now - st.lastWateredAt < 1500) ||
                (st.growthPulseAt && now - st.growthPulseAt < 900) ||
                (st.bloomUnlockedAt && now - st.bloomUnlockedAt < 900)
              ) {
                hasActiveMotion = true;
                break;
              }
            }
          }
        }

        scheduleNext(performance.now() - frameStart, !hasActiveMotion);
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
        soundEngine.stopWatering();
        contourCacheRef.current.dispose();
        petalsRef.current.length = 0;
        motesRef.current.length = 0;
        sparksRef.current.length = 0;
        witherAshRef.current.length = 0;
        waterDropsRef.current.length = 0;
        waterSplashesRef.current.length = 0;
        butterfliesRef.current.length = 0;
        cv.width = 0;
        cv.height = 0;
      };
    }, []);

    // Resume animation loop and resnap layout cleanly whenever canvas becomes active again
    useEffect(() => {
      if (active) {
        runLayout(true);
        wakeLoopRef.current?.();
      }
    }, [active]);

    // Cleanly reset watering tool state when watering mode is turned off
    useEffect(() => {
      if (!wateringMode) {
        isPouringRef.current = false;
        wateringToolRef.current.pouring = false;
        wateringToolRef.current.visible = false;
        soundEngine.stopWatering();
      } else {
        inputRef.current?.blur();
      }
    }, [wateringMode]);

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

    const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      if (!wateringModeRef.current || modeRef.current !== 'type') return;
      e.preventDefault();
      inputRef.current?.blur();
      const isTouch = e.pointerType !== 'mouse';
      isPouringRef.current = true;
      soundEngine.startWatering();
      waterApplyAccumRef.current = 0.075; // Apply water immediately on press
      const tool = wateringToolRef.current;
      tool.visible = true;
      tool.pouring = true;
      tool.isTouch = isTouch;
      tool.x = e.clientX + (isTouch ? 52 : 54);
      tool.y = e.clientY - (isTouch ? 80 : 72);
      wakeLoopRef.current?.(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
      if (wateringModeRef.current) return;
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
      if (wateringModeRef.current) return;
      e.preventDefault();
      clearTimeout(singleClickTimerRef.current);
      bloomFlowerAtPoint(e.clientX, e.clientY);
    };

    const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
      if (wateringModeRef.current) {
        isPouringRef.current = false;
        wateringToolRef.current.pouring = false;
        soundEngine.stopWatering();
        if (e.pointerType !== 'mouse') {
          wateringToolRef.current.visible = false;
        }
        return;
      }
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

    const isWateringActive = wateringMode && mode === 'type';

    return (
      <div
        ref={stageRef}
        data-testid="type-canvas-stage"
        data-letter-count={metrics.activeLetterCount}
        data-garden-count={metrics.gardenCount}
        data-word-count={metrics.wordCount}
        data-stem-count={metrics.stemCount}
        data-branch-count={metrics.branchCount}
        data-stamped-count={metrics.stampedCount}
        data-watering={isWateringActive ? 'true' : 'false'}
        data-demo={metrics.isDemo ? 'true' : 'false'}
        className={`fixed inset-0 transition-opacity duration-200 ease-out ${
          isWateringActive ? 'cursor-watering touch-none select-none' : 'cursor-text touch-manipulation'
        }`}
        style={{
          opacity: active ? 1 : 0,
          visibility: active ? 'visible' : 'hidden',
          pointerEvents: active ? 'auto' : 'none',
        }}
        onPointerDown={handleStagePointerDown}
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
                backspace withers · enter clears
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
