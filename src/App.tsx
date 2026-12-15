import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { GardenLoader } from './components/GardenLoader';
import { LiquidControls, type AppMode } from './components/LiquidControls';
import { PosterStudio } from './components/PosterStudio';
import { SpeedTypingBar } from './components/SpeedTypingBar';
import {
  TypeGardenCanvas,
  type TypeGardenCanvasHandle,
} from './components/TypeGardenCanvas';
import {
  DEFAULT_GARDEN_SETTINGS,
  type GardenSettings,
} from './engine/gardenLogic';
import { PALETTES, getGlassTheme } from './engine/palettes';
import {
  applySpeedCharacter,
  createSpeedSession,
  fetchRandomSentence,
  pickRandomSentence,
  undoSpeedCharacter,
  type SpeedTypingSession,
} from './engine/speedTyping';
import { buildStandaloneHtml } from './engine/standaloneHtml';

export default function App() {
  const [mode, setMode] = useState<AppMode>('type');
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [tuneOpen, setTuneOpen] = useState(false);
  const [posterText, setPosterText] = useState('in bloom');
  const [settings, setSettings] = useState<GardenSettings>(DEFAULT_GARDEN_SETTINGS);

  const skipOnBoot =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';
  const [fontsReady, setFontsReady] = useState(skipOnBoot);
  const [showcaseDone, setShowcaseDone] = useState(skipOnBoot);
  const [userSkipped, setUserSkipped] = useState(skipOnBoot);

  const showLoader = !userSkipped && !(fontsReady && showcaseDone);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
    const previewImageUrl = `${window.location.origin}/og-preview.png`;

    let canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;

    const ensureMeta = (attr: 'property' | 'name', key: string, value: string) => {
      let tag = document.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
      if (!tag) {
        tag = document.createElement('meta');
        tag.setAttribute(attr, key);
        document.head.appendChild(tag);
      }
      tag.content = value;
    };
    ensureMeta('property', 'og:url', canonicalUrl);
    ensureMeta('property', 'og:image', previewImageUrl);
    ensureMeta('name', 'twitter:image', previewImageUrl);
  }, []);

  useEffect(() => {
    if (skipOnBoot) return;
    const fontFallback = window.setTimeout(() => setFontsReady(true), 1200);
    // Let the looping Typing / Garden rose bloom & wither showcase play gracefully before revealing studio
    const showcaseTimer = window.setTimeout(() => setShowcaseDone(true), 3200);
    const onFirstKey = () => setUserSkipped(true);
    window.addEventListener('keydown', onFirstKey, { once: true });
    return () => {
      window.clearTimeout(fontFallback);
      window.clearTimeout(showcaseTimer);
      window.removeEventListener('keydown', onFirstKey);
    };
  }, [skipOnBoot]);

  const [speedSession, setSpeedSession] = useState<SpeedTypingSession>(() =>
    createSpeedSession()
  );
  const speedSessionRef = useRef(speedSession);
  speedSessionRef.current = speedSession;

  const [loadingSentence, setLoadingSentence] = useState(false);
  const prefetchedSentenceRef = useRef<{ sentence: string; source: 'api' | 'curated' } | null>(null);

  const warmNextQuote = useCallback((exclude?: string) => {
    void fetchRandomSentence(exclude).then((res) => {
      prefetchedSentenceRef.current = res;
    });
  }, []);

  // Warm a live quote in the background on app boot so entering Speed mode is instant & fresh
  useEffect(() => {
    warmNextQuote(speedSessionRef.current.sentence);
  }, [warmNextQuote]);

  const typeCanvasRef = useRef<TypeGardenCanvasHandle | null>(null);
  const palette = PALETTES[paletteIndex] ?? PALETTES[0];
  const glass = useMemo(() => getGlassTheme(palette), [palette]);

  const handleSettingsChange = useCallback((patch: Partial<GardenSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const startFreshSpeedSentence = useCallback(
    (exclude?: string, animateWither = true) => {
      const queued = prefetchedSentenceRef.current;
      prefetchedSentenceRef.current = null;

      if (queued && queued.sentence !== exclude) {
        const next = createSpeedSession(queued.sentence, queued.source);
        speedSessionRef.current = next;
        setSpeedSession(next);
        warmNextQuote(next.sentence);
      } else {
        // Immediate non-blocking transition + live API refresh if user hasn't started typing yet
        const instant = createSpeedSession(pickRandomSentence(exclude), 'curated');
        speedSessionRef.current = instant;
        setSpeedSession(instant);
        setLoadingSentence(true);
        void fetchRandomSentence(exclude ?? instant.sentence).then((live) => {
          setLoadingSentence(false);
          if (
            live.source === 'api' &&
            speedSessionRef.current.sentence === instant.sentence &&
            speedSessionRef.current.typed.length === 0
          ) {
            const upgraded = createSpeedSession(live.sentence, 'api');
            speedSessionRef.current = upgraded;
            setSpeedSession(upgraded);
            warmNextQuote(upgraded.sentence);
          } else {
            prefetchedSentenceRef.current = live;
          }
        });
      }

      if (animateWither) {
        typeCanvasRef.current?.witherForNewSentence();
      } else {
        typeCanvasRef.current?.resetImmediate();
      }
      window.setTimeout(() => typeCanvasRef.current?.focusInput(), 40);
    },
    [warmNextQuote]
  );

  const hasSavedTypeSessionRef = useRef(false);

  const handleModeChange = useCallback(
    (nextMode: AppMode) => {
      if (nextMode === mode) return;

      if (nextMode === 'poster') {
        if (mode === 'type') {
          // Only sync Type mode text into Poster Studio — never Speed mode sentences
          const typed = typeCanvasRef.current?.getCurrentText();
          if (typed && typed.length > 0) {
            setPosterText(typed);
          }
        } else if (mode === 'speed') {
          // Clear Speed mode text immediately so it never lingers when leaving Speed
          typeCanvasRef.current?.resetImmediate();
        }
        setTuneOpen(false);
      } else if (nextMode === 'speed') {
        if (mode === 'type') {
          typeCanvasRef.current?.saveTypeSession();
          hasSavedTypeSessionRef.current = true;
        }
        setTuneOpen(false);
        startFreshSpeedSentence(speedSessionRef.current.sentence, false);
      } else if (nextMode === 'type') {
        if (mode === 'speed' || hasSavedTypeSessionRef.current) {
          typeCanvasRef.current?.restoreTypeSession();
          hasSavedTypeSessionRef.current = false;
        }
      }

      setMode(nextMode);
    },
    [mode, startFreshSpeedSentence]
  );

  const handleSpeedKey = useCallback(
    (key: string) => {
      const current = speedSessionRef.current;

      if (key === 'Enter') {
        startFreshSpeedSentence(current.sentence);
        return;
      }

      if (key === 'Backspace') {
        if (current.typed.length === 0 || current.finishedAt !== null) return;
        const undone = undoSpeedCharacter(current);
        speedSessionRef.current = undone;
        setSpeedSession(undone);
        typeCanvasRef.current?.backspaceWither();
        return;
      }

      if (key.length === 1) {
        const now = performance.now();
        const result = applySpeedCharacter(current, key, now);
        speedSessionRef.current = result.session;
        setSpeedSession(result.session);

        if (result.acceptedChar !== null) {
          if (result.isSpaceCut) {
            typeCanvasRef.current?.spaceCut();
          } else {
            typeCanvasRef.current?.typeChar(result.acceptedChar);
          }
          if (result.justCompleted) {
            typeCanvasRef.current?.celebrateCompletion();
          }
        }
      }
    },
    [startFreshSpeedSentence]
  );

  const handleExportHTML = useCallback(() => {
    const currentText =
      mode === 'poster'
        ? posterText.trim() || 'in bloom'
        : typeCanvasRef.current?.getCurrentText() || 'in bloom';
    const html = buildStandaloneHtml({
      text: currentText,
      paletteIndex,
      flowerStyle: settings.flowerStyle,
      fontId: settings.fontId,
      textStyle: settings.textStyle,
      italic: settings.italic,
      glow: settings.glow,
      density: settings.density,
      vinesEnabled: settings.vinesEnabled,
      vineLength: settings.vineLength,
    });
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.style.display = 'none';
    link.download = 'type-garden-embed.html';
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }, [mode, posterText, paletteIndex, settings]);

  const handleReady = useCallback(() => setFontsReady(true), []);
  const handleSkipLoader = useCallback(() => setUserSkipped(true), []);
  const handleNewSentence = useCallback(
    () => startFreshSpeedSentence(speedSessionRef.current.sentence),
    [startFreshSpeedSentence]
  );
  const handleFocusInput = useCallback(() => typeCanvasRef.current?.focusInput(), []);
  const handleToggleTune = useCallback(() => setTuneOpen((o) => !o), []);
  const handleCloseTune = useCallback(() => setTuneOpen(false), []);
  const handleExportPNG = useCallback(() => typeCanvasRef.current?.exportPNG(), []);
  const handleExportSVG = useCallback(() => typeCanvasRef.current?.exportSVG(), []);
  const handleMobileCut = useCallback(() => typeCanvasRef.current?.spaceCut(), []);
  const handleMobileWither = useCallback(() => typeCanvasRef.current?.backspaceWither(), []);
  const handleMobileClear = useCallback(() => typeCanvasRef.current?.enterClear(), []);

  return (
    <main className="relative h-full w-full overflow-hidden">
      <AmbientBackdrop palette={palette} glass={glass} glow={settings.glow} />

      <TypeGardenCanvas
        ref={typeCanvasRef}
        palette={palette}
        settings={settings}
        mode={mode}
        paused={showLoader}
        speedSentence={mode === 'speed' ? speedSession.sentence : undefined}
        onSpeedKey={handleSpeedKey}
        onReady={handleReady}
      />

      <AnimatePresence>
        {showLoader && (
          <GardenLoader palette={palette} onSkip={handleSkipLoader} />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mode === 'speed' && (
          <SpeedTypingBar
            session={speedSession}
            palette={palette}
            glass={glass}
            loadingSentence={loadingSentence}
            onNewSentence={handleNewSentence}
            onTapFocus={handleFocusInput}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {mode === 'poster' && (
          <PosterStudio
            text={posterText}
            onTextChange={setPosterText}
            paletteIndex={paletteIndex}
            onPaletteChange={setPaletteIndex}
            palette={palette}
            glass={glass}
            settings={settings}
            onSettingsChange={handleSettingsChange}
          />
        )}
      </AnimatePresence>

      <LiquidControls
        mode={mode}
        onModeChange={handleModeChange}
        paletteIndex={paletteIndex}
        onPaletteChange={setPaletteIndex}
        palette={palette}
        glass={glass}
        settings={settings}
        onSettingsChange={handleSettingsChange}
        tuneOpen={tuneOpen}
        onToggleTune={handleToggleTune}
        onCloseTune={handleCloseTune}
        onExportPNG={handleExportPNG}
        onExportSVG={handleExportSVG}
        onExportHTML={handleExportHTML}
        onFocusKeyboard={handleFocusInput}
        onMobileCut={handleMobileCut}
        onMobileWither={handleMobileWither}
        onMobileClear={handleMobileClear}
      />
    </main>
  );
}
