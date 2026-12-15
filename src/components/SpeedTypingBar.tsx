import { memo, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, Sparkles } from 'lucide-react';
import type { GardenPalette, GlassThemeTokens } from '../engine/palettes';
import {
  computeSpeedStats,
  splitSentenceIntoLines,
  type SpeedTypingSession,
} from '../engine/speedTyping';

interface SpeedTypingBarProps {
  session: SpeedTypingSession;
  palette: GardenPalette;
  glass: GlassThemeTokens;
  loadingSentence?: boolean;
  onNewSentence: () => void;
  onTapFocus: () => void;
}

export const SpeedTypingBar = memo(function SpeedTypingBar({
  session,
  palette,
  glass,
  loadingSentence = false,
  onNewSentence,
  onTapFocus,
}: SpeedTypingBarProps) {
  const [now, setNow] = useState(() => performance.now());
  const [isNarrow, setIsNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );

  useEffect(() => {
    const onResize = () => {
      const next = window.innerWidth < 640;
      setIsNarrow((prev) => (prev === next ? prev : next));
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Tick WPM smoothly while actively typing
  useEffect(() => {
    if (session.startedAt === null || session.finishedAt !== null) return;
    const id = window.setInterval(() => setNow(performance.now()), 250);
    return () => clearInterval(id);
  }, [session.startedAt, session.finishedAt]);

  useEffect(() => {
    if (session.lastMistakeAt === 0) return;
    setNow(performance.now());
    const id = window.setTimeout(() => setNow(performance.now()), 290);
    return () => clearTimeout(id);
  }, [session.lastMistakeAt]);

  const stats = computeSpeedStats(session, session.finishedAt ?? now);
  const isFinished = session.finishedAt !== null;
  const recentMistake = now - session.lastMistakeAt < 260;

  // Match the exact line segmentation used on the blooming canvas
  const lines = useMemo(() => {
    const maxChars = isNarrow ? 22 : 34;
    return splitSentenceIntoLines(session.sentence, maxChars);
  }, [session.sentence, isNarrow]);

  const activeLineIdx = useMemo(() => {
    const idx = lines.findIndex(
      (line) => session.typed.length >= line.startCharIndex && session.typed.length < line.endCharIndex
    );
    return idx === -1 ? lines.length - 1 : idx;
  }, [lines, session.typed.length]);

  const glassVars: CSSProperties = useMemo(
    () => ({
      backgroundColor: glass.surface,
      borderColor: recentMistake
        ? palette.flower
        : isFinished
          ? palette.line
          : glass.border,
      color: glass.textPrimary,
      ['--glass-highlight' as string]: glass.highlight,
      ['--glass-edge' as string]: glass.edge,
      ['--glass-sheen-top' as string]: glass.sheenTop,
      ['--glass-sheen-bottom' as string]: glass.sheenBottom,
    }),
    [glass, recentMistake, isFinished, palette.flower, palette.line]
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: -10, scale: 0.98 }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        x: recentMistake ? [0, -4, 4, -2, 0] : 0,
      }}
      exit={{ opacity: 0, y: -8, scale: 0.98 }}
      transition={{
        x: { type: 'tween', duration: 0.22, ease: 'easeInOut' },
        opacity: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
        y: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
        scale: { duration: 0.26, ease: [0.22, 1, 0.36, 1] },
      }}
      onClick={(e) => {
        e.stopPropagation();
        onTapFocus();
      }}
      data-testid="speed-typing-bar"
      data-speed-sentence={session.sentence}
      data-speed-source={session.source ?? 'curated'}
      data-speed-wpm={stats.wpm}
      data-speed-accuracy={stats.accuracy}
      data-speed-typed={session.typed.length}
      data-speed-finished={isFinished ? 'true' : 'false'}
      data-speed-lines={lines.length}
      className="fixed top-12 left-1/2 z-20 w-[min(600px,calc(100vw-24px))] -translate-x-1/2 rounded-2xl border px-3.5 py-2.5 liquid-glass sm:top-14 sm:px-5 sm:py-3.5 lg:top-4 lg:w-[min(600px,calc(100vw-460px))]"
      style={glassVars}
    >
      {/* Structured multi-line target sentence with clear line progression */}
      <div className="space-y-1 text-[13.5px] leading-relaxed tracking-[0.02em] sm:text-[15px]">
        {lines.map((seg) => {
          const isCompletedLine = session.typed.length >= seg.endCharIndex;
          const isCurrentLine = seg.lineIndex === activeLineIdx && !isFinished;
          const localTypedLen = Math.max(
            0,
            Math.min(seg.text.length, session.typed.length - seg.startCharIndex)
          );
          const needsTrailingSpace =
            isCurrentLine &&
            localTypedLen === seg.text.length &&
            session.typed.length === seg.startCharIndex + seg.text.length &&
            seg.endCharIndex > seg.startCharIndex + seg.text.length;

          const typedPart = seg.text.slice(0, localTypedLen);
          const nextChar = isCurrentLine && !needsTrailingSpace ? seg.text[localTypedLen] ?? '' : '';
          const remainingPart = seg.text.slice(localTypedLen + (nextChar ? 1 : 0));

          return (
            <div
              key={seg.lineIndex}
              className="transition-opacity duration-200"
              style={{ opacity: isCompletedLine && !isFinished ? 0.5 : 1 }}
            >
              <span className="transition-colors duration-500" style={{ color: glass.textPrimary }}>
                {typedPart}
              </span>
              {nextChar && (
                <span
                  className="inline-block rounded-sm px-[2px] font-medium underline decoration-2 underline-offset-4 transition-colors duration-300"
                  style={{
                    color: palette.flower,
                    textDecorationColor: palette.flower,
                    backgroundColor: glass.isLightBg
                      ? 'rgba(0,0,0,0.07)'
                      : 'rgba(255,255,255,0.12)',
                  }}
                >
                  {nextChar === ' ' ? '␣' : nextChar}
                </span>
              )}
              {needsTrailingSpace && (
                <span
                  className="ml-0.5 inline-block rounded-sm px-1 text-xs font-medium underline decoration-2 underline-offset-4 transition-colors duration-300"
                  style={{
                    color: palette.flower,
                    textDecorationColor: palette.flower,
                    backgroundColor: glass.isLightBg
                      ? 'rgba(0,0,0,0.07)'
                      : 'rgba(255,255,255,0.12)',
                  }}
                >
                  ␣
                </span>
              )}
              <span className="transition-colors duration-500" style={{ color: glass.textMuted }}>
                {remainingPart}
              </span>
            </div>
          );
        })}
      </div>

      {/* Smooth liquid progress hairline */}
      <div
        className="mt-2.5 h-[2px] w-full overflow-hidden rounded-full transition-colors duration-500"
        style={{ backgroundColor: glass.border }}
      >
        <div
          className="h-full rounded-full transition-[width,background-color] duration-300 ease-out"
          style={{
            width: `${Math.round(stats.progress * 100)}%`,
            backgroundColor: isFinished ? palette.line : palette.flower,
          }}
        />
      </div>

      {/* Clean unboxed telemetry + next/new sentence control */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] tracking-[0.04em]">
        <div
          className="flex flex-wrap items-center gap-2 tabular-nums transition-colors duration-500"
          style={{ color: glass.textMuted }}
        >
          <span className="font-medium transition-colors duration-500" style={{ color: glass.textPrimary }}>
            {stats.wpm} WPM
          </span>
          <span aria-hidden="true">·</span>
          <span>{stats.accuracy}%</span>
          <span aria-hidden="true">·</span>
          <span>
            {session.typed.length}/{session.sentence.length}
          </span>
          {isFinished && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className="inline-flex items-center gap-1 font-medium"
                style={{ color: palette.flower }}
              >
                <Sparkles className="h-3 w-3" />
                In full bloom
              </span>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onNewSentence();
          }}
          className="liquid-glass-button inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] whitespace-nowrap shrink-0"
          style={{
            borderColor: glass.border,
            backgroundColor: 'transparent',
            color: glass.textPrimary,
          }}
        >
          <RefreshCw className={`h-3 w-3 ${loadingSentence ? 'animate-spin' : ''}`} />
          <span>{isFinished ? 'Next sentence' : 'New sentence'}</span>
        </button>
      </div>
    </motion.div>
  );
});
