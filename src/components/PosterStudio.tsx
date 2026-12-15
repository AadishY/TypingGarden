import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Pause, Play, RefreshCw } from 'lucide-react';
import {
  type Butterfly,
  type FallingPetal,
  type GardenLetter,
  type GardenSettings,
  type PerchPoint,
  type PollenMote,
  type ShearSpark,
  type WaterDrop,
  type WaterSplash,
  addLetterToGarden,
  addSpaceToGarden,
  createInitialGardenState,
} from '../engine/gardenLogic';
import {
  GlyphContourCache,
  computeGardenLayout,
} from '../engine/glyphSampler';
import {
  buildGardenSVG,
  renderGardenFrame,
} from '../engine/canvasRenderer';
import { encodeAnimatedGif } from '../engine/gifEncoder';
import { buildStandaloneHtml } from '../engine/standaloneHtml';
import { soundEngine } from '../engine/soundEngine';
import {
  FLOWER_STYLES,
  FONT_OPTIONS,
  MOTION_PRESETS,
  PALETTES,
  TEXT_STYLE_OPTIONS,
  type FlowerStyle,
  type FontFamilyId,
  type GardenPalette,
  type GlassThemeTokens,
  type MotionPreset,
  type TextRenderStyle,
  ensureGoogleFontLoaded,
  getCanvasFont,
  interpolatePalette,
  preloadAllGoogleFonts,
} from '../engine/palettes';
import {
  EXPORT_FORMAT_PRESETS,
  type ExportFormatId,
  prepareExportScene,
} from '../engine/exportFormats';

interface PosterStudioProps {
  text: string;
  onTextChange: (next: string) => void;
  paletteIndex: number;
  onPaletteChange: (idx: number) => void;
  palette: GardenPalette;
  glass: GlassThemeTokens;
  settings: GardenSettings;
  onSettingsChange: (patch: Partial<GardenSettings>) => void;
}

const EMPTY_MOTES: PollenMote[] = [];
const EMPTY_SPARKS: ShearSpark[] = [];

export function PosterStudio({
  text,
  onTextChange,
  paletteIndex,
  onPaletteChange,
  palette,
  glass,
  settings,
  onSettingsChange,
}: PosterStudioProps) {
  const [presetId, setPresetId] = useState<MotionPreset['id']>('breathe');
  const [seed, setSeed] = useState(7);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [fontsExpanded, setFontsExpanded] = useState(false);
  const [stillFormat, setStillFormat] = useState<ExportFormatId>('1:1');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contourCacheRef = useRef(new GlyphContourCache());
  const lettersRef = useRef<GardenLetter[]>([]);
  const fontSizeRef = useRef(155);
  const perchesRef = useRef<PerchPoint[]>([]);
  const loopPetalsRef = useRef<FallingPetal[]>([]);
  const loopMotesRef = useRef<PollenMote[]>([]);
  const loopDropsRef = useRef<WaterDrop[]>([]);
  const loopSplashesRef = useRef<WaterSplash[]>([]);
  const visitorFliesRef = useRef<Butterfly[]>([]);
  const previewSizeRef = useRef<number>(
    typeof window !== 'undefined' && window.innerWidth < 768 ? 720 : 1080
  );

  const activePreset = MOTION_PRESETS.find((p) => p.id === presetId) ?? MOTION_PRESETS[0];

  const paletteRef = useRef(palette);
  const displayPaletteRef = useRef(palette);
  const paletteTransitionRef = useRef<{
    from: GardenPalette;
    to: GardenPalette;
    startAt: number;
    durationMs: number;
  } | null>(null);
  const settingsRef = useRef(settings);
  const presetRef = useRef(activePreset);
  const busyRef = useRef(false);
  const pausedRef = useRef(false);
  const pausedPhaseRef = useRef(0);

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
  presetRef.current = activePreset;
  busyRef.current = busy;
  pausedRef.current = paused;

  // Rebuild deterministic poster garden whenever words, seed, density, or flower style change
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const rebuild = () => {
      const phrase = (text || 'in bloom').slice(0, 48);
      let gState = createInitialGardenState();
      const baseTime = 0;

      for (const ch of phrase) {
        if (ch === ' ') {
          gState = addSpaceToGarden(gState, baseTime).state;
        } else {
          const anchors = contourCacheRef.current.getAnchors(
            ch,
            settingsRef.current.fontId,
            settingsRef.current.italic
          );
          gState = addLetterToGarden(
            gState,
            ch,
            anchors,
            baseTime,
            settingsRef.current,
            seed
          ).state;
        }
      }

      // Reset recoil so poster layout sits crisp and centered
      for (const l of gState.letters) {
        l.recoilX = 0;
        l.recoilY = 0;
      }

      const layout = computeGardenLayout(
        ctx,
        gState.letters,
        1080,
        1080,
        true,
        undefined,
        undefined,
        settingsRef.current.fontId,
        settingsRef.current.italic
      );
      fontSizeRef.current = layout.fontSize;
      lettersRef.current = gState.letters;
    };

    rebuild();
    preloadAllGoogleFonts();
    ensureGoogleFontLoaded(settingsRef.current.fontId);

    if (document.fonts) {
      document.fonts
        .load(getCanvasFont(140, settingsRef.current.fontId, settingsRef.current.italic))
        .then(() => {
          contourCacheRef.current.clear();
          rebuild();
        })
        .catch(() => {});
    }
  }, [text, seed, settings.density, settings.vineLength, settings.flowerStyle, settings.fontId, settings.italic]);

  const renderPosterPhase = (
    targetCtx: CanvasRenderingContext2D,
    size: number,
    phase: number,
    now: number,
    preset: MotionPreset,
    collectPerches = false
  ) => {
    const scale = size / 1080;
    targetCtx.save();
    targetCtx.scale(scale, scale);

    // Compute orbiting light for 'reach' preset
    let lightPos: { x: number; y: number } | null = null;
    if (preset.id === 'reach') {
      const theta = phase * Math.PI * 2;
      lightPos = {
        x: 540 + Math.cos(theta) * 350,
        y: 440 + Math.sin(theta * 2) * 180,
      };
    }

    // Compute swirling seamless-loop petals for 'drift' preset (reusing scratch array)
    const loopPetals = loopPetalsRef.current;
    loopPetals.length = 0;
    if (preset.id === 'drift') {
      const pal = paletteRef.current;
      for (let i = 0; i < 18; i++) {
        const p = (phase + i / 18) % 1;
        const xBase = ((i * 197 + 90) % 980) + 50;
        loopPetals.push({
          x: xBase + Math.sin(p * Math.PI * 2 + i) * 70,
          y: -40 + p * 1160,
          vx: 0,
          vy: 0,
          size: 9 + (i % 4) * 3.5,
          rot: p * Math.PI * 4 + i,
          vRot: 0,
          flip: p * Math.PI * 6 + i * 0.7,
          vFlip: 0,
          alpha: Math.sin(p * Math.PI) * 0.9,
          life: p * 100,
          maxLife: 100,
          color: pal.flower,
          lineColor: pal.line,
        });
      }
    }

    // Compute looping butterfly visitor for 'visit' preset (reusing scratch array)
    const visitorFlies = visitorFliesRef.current;
    visitorFlies.length = 0;
    if (preset.id === 'visit' && perchesRef.current.length > 0) {
      const perch = perchesRef.current[Math.floor(perchesRef.current.length * 0.55)];
      let bx = -60;
      let by = 240;
      let flapPhase = phase * Math.PI * 46;
      let angle = 0;

      if (phase < 0.30) {
        const t = phase / 0.30;
        const ease = 1 - Math.pow(1 - t, 3);
        bx = -70 + (perch.x + 70) * ease;
        by = 220 + (perch.y - 220) * ease - Math.sin(t * Math.PI) * 90;
        angle = Math.atan2(perch.y - 220, perch.x + 70);
      } else if (phase < 0.72) {
        bx = perch.x;
        by = perch.y - perch.flowerSize * 0.3;
        flapPhase = phase * Math.PI * 12;
        angle = -0.35;
      } else {
        const t = (phase - 0.72) / 0.28;
        const ease = t * t;
        bx = perch.x + (1160 - perch.x) * ease;
        by = perch.y - 260 * ease - Math.sin(t * Math.PI) * 60;
        angle = -0.3;
      }

      visitorFlies.push({
        id: 999,
        x: bx,
        y: by,
        vx: 0,
        vy: 0,
        targetId: perch.id,
        targetX: perch.x,
        targetY: perch.y,
        state: 'perch',
        stateAt: 0,
        flapPhase,
        size: 22,
        hueTint: paletteRef.current.line,
        angle,
      });
    }

    // Compute glowing Lissajous fireflies for 'firefly' preset (100% seamless loop)
    const loopMotes = loopMotesRef.current;
    loopMotes.length = 0;
    if (preset.id === 'firefly') {
      const pal = paletteRef.current;
      const theta = phase * Math.PI * 2;
      for (let i = 0; i < 18; i++) {
        const cx = 140 + ((i * 211 + 67) % 800);
        const cy = 180 + ((i * 157 + 113) % 720);
        const rx = 55 + (i % 4) * 28;
        const ry = 38 + ((i + 1) % 3) * 26;
        const hx = 1 + (i % 2);
        const hy = 1 + ((i + 1) % 3);
        const shift = i * 0.72;
        const lifeFrac = (phase * 2 + i * 0.17) % 1;
        loopMotes.push({
          x: cx + Math.sin(theta * hx + shift) * rx,
          y: cy + Math.cos(theta * hy + shift * 1.3) * ry,
          vx: 0,
          vy: 0,
          radius: 2.0 + (i % 3) * 0.55,
          life: 8 + lifeFrac * 84,
          maxLife: 100,
          color: i % 3 === 0 ? '#FDE68A' : i % 2 === 0 ? pal.line : pal.flower,
          phase: i * 1.15,
        });
      }
    }

    // Compute seamless diagonal spring rain droplets + splash rings for 'rain' preset
    const loopDrops = loopDropsRef.current;
    const loopSplashes = loopSplashesRef.current;
    loopDrops.length = 0;
    loopSplashes.length = 0;
    if (preset.id === 'rain') {
      for (let i = 0; i < 26; i++) {
        const p = (phase * 3 + i / 26) % 1;
        const startX = 110 + ((i * 193 + 47) % 980);
        const startY = -60 + ((i * 89) % 180);
        loopDrops.push({
          x: startX - p * 120,
          y: startY + p * 1140,
          vx: -46,
          vy: 380,
          radius: 1.55 + (i % 3) * 0.32,
          alpha: 0.78,
          life: 0.12 + p * 0.76,
          maxLife: 1.0,
          stretch: 2.35 + (i % 2) * 0.45,
        });
      }
      for (let i = 0; i < 8; i++) {
        const sp = (phase * 3 + i * 0.125) % 1;
        const sx = 170 + ((i * 179 + 95) % 740);
        const sy = 560 + ((i * 131 + 40) % 340);
        loopSplashes.push({
          x: sx,
          y: sy,
          vx: 0,
          vy: 0,
          radius: 4 + sp * (20 + (i % 3) * 5),
          maxRadius: 28,
          life: sp * 0.48,
          maxLife: 0.52,
          kind: 'ring',
        });
      }
    }

    const pal = collectPerches ? displayPaletteRef.current : paletteRef.current;
    let isPaletteTransitioning = false;
    let backdropTransition: { from: GardenPalette; to: GardenPalette; progress: number } | undefined;
    if (collectPerches) {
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
          backdropTransition = { from: tr.from, to: tr.to, progress: easeT };
        }
      } else {
        displayPaletteRef.current = paletteRef.current;
      }
    }
    const renderPalette = collectPerches ? displayPaletteRef.current : pal;

    renderGardenFrame({
      ctx: targetCtx,
      width: 1080,
      height: 1080,
      now,
      fontSize: fontSizeRef.current,
      letters: lettersRef.current,
      palette: renderPalette,
      settings: settingsRef.current,
      pointer: null,
      petals: loopPetals,
      motes: loopMotes,
      sparks: EMPTY_SPARKS,
      butterflies: visitorFlies,
      waterDrops: loopDrops.length > 0 ? loopDrops : undefined,
      waterSplashes: loopSplashes.length > 0 ? loopSplashes : undefined,
      posterMotion: {
        preset: preset.id,
        phase,
        lightPos,
      },
      perchesOut: collectPerches ? perchesRef.current : undefined,
      paintBackground: true,
      isPaletteTransitioning,
      backdropTransition,
    });

    targetCtx.restore();
  };

  // Continuous loop renderer (720px on compact mobile viewports for 2.25x faster fill, 1080px on desktop)
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const syncPreviewResolution = () => {
      const target = window.innerWidth < 768 ? 720 : 1080;
      previewSizeRef.current = target;
      if (cv.width !== target || cv.height !== target) {
        cv.width = target;
        cv.height = target;
      }
    };
    syncPreviewResolution();
    window.addEventListener('resize', syncPreviewResolution, { passive: true });

    let rafId = 0;
    let yieldTimer = 0;
    let disposed = false;
    let scheduled = true;
    let accumPhaseMs = 0;
    let prevT = performance.now();

    const loop = (now: number) => {
      if (disposed) return;
      if (document.hidden) {
        scheduled = false;
        return;
      }
      if (busyRef.current) {
        prevT = now;
        yieldTimer = window.setTimeout(() => {
          if (!disposed && !document.hidden) rafId = requestAnimationFrame(loop);
          else scheduled = false;
        }, 80);
        return;
      }
      const preset = presetRef.current;
      const dtMs = Math.min(80, Math.max(0, now - prevT));
      prevT = now;
      if (!pausedRef.current) {
        accumPhaseMs = (accumPhaseMs + dtMs) % preset.durationMs;
        pausedPhaseRef.current = accumPhaseMs / preset.durationMs;
      }
      const phase = pausedPhaseRef.current;

      const frameStart = performance.now();
      renderPosterPhase(ctx, previewSizeRef.current, phase, now, preset, true);
      const renderMs = performance.now() - frameStart;

      if (renderMs > 22 || pausedRef.current) {
        yieldTimer = window.setTimeout(() => {
          if (!disposed && !document.hidden) rafId = requestAnimationFrame(loop);
          else scheduled = false;
        }, pausedRef.current ? 120 : Math.min(54, Math.round(renderMs * 0.55)));
      } else {
        rafId = requestAnimationFrame(loop);
      }
    };

    const onVisibilityChange = () => {
      if (!document.hidden && !scheduled && !disposed) {
        scheduled = true;
        prevT = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = requestAnimationFrame(loop);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(yieldTimer);
      window.removeEventListener('resize', syncPreviewResolution);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      contourCacheRef.current.dispose();
      loopPetalsRef.current.length = 0;
      loopMotesRef.current.length = 0;
      loopDropsRef.current.length = 0;
      loopSplashesRef.current.length = 0;
      visitorFliesRef.current.length = 0;
      perchesRef.current.length = 0;
      cv.width = 0;
      cv.height = 0;
    };
  }, []);

  const downloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.style.display = 'none';
    link.download = filename;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  };

  const exportPosterPNG = () => {
    const cv = canvasRef.current;
    if (!cv) return;
    const measureCtx = cv.getContext('2d');
    if (!measureCtx) return;

    const now = performance.now();
    const scene = prepareExportScene({
      ctx: measureCtx,
      letters: lettersRef.current,
      stampedFlowers: [],
      sourceWidth: 1080,
      sourceHeight: 1080,
      formatId: stillFormat === 'canvas' ? '1:1' : stillFormat,
      fontId: settingsRef.current.fontId,
      italic: settingsRef.current.italic,
      settings: settingsRef.current,
      now,
    });

    const off = document.createElement('canvas');
    const scale = scene.pixelRatio;
    off.width = Math.round(scene.width * scale);
    off.height = Math.round(scene.height * scale);
    const octx = off.getContext('2d');
    if (!octx) return;
    octx.scale(scale, scale);

    renderGardenFrame({
      ctx: octx,
      width: scene.width,
      height: scene.height,
      now,
      fontSize: scene.fontSize,
      letters: scene.letters,
      palette: paletteRef.current,
      settings: { ...settingsRef.current, boil: false },
      pointer: null,
      petals: [],
      motes: EMPTY_MOTES,
      sparks: EMPTY_SPARKS,
      butterflies: [],
      paintBackground: true,
    });

    const filename = `type-garden-poster-${scene.fileSlug}-${scene.width}x${scene.height}.png`;
    if (off.toBlob) {
      off.toBlob((blob) => {
        if (blob && blob.size > 0) {
          downloadBlob(blob, filename);
          setStatus(`Saved ${scene.width} × ${scene.height} PNG`);
        } else {
          const link = document.createElement('a');
          link.download = filename;
          link.href = off.toDataURL('image/png');
          link.click();
          setStatus(`Saved ${scene.width} × ${scene.height} PNG`);
        }
      }, 'image/png');
    } else {
      const link = document.createElement('a');
      link.download = filename;
      link.href = off.toDataURL('image/png');
      link.click();
      setStatus(`Saved ${scene.width} × ${scene.height} PNG`);
    }
  };

  const exportPosterSVG = () => {
    const cv = canvasRef.current;
    const measureCtx = cv?.getContext('2d');
    const now = performance.now();
    const targetFormat = stillFormat === 'canvas' ? '1:1' : stillFormat;

    if (measureCtx) {
      const scene = prepareExportScene({
        ctx: measureCtx,
        letters: lettersRef.current,
        stampedFlowers: [],
        sourceWidth: 1080,
        sourceHeight: 1080,
        formatId: targetFormat,
        fontId: settingsRef.current.fontId,
        italic: settingsRef.current.italic,
        settings: settingsRef.current,
        now,
      });
      const svg = buildGardenSVG(
        scene.width,
        scene.height,
        scene.fontSize,
        scene.letters,
        palette,
        settings,
        now
      );
      const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
      downloadBlob(blob, `type-garden-poster-${scene.fileSlug}-${scene.width}x${scene.height}.svg`);
      setStatus(`Saved ${scene.width} × ${scene.height} SVG`);
      return;
    }

    const svg = buildGardenSVG(
      1080,
      1080,
      fontSizeRef.current,
      lettersRef.current,
      palette,
      settings,
      now
    );
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, `type-garden-poster-${seed}.svg`);
    setStatus('Saved vector SVG');
  };

  const exportPosterHTML = () => {
    soundEngine.playUiTick();
    const targetFormat = stillFormat === 'canvas' ? '1:1' : stillFormat;
    const html = buildStandaloneHtml({
      text: text.trim() || 'in bloom',
      paletteIndex,
      flowerStyle: settingsRef.current.flowerStyle,
      fontId: settingsRef.current.fontId,
      textStyle: settingsRef.current.textStyle,
      italic: settingsRef.current.italic,
      glow: settingsRef.current.glow,
      density: settingsRef.current.density,
      vinesEnabled: settingsRef.current.vinesEnabled,
      vineLength: settingsRef.current.vineLength,
      boil: settingsRef.current.boil,
      boilStrength: settingsRef.current.boilStrength,
      formatId: targetFormat,
      letters: lettersRef.current,
      sourceWidth: 1080,
      sourceHeight: 1080,
      seedOffset: seed,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const slug = targetFormat.replace(':', 'x');
    downloadBlob(blob, `type-garden-poster-${slug}.html`);
    setStatus(`Saved ${targetFormat} HTML embed`);
  };

  const exportPosterGIF = async () => {
    busyRef.current = true;
    setBusy(true);
    setStatus('Rendering smooth GIF frames…');
    try {
      const gifSize = 440;
      const preset = presetRef.current;
      // Silky 20 FPS (50ms/frame) seamless loop with frame-delta compression
      const delayMs = 50;
      const frameCount = Math.min(44, Math.max(30, Math.round(preset.durationMs / 100)));
      const off = document.createElement('canvas');
      off.width = gifSize;
      off.height = gifSize;
      const octx = off.getContext('2d', { willReadFrequently: true });
      if (!octx) throw new Error('Canvas unavailable');

      const frames: Uint8ClampedArray[] = [];
      for (let i = 0; i < frameCount; i++) {
        const phase = i / frameCount;
        renderPosterPhase(octx, gifSize, phase, 1000 + i * delayMs, preset, false);
        frames.push(octx.getImageData(0, 0, gifSize, gifSize).data);
        if (i % 8 === 7) {
          setStatus(`Rendering GIF ${Math.round(((i + 1) / frameCount) * 80)}%…`);
          await new Promise((r) => window.setTimeout(r, 0));
        }
      }

      setStatus('Compressing smooth 20fps GIF…');
      await new Promise((r) => window.setTimeout(r, 0));

      const bytes = encodeAnimatedGif({
        width: gifSize,
        height: gifSize,
        frames,
        delayMs,
        palette: paletteRef.current,
      });

      const blob = new Blob([bytes.slice()], { type: 'image/gif' });
      downloadBlob(blob, `type-garden-${preset.id}.gif`);
      setStatus(`Exported ${gifSize} × ${gifSize} · 20fps GIF`);
    } catch {
      setStatus('Could not encode GIF loop');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const exportPosterVideo = async () => {
    if (typeof MediaRecorder === 'undefined') {
      setStatus('Video recording not supported in this browser');
      return;
    }

    // Prefer fully compliant WebM codecs first on Chromium/Firefox, falling back to MP4 on Safari
    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
      'video/mp4;codecs=avc1.42E01E',
      'video/mp4',
    ];
    const mime = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';

    const preset = presetRef.current;
    const recSize = 720; // Crisp even dimensions for universal H.264 / VP8 / VP9 hardware compatibility
    const recCanvas = document.createElement('canvas');
    recCanvas.width = recSize;
    recCanvas.height = recSize;
    // Attach off-screen to DOM so Chromium's compositor flushes every painted frame to captureStream
    recCanvas.style.position = 'fixed';
    recCanvas.style.left = '-9999px';
    recCanvas.style.top = '0';
    recCanvas.style.width = '1px';
    recCanvas.style.height = '1px';
    recCanvas.style.opacity = '0.01';
    recCanvas.style.pointerEvents = 'none';
    document.body.appendChild(recCanvas);

    const recCtx = recCanvas.getContext('2d');
    if (!recCtx) {
      document.body.removeChild(recCanvas);
      setStatus('Canvas unavailable for video');
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setStatus(`Recording ${(preset.durationMs / 1000).toFixed(0)}s loop…`);

    let stream: MediaStream | null = null;
    try {
      // Paint frame 0 before starting captureStream so the initial keyframe is always crisp
      renderPosterPhase(recCtx, recSize, 0, 1000, preset, false);

      stream = recCanvas.captureStream(30);
      const videoTrack = stream.getVideoTracks()[0] as
        | (MediaStreamTrack & { requestFrame?: () => void })
        | undefined;
      videoTrack?.requestFrame?.();

      const recorderOptions: MediaRecorderOptions = mime
        ? { mimeType: mime, videoBitsPerSecond: 6_000_000 }
        : { videoBitsPerSecond: 6_000_000 };
      const recorder = new MediaRecorder(stream, recorderOptions);
      const chunks: Blob[] = [];

      const stoppedPromise = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };
        recorder.onerror = () => reject(new Error('MediaRecorder error'));
        recorder.onstop = () => {
          const finalType = recorder.mimeType || mime || 'video/webm';
          const blob = new Blob(chunks, { type: finalType });
          resolve(blob);
        };
      });

      // Use a 250ms timeslice so encoded chunks stream steadily into memory
      recorder.start(250);

      const fps = 30;
      const frameIntervalMs = 1000 / fps;
      const totalFrames = Math.max(45, Math.round((preset.durationMs / 1000) * fps));

      for (let f = 0; f <= totalFrames; f++) {
        const phase = Math.min(0.999, f / totalFrames);
        const virtualNow = 1000 + f * frameIntervalMs;
        renderPosterPhase(recCtx, recSize, phase, virtualNow, preset, false);
        videoTrack?.requestFrame?.();

        if (f % 6 === 0) {
          setStatus(`Recording loop ${Math.min(99, Math.round((f / totalFrames) * 100))}%…`);
        }
        await new Promise((r) => window.setTimeout(r, frameIntervalMs));
      }

      if (recorder.state === 'recording') {
        try {
          recorder.requestData();
        } catch {
          // Ignore browsers that disallow requestData right before stop
        }
        await new Promise((r) => window.setTimeout(r, 120));
        recorder.stop();
      }

      const blob = await stoppedPromise;
      if (!blob || blob.size < 512) {
        throw new Error('Empty video buffer');
      }

      const actualMime = blob.type || mime || 'video/webm';
      const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
      downloadBlob(blob, `type-garden-${preset.id}.${ext}`);
      setStatus(`Exported ${recSize} × ${recSize} ${ext.toUpperCase()} loop`);
    } catch {
      setStatus('Could not record video loop');
    } finally {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      if (recCanvas.parentNode) {
        recCanvas.parentNode.removeChild(recCanvas);
      }
      busyRef.current = false;
      setBusy(false);
    }
  };

  const panelVars: CSSProperties = {
    backgroundColor: glass.isLightBg ? 'rgba(255, 255, 255, 0.44)' : 'rgba(10, 10, 14, 0.48)',
    borderColor: glass.border,
    color: glass.textPrimary,
    ['--glass-highlight' as string]: glass.highlight,
    ['--glass-edge' as string]: glass.edge,
    ['--glass-sheen-top' as string]: glass.sheenTop,
    ['--glass-sheen-bottom' as string]: glass.sheenBottom,
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] } }}
      exit={{ opacity: 0, transition: { duration: 0.14, ease: [0.22, 1, 0.36, 1] } }}
      aria-label="Poster studio"
      className="fixed inset-0 z-20 flex h-[100dvh] flex-col overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(300px,356px)_minmax(0,1fr)] md:overflow-hidden"
    >
      {/* Left Liquid Glass Control Panel */}
      <aside
        className="tg-scroll order-2 flex flex-col gap-5 border-t p-5 pb-10 backdrop-blur-md transition-[background-color,border-color,color] duration-500 ease-out md:order-1 md:h-full md:gap-6 md:overflow-y-auto md:overscroll-contain md:border-t-0 md:border-r md:p-6 md:pt-16 md:pb-6 md:backdrop-blur-2xl"
        style={panelVars}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="font-display text-3xl font-bold tracking-tight">Poster</h1>
            <p className="mt-1 text-xs tracking-[0.04em] transition-colors duration-500" style={{ color: glass.textMuted }}>
              1080 × 1080 · {(activePreset.durationMs / 1000).toFixed(0)}s loop
            </p>
          </div>
          <button
            type="button"
            aria-pressed={paused}
            aria-label={paused ? 'Play poster loop' : 'Pause poster loop'}
            onClick={() => {
              soundEngine.playUiTick();
              setPaused((prev) => !prev);
            }}
            className="liquid-glass-button mt-1 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs whitespace-nowrap"
            style={{
              borderColor: glass.border,
              backgroundColor: 'transparent',
              color: glass.textPrimary,
            }}
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span>{paused ? 'Play' : 'Pause'}</span>
          </button>
        </div>

        {/* Words input */}
        <div className="flex flex-col gap-2.5">
          <label
            htmlFor="poster-words"
            className="text-xs tracking-[0.06em] transition-colors duration-500"
            style={{ color: glass.textMuted }}
          >
            Words
          </label>
          <input
            id="poster-words"
            type="text"
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            spellCheck={false}
            placeholder="in bloom"
            className="font-display w-full rounded-xl border px-3.5 py-2.5 text-2xl font-bold outline-none transition-[background-color,border-color,color] duration-500 ease-out"
            style={{
              backgroundColor: glass.isLightBg ? 'rgba(255,255,255,0.65)' : 'rgba(0,0,0,0.5)',
              borderColor: glass.border,
              color: glass.textPrimary,
            }}
          />
          <button
            type="button"
            onClick={() => {
              soundEngine.playUiTick();
              setSeed((s) => s + 1);
            }}
            className="liquid-glass-button inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs tracking-[0.04em]"
            style={{
              borderColor: glass.border,
              backgroundColor: 'transparent',
              color: glass.textPrimary,
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Regrow garden</span>
          </button>
        </div>

        {/* Flower collection (12 Botanical & Doodle styles) */}
        <div className="flex flex-col gap-2.5">
          <div
            className="flex items-center justify-between text-xs tracking-[0.06em] transition-colors duration-500"
            style={{ color: glass.textMuted }}
          >
            <span>Flower collection</span>
            <span className="text-[10.5px] opacity-80">{FLOWER_STYLES.length} styles</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {FLOWER_STYLES.map((st) => {
              const active = settings.flowerStyle === st.id;
              const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
              return (
                <button
                  key={st.id}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  onClick={() => onSettingsChange({ flowerStyle: st.id as FlowerStyle })}
                  className="liquid-glass-button cursor-pointer rounded-xl border px-2.5 py-1.5 text-center text-xs whitespace-nowrap"
                  style={{
                    borderColor: active ? glass.borderStrong : glass.border,
                    backgroundColor: active ? glass.surfaceActive : 'transparent',
                    color: active ? activeText : glass.textPrimary,
                  }}
                >
                  {st.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Typeface (Expandable Arrow Button for all 14 fonts) & 8 Letter Styles */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span
              className="text-xs tracking-[0.06em] transition-colors duration-500"
              style={{ color: glass.textMuted }}
            >
              Typeface &amp; style
            </span>
            <button
              type="button"
              aria-expanded={fontsExpanded}
              aria-label={fontsExpanded ? 'Show fewer fonts' : 'Show all fonts'}
              onClick={() => setFontsExpanded((prev) => !prev)}
              className="liquid-glass-button inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px]"
              data-active={fontsExpanded ? 'true' : 'false'}
              style={{
                borderColor: fontsExpanded ? glass.borderStrong : glass.border,
                backgroundColor: fontsExpanded ? glass.surfaceHover : 'transparent',
                color: glass.textPrimary,
              }}
            >
              <span>{fontsExpanded ? 'Less' : `All ${FONT_OPTIONS.length}`}</span>
              <ChevronDown
                className="h-3 w-3 transition-transform duration-200"
                style={{ transform: fontsExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
              />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(fontsExpanded ? FONT_OPTIONS : FONT_OPTIONS.slice(0, 6)).map((f) => {
              const active = settings.fontId === f.id;
              const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
              return (
                <button
                  key={f.id}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  onClick={() => onSettingsChange({ fontId: f.id as FontFamilyId })}
                  className="liquid-glass-button cursor-pointer rounded-xl border px-2.5 py-1 text-xs"
                  style={{
                    borderColor: active ? glass.borderStrong : glass.border,
                    backgroundColor: active ? glass.surfaceActive : 'transparent',
                    color: active ? activeText : glass.textPrimary,
                    fontFamily: f.family,
                  }}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {TEXT_STYLE_OPTIONS.map((opt) => {
              const active = settings.textStyle === opt.id;
              const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
              const isOptical = opt.id === 'prism' || opt.id === 'chrome';
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-active={active ? 'true' : 'false'}
                  onClick={() => onSettingsChange({ textStyle: opt.id as TextRenderStyle })}
                  className="liquid-glass-button cursor-pointer rounded-xl border py-1.5 text-center text-[10.5px] whitespace-nowrap"
                  style={{
                    borderColor: active
                      ? glass.borderStrong
                      : isOptical
                        ? glass.isLightBg
                          ? 'rgba(56,189,248,0.34)'
                          : 'rgba(155,225,255,0.38)'
                        : glass.border,
                    backgroundColor: active ? glass.surfaceActive : 'transparent',
                    color: active ? activeText : glass.textMuted,
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Motion presets */}
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs tracking-[0.06em] transition-colors duration-500" style={{ color: glass.textMuted }}>
            <span>Motion</span>
            <span className="text-[10.5px] opacity-80">{MOTION_PRESETS.length} loops</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {MOTION_PRESETS.map((p) => {
              const active = p.id === presetId;
              const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
              const activeSub = glass.isLightBg ? 'rgba(255,255,255,0.86)' : 'rgba(10,10,10,0.78)';
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={active}
                  data-active={active ? 'true' : 'false'}
                  onClick={() => {
                    soundEngine.playUiTick();
                    setPresetId(p.id);
                    if (paused) setPaused(false);
                  }}
                  className="liquid-glass-button flex cursor-pointer flex-col gap-1 rounded-xl border px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2"
                  style={{
                    borderColor: active ? glass.borderStrong : glass.border,
                    backgroundColor: active ? glass.surfaceActive : 'transparent',
                    color: active ? activeText : glass.textPrimary,
                  }}
                >
                  <span className="text-xs font-medium whitespace-nowrap">{p.label}</span>
                  <span
                    className="text-[11px] whitespace-nowrap transition-colors duration-500"
                    style={{ color: active ? activeSub : glass.textMuted }}
                  >
                    {p.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Palette cards */}
        <div className="flex flex-col gap-2.5">
          <div className="text-xs tracking-[0.06em] transition-colors duration-500" style={{ color: glass.textMuted }}>
            Palette
          </div>
          <div className="grid cursor-pointer grid-cols-3 gap-1.5 sm:grid-cols-2 sm:gap-2">
            {PALETTES.map((p, idx) => {
              const active = idx === paletteIndex;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-label={p.name}
                  aria-pressed={active}
                  onClick={() => onPaletteChange(idx)}
                  className="flex cursor-pointer flex-col gap-2 rounded-xl border p-1.5 text-left transition-[transform,border-color,background-color] duration-300 ease-out hover:-translate-y-0.5 active:scale-[0.98]"
                  style={{
                    borderColor: active ? glass.borderStrong : glass.border,
                    backgroundColor: active
                      ? glass.isLightBg
                        ? 'rgba(17,17,17,0.06)'
                        : 'rgba(255,255,255,0.08)'
                      : 'transparent',
                  }}
                >
                  <span
                    className="pointer-events-none flex h-11 items-center justify-center rounded-lg"
                    style={{ backgroundColor: p.bg }}
                  >
                    <span
                      className="h-4 w-4 rounded-full"
                      style={{ backgroundColor: p.flower }}
                    />
                    <span
                      className="-ml-1 h-3 w-3 rounded-full"
                      style={{ backgroundColor: p.stem }}
                    />
                    <span
                      className="font-display ml-2 text-lg font-bold"
                      style={{ color: p.text }}
                    >
                      Aa
                    </span>
                  </span>
                  <span className="px-1 text-xs">{p.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Export actions */}
        <div
          className="flex flex-col gap-2.5 border-t pt-5 transition-colors duration-500"
          style={{ borderColor: glass.border }}
        >
          <div className="text-xs tracking-[0.06em] transition-colors duration-500" style={{ color: glass.textMuted }}>
            Loop export · 1080 × 1080
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={exportPosterVideo}
              className="liquid-glass-button cursor-pointer rounded-full px-3.5 py-2.5 text-xs font-medium tracking-[0.04em] disabled:opacity-50"
              style={{
                backgroundColor: glass.surfaceActive,
                color: glass.isLightBg ? '#FFFFFF' : '#0A0A0A',
              }}
            >
              {busy ? 'Working…' : 'Video loop'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={exportPosterGIF}
              className="liquid-glass-button cursor-pointer rounded-full border px-3.5 py-2.5 text-xs font-medium tracking-[0.04em] disabled:opacity-50"
              style={{
                borderColor: glass.borderStrong,
                backgroundColor: 'transparent',
                color: glass.textPrimary,
              }}
            >
              GIF loop
            </button>
          </div>

          <div className="mt-1 flex items-center justify-between">
            <span className="text-xs tracking-[0.06em] transition-colors duration-500" style={{ color: glass.textMuted }}>
              Still ratio
            </span>
            <span className="text-[11px] tabular-nums transition-colors duration-500" style={{ color: glass.textMuted }}>
              {(() => {
                const preset = EXPORT_FORMAT_PRESETS.find((p) => p.id === stillFormat);
                return preset?.exportW && preset?.exportH
                  ? `${preset.exportW} × ${preset.exportH}`
                  : '1080 × 1080';
              })()}
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Still export aspect ratio">
            {EXPORT_FORMAT_PRESETS.filter((p) => p.id !== 'canvas').map((preset) => {
              const activeRatio = stillFormat === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setStillFormat(preset.id as ExportFormatId)}
                  aria-pressed={activeRatio}
                  className="liquid-glass-button cursor-pointer rounded-lg border px-1.5 py-1.5 text-[11px] font-medium tracking-[0.02em]"
                  style={{
                    borderColor: activeRatio ? glass.borderStrong : glass.border,
                    backgroundColor: activeRatio ? glass.surfaceActive : 'transparent',
                    color: activeRatio
                      ? glass.isLightBg
                        ? '#FFFFFF'
                        : '#0A0A0A'
                      : glass.textMuted,
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                soundEngine.playUiTick();
                exportPosterPNG();
              }}
              className="liquid-glass-button cursor-pointer rounded-full border px-2.5 py-2.5 text-xs whitespace-nowrap tracking-[0.04em]"
              style={{
                borderColor: glass.border,
                backgroundColor: 'transparent',
                color: glass.textPrimary,
              }}
            >
              PNG
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                soundEngine.playUiTick();
                exportPosterSVG();
              }}
              className="liquid-glass-button cursor-pointer rounded-full border px-2.5 py-2.5 text-xs whitespace-nowrap tracking-[0.04em]"
              style={{
                borderColor: glass.border,
                backgroundColor: 'transparent',
                color: glass.textPrimary,
              }}
            >
              SVG
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={exportPosterHTML}
              className="liquid-glass-button cursor-pointer rounded-full border px-2.5 py-2.5 text-xs whitespace-nowrap tracking-[0.04em]"
              style={{
                borderColor: glass.border,
                backgroundColor: 'transparent',
                color: glass.textPrimary,
              }}
            >
              HTML
            </button>
          </div>
          {status && (
            <p className="min-h-4 text-[11px] transition-colors duration-500" style={{ color: glass.textMuted }}>
              {status}
            </p>
          )}
        </div>
      </aside>

      {/* Right Stage: 1080x1080 Liquid-Glass Framed Poster */}
      <div className="order-1 flex min-w-0 items-center justify-center px-4 pt-16 pb-4 md:order-2 md:p-8 lg:p-12">
        <div
          className="relative w-full max-w-[min(420px,84vw)] rounded-2xl border p-2 liquid-glass md:max-w-[min(560px,calc(100vh-112px),calc(100vw-380px))] md:p-2.5"
          style={{
            borderColor: glass.border,
            backgroundColor: glass.surface,
            boxShadow: `0 28px 80px -20px ${palette.flower}38, 0 18px 50px -15px rgba(0,0,0,0.45)`,
          }}
        >
          <canvas
            ref={canvasRef}
            data-testid="poster-canvas"
            width={previewSizeRef.current}
            height={previewSizeRef.current}
            className="relative z-10 block aspect-square h-auto w-full rounded-xl"
          />
        </div>
      </div>
    </motion.section>
  );
}
