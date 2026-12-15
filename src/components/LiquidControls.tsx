import { memo, useMemo, useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Delete,
  Download,
  FileImage,
  Keyboard,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { WateringCanIcon } from './WateringCanIcon';
import {
  FLOWER_STYLES,
  FONT_OPTIONS,
  PALETTES,
  TEXT_STYLE_OPTIONS,
  type FlowerStyle,
  type FontFamilyId,
  type GardenPalette,
  type GlassThemeTokens,
  type TextRenderStyle,
  preloadAllGoogleFonts,
  relativeLuminance,
} from '../engine/palettes';
import type { GardenSettings } from '../engine/gardenLogic';
import {
  EXPORT_FORMAT_PRESETS,
  type ExportFormatId,
} from '../engine/exportFormats';

export type AppMode = 'type' | 'speed' | 'poster';

interface LiquidControlsProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  paletteIndex: number;
  onPaletteChange: (idx: number) => void;
  palette: GardenPalette;
  glass: GlassThemeTokens;
  settings: GardenSettings;
  onSettingsChange: (patch: Partial<GardenSettings>) => void;
  tuneOpen: boolean;
  onToggleTune: () => void;
  onCloseTune: () => void;
  soundMuted: boolean;
  onToggleSoundMute: () => void;
  onResetDefaults: () => void;
  wateringMode: boolean;
  onToggleWatering: () => void;
  onExportPNG: (formatId: ExportFormatId) => void;
  onExportSVG: (formatId: ExportFormatId) => void;
  onExportHTML: (formatId: ExportFormatId) => void;
  onFocusKeyboard: () => void;
  onMobileWither: () => void;
  onMobileClear: () => void;
}

const QUICK_FONT_COUNT = 6;

export const LiquidControls = memo(function LiquidControls({
  mode,
  onModeChange,
  paletteIndex,
  onPaletteChange,
  palette,
  glass,
  settings,
  onSettingsChange,
  tuneOpen,
  onToggleTune,
  onCloseTune,
  soundMuted,
  onToggleSoundMute,
  onResetDefaults,
  wateringMode,
  onToggleWatering,
  onExportPNG,
  onExportSVG,
  onExportHTML,
  onFocusKeyboard,
  onMobileWither,
  onMobileClear,
}: LiquidControlsProps) {
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [fontsExpanded, setFontsExpanded] = useState(false);
  const [exportFormat, setExportFormat] = useState<ExportFormatId>('canvas');

  const glassVars = useMemo<CSSProperties>(
    () => ({
      backgroundColor: glass.surface,
      borderColor: glass.border,
      color: glass.textPrimary,
      ['--glass-highlight' as string]: glass.highlight,
      ['--glass-edge' as string]: glass.edge,
      ['--glass-sheen-top' as string]: glass.sheenTop,
      ['--glass-sheen-bottom' as string]: glass.sheenBottom,
      ['--slider-track' as string]: glass.sliderTrack,
      ['--slider-thumb' as string]: glass.sliderThumb,
    }),
    [glass]
  );

  const modes: Array<{ id: AppMode; label: string }> = [
    { id: 'type', label: 'Type' },
    { id: 'speed', label: 'Speed' },
    { id: 'poster', label: 'Poster' },
  ];

  const showCanvasDock = mode === 'type' || mode === 'speed';
  const activeFontIdx = FONT_OPTIONS.findIndex((f) => f.id === settings.fontId);
  const visibleFonts = fontsExpanded ? FONT_OPTIONS : FONT_OPTIONS.slice(0, QUICK_FONT_COUNT);

  const handleToggleTuneClick = () => {
    setDownloadOpen(false);
    setThemesOpen(false);
    if (!tuneOpen) {
      preloadAllGoogleFonts();
    }
    onToggleTune();
  };

  const handleToggleDownloadClick = () => {
    if (tuneOpen) onCloseTune();
    setThemesOpen(false);
    setDownloadOpen((prev) => !prev);
  };

  const handleToggleThemesClick = () => {
    if (tuneOpen) onCloseTune();
    setDownloadOpen(false);
    setThemesOpen((prev) => !prev);
  };

  return (
    <>
      {/* Top-left Frosted Glass GitHub Repository Pill */}
      <a
        href="https://github.com/AadishY/TypingGarden"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="AadishY/TypingGarden on GitHub"
        onClick={(e) => e.stopPropagation()}
        className="fixed top-3 left-3 z-30 inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] tracking-[0.04em] liquid-glass liquid-glass-button sm:top-4 sm:left-4 sm:gap-2 sm:px-3.5 sm:py-1.5 sm:text-xs"
        style={glassVars}
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-3.5 w-3.5 shrink-0 fill-current opacity-90"
        >
          <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.23-1.28-5.23-5.69 0-1.26.45-2.29 1.19-3.1-.12-.29-.52-1.47.11-3.06 0 0 .97-.31 3.18 1.18a11.04 11.04 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.77.11 3.06.74.81 1.19 1.84 1.19 3.1 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.79-.01 3.17 0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
        </svg>
        <span className="font-medium">AadishY</span>
      </a>

      {/* Top-right Sound Mute Button (before Mode Switcher) + Frosted Glass Mode Switcher */}
      <div className="fixed top-3 right-3 z-30 flex items-center gap-1.5 sm:top-4 sm:right-4 sm:gap-2">
        <button
          type="button"
          data-testid="sound-mute-toggle"
          aria-label={soundMuted ? 'Unmute garden sounds' : 'Mute garden sounds'}
          aria-pressed={soundMuted}
          title={soundMuted ? 'Unmute sounds' : 'Mute all sounds'}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSoundMute();
          }}
          className="liquid-glass liquid-glass-button flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-full border sm:h-[36px] sm:w-[36px]"
          style={{
            ...glassVars,
            color: soundMuted ? glass.textMuted : glass.textPrimary,
            opacity: soundMuted ? 0.78 : 1,
          }}
        >
          {soundMuted ? (
            <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          )}
        </button>

        <div
          className="flex items-center gap-0.5 rounded-full border p-0.5 liquid-glass sm:p-1"
          style={glassVars}
          role="tablist"
          aria-label="Workspace mode"
        >
          {modes.map((m) => {
            const active = mode === m.id;
            const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
            return (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={(e) => {
                  e.stopPropagation();
                  setDownloadOpen(false);
                  onModeChange(m.id);
                }}
                className="relative z-10 cursor-pointer rounded-full px-2.5 py-1 text-[11px] tracking-[0.04em] transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-4 sm:py-1.5 sm:text-xs"
                style={{
                  color: active ? activeText : glass.textMuted,
                }}
              >
                {active && (
                  <motion.span
                    layoutId="tg-mode-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 -z-10 rounded-full transition-[background-color,box-shadow] duration-500 ease-out"
                    style={{
                      backgroundColor: glass.surfaceActive,
                      boxShadow: glass.isLightBg
                        ? '0 2px 10px rgba(0,0,0,0.12)'
                        : '0 2px 12px rgba(0,0,0,0.22)',
                    }}
                  />
                )}
                {m.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Type & Speed Mode Bottom Bar + Floating Popovers */}
      {showCanvasDock && (
        <>
          {/* Tune Popover (Frosted Glass) */}
          <AnimatePresence>
            {tuneOpen && (
              <motion.aside
                initial={{ opacity: 0, y: 12, scale: 0.965 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.975 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                onClick={(e) => e.stopPropagation()}
                aria-label="Garden tuning"
                className="tg-scroll fixed right-3 bottom-[118px] left-3 z-30 mx-auto max-h-[calc(100dvh-196px)] w-[min(368px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-3xl border p-4 liquid-glass sm:left-auto sm:right-6 sm:bottom-20 sm:mx-0 sm:max-h-[72vh] sm:p-5"
                style={glassVars}
              >
                <div className="mb-3.5 flex items-center justify-between">
                  <span className="font-display text-lg font-bold tracking-tight">
                    Garden studio
                  </span>
                  <button
                    type="button"
                    aria-label="Close tuning panel"
                    onClick={onToggleTune}
                    className="liquid-glass-button flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border"
                    style={{
                      borderColor: glass.border,
                      backgroundColor: 'transparent',
                      color: glass.textMuted,
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Unified 12 Flower Collections (Botanical + Sketch combined) */}
                <div className="mb-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span
                      className="text-[11px] tracking-[0.06em]"
                      style={{ color: glass.textMuted }}
                    >
                      Flower collection
                    </span>
                    <span
                      className="text-[10.5px]"
                      style={{ color: glass.textMuted }}
                    >
                      {FLOWER_STYLES.length} styles · {palette.name}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FLOWER_STYLES.map((st) => {
                      const active = settings.flowerStyle === st.id;
                      const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
                      const activeSub = glass.isLightBg ? 'rgba(255,255,255,0.86)' : 'rgba(10,10,10,0.78)';
                      return (
                        <button
                          key={st.id}
                          type="button"
                          data-active={active ? 'true' : 'false'}
                          onClick={() => onSettingsChange({ flowerStyle: st.id as FlowerStyle })}
                          className="liquid-glass-button cursor-pointer rounded-xl border px-2 py-1.5 text-left"
                          style={{
                            borderColor: active ? glass.borderStrong : glass.border,
                            backgroundColor: active ? glass.surfaceActive : 'transparent',
                            color: active ? activeText : glass.textPrimary,
                          }}
                        >
                          <div className="text-[11px] font-medium truncate">{st.label}</div>
                          <div
                            className="mt-0.5 text-[9px] truncate"
                            style={{ color: active ? activeSub : glass.textMuted }}
                          >
                            {st.desc}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Typography: 14 Curated Fonts (with Expand Arrow Button) + 8 Letter Styles + Italic */}
                <div className="mb-4 border-t pt-3.5" style={{ borderColor: glass.border }}>
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-[11px] tracking-[0.06em]"
                        style={{ color: glass.textMuted }}
                      >
                        Typeface
                      </span>
                      <button
                        type="button"
                        aria-expanded={fontsExpanded}
                        aria-label={fontsExpanded ? 'Show fewer fonts' : 'Show all fonts'}
                        title={fontsExpanded ? 'Show fewer fonts' : 'Show all 14 fonts'}
                        onClick={() => setFontsExpanded((prev) => !prev)}
                        className="liquid-glass-button inline-flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 text-[10px]"
                        data-active={fontsExpanded || activeFontIdx >= QUICK_FONT_COUNT ? 'true' : 'false'}
                        style={{
                          borderColor:
                            fontsExpanded || activeFontIdx >= QUICK_FONT_COUNT
                              ? glass.borderStrong
                              : glass.border,
                          backgroundColor:
                            fontsExpanded || activeFontIdx >= QUICK_FONT_COUNT
                              ? glass.surfaceHover
                              : 'transparent',
                          color: glass.textPrimary,
                        }}
                      >
                        <span className="tabular-nums">{FONT_OPTIONS.length}</span>
                        <ChevronDown
                          className="h-3 w-3 transition-transform duration-200"
                          style={{ transform: fontsExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                        />
                      </button>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.italic}
                      aria-label="Toggle italic font"
                      onClick={() => onSettingsChange({ italic: !settings.italic })}
                      className="liquid-glass-button cursor-pointer rounded-full border px-2.5 py-0.5 text-[10px] italic"
                      style={{
                        borderColor: settings.italic ? glass.borderStrong : glass.border,
                        backgroundColor: settings.italic ? palette.flower : 'transparent',
                        color: settings.italic
                          ? relativeLuminance(palette.flower) > 0.45
                            ? '#111111'
                            : '#FFFFFF'
                          : glass.textMuted,
                      }}
                    >
                      Italic
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {visibleFonts.map((f) => {
                      const active = settings.fontId === f.id;
                      const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
                      const activeSub = glass.isLightBg ? 'rgba(255,255,255,0.86)' : 'rgba(10,10,10,0.78)';
                      return (
                        <button
                          key={f.id}
                          type="button"
                          data-active={active ? 'true' : 'false'}
                          onClick={() => onSettingsChange({ fontId: f.id as FontFamilyId })}
                          className="liquid-glass-button cursor-pointer rounded-xl border px-2 py-1.5 text-center"
                          style={{
                            borderColor: active ? glass.borderStrong : glass.border,
                            backgroundColor: active ? glass.surfaceActive : 'transparent',
                            color: active ? activeText : glass.textPrimary,
                          }}
                        >
                          <div
                            className="text-[15px] leading-tight"
                            style={{
                              fontFamily: f.family,
                              fontWeight: f.weight,
                              fontStyle: settings.italic ? 'italic' : 'normal',
                            }}
                          >
                            Aa
                          </div>
                          <div
                            className="mt-0.5 text-[10px] truncate"
                            style={{ color: active ? activeSub : glass.textMuted }}
                          >
                            {f.label}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="mt-3 mb-1.5 flex items-center justify-between text-[11px] tracking-[0.06em]"
                    style={{ color: glass.textMuted }}
                  >
                    <span>Letter style</span>
                    <span className="text-[10px] opacity-80">{TEXT_STYLE_OPTIONS.length} finishes</span>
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
                          className="liquid-glass-button cursor-pointer rounded-xl border py-1.5 text-[10.5px] whitespace-nowrap"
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

                {/* Vines & Veins Toggle */}
                <div className="mb-4 border-t pt-3.5 text-xs" style={{ borderColor: glass.border }}>
                  <div className="flex items-center justify-between">
                    <span style={{ color: glass.textMuted }}>Vines &amp; veins</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={settings.vinesEnabled}
                      aria-label="Toggle vines and veins"
                      onClick={() => onSettingsChange({ vinesEnabled: !settings.vinesEnabled })}
                      className="liquid-glass-button cursor-pointer rounded-full border px-3 py-1 text-[11px]"
                      style={{
                        borderColor: settings.vinesEnabled ? glass.borderStrong : glass.border,
                        backgroundColor: settings.vinesEnabled ? palette.stem : 'transparent',
                        color: settings.vinesEnabled
                          ? relativeLuminance(palette.stem) > 0.45
                            ? '#111111'
                            : '#FFFFFF'
                          : glass.textMuted,
                      }}
                    >
                      {settings.vinesEnabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>

                {/* Sliders */}
                <div className="space-y-3 border-t pt-3.5 text-xs" style={{ borderColor: glass.border }}>
                  <label className="block">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span style={{ color: glass.textMuted }}>Ambient glow</span>
                      <span className="tabular-nums">{Math.round(settings.glow * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.3}
                      step={0.05}
                      value={settings.glow}
                      onChange={(e) => onSettingsChange({ glow: parseFloat(e.target.value) })}
                      className="tg-slider w-full"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span style={{ color: glass.textMuted }}>Growth density</span>
                      <span className="tabular-nums">{settings.density.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.5}
                      step={0.1}
                      value={settings.density}
                      onChange={(e) => onSettingsChange({ density: parseFloat(e.target.value) })}
                      className="tg-slider w-full"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span style={{ color: glass.textMuted }}>Max length</span>
                      <span className="tabular-nums">{settings.vineLength.toFixed(1)}×</span>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={2.2}
                      step={0.1}
                      aria-label="Max stem length randomness"
                      value={settings.vineLength}
                      onChange={(e) => onSettingsChange({ vineLength: parseFloat(e.target.value) })}
                      className="tg-slider w-full"
                    />
                  </label>

                  <label className="block">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span style={{ color: glass.textMuted }}>Keystroke recoil</span>
                      <span className="tabular-nums">{settings.recoil}px</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={2}
                      value={settings.recoil}
                      onChange={(e) => onSettingsChange({ recoil: parseInt(e.target.value, 10) })}
                      className="tg-slider w-full"
                    />
                  </label>

                  <div className="space-y-2.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span style={{ color: glass.textMuted }}>Line boil motion</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={settings.boil}
                        aria-label="Toggle line boil motion"
                        onClick={() => onSettingsChange({ boil: !settings.boil })}
                        className="liquid-glass-button cursor-pointer rounded-full border px-3 py-1 text-[11px]"
                        style={{
                          borderColor: settings.boil ? glass.borderStrong : glass.border,
                          backgroundColor: settings.boil ? palette.flower : 'transparent',
                          color: settings.boil
                            ? relativeLuminance(palette.flower) > 0.45
                              ? '#111111'
                              : '#FFFFFF'
                            : glass.textMuted,
                        }}
                      >
                        {settings.boil ? 'On' : 'Off'}
                      </button>
                    </div>

                    <AnimatePresence initial={false}>
                      {settings.boil && (
                        <motion.label
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                          className="block overflow-hidden pt-0.5"
                        >
                          <div className="mb-1.5 flex items-center justify-between">
                            <span style={{ color: glass.textMuted }}>Boil strength</span>
                            <span className="tabular-nums">
                              {Math.round((settings.boilStrength ?? 0.4) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={2.0}
                            step={0.05}
                            aria-label="Line boil strength"
                            value={settings.boilStrength ?? 0.4}
                            onChange={(e) =>
                              onSettingsChange({ boilStrength: parseFloat(e.target.value) })
                            }
                            className="tg-slider w-full"
                          />
                        </motion.label>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Reset all Tune & Theme preferences back to defaults */}
                <div
                  className="mt-4 border-t pt-3.5"
                  style={{ borderColor: glass.border }}
                >
                  <button
                    type="button"
                    data-testid="tune-reset-button"
                    onClick={onResetDefaults}
                    className="liquid-glass-button flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-[11.5px] font-medium tracking-[0.03em]"
                    style={{
                      borderColor: glass.border,
                      backgroundColor: 'transparent',
                      color: glass.textMuted,
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset defaults</span>
                  </button>
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Consolidated Multi-Format Download Studio Popover (Type Mode Only) */}
          <AnimatePresence>
            {mode === 'type' && downloadOpen && (() => {
              const selectedPreset =
                EXPORT_FORMAT_PRESETS.find((p) => p.id === exportFormat) ??
                EXPORT_FORMAT_PRESETS[0];
              const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
              const activeSub = glass.isLightBg
                ? 'rgba(255,255,255,0.82)'
                : 'rgba(10,10,10,0.74)';
              const sizeCaption =
                selectedPreset.id === 'canvas'
                  ? 'Matches viewport'
                  : `${selectedPreset.exportW} × ${selectedPreset.exportH}`;

              return (
                <motion.div
                  initial={{ opacity: 0, y: 12, scale: 0.965 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.975 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                  onClick={(e) => e.stopPropagation()}
                  role="menu"
                  aria-label="Download options"
                  data-testid="download-popover"
                  className="fixed right-3 bottom-[118px] left-3 z-30 mx-auto w-[min(316px,calc(100vw-24px))] rounded-3xl border p-3.5 liquid-glass sm:left-auto sm:right-6 sm:bottom-20 sm:mx-0"
                  style={glassVars}
                >
                  <div className="mb-2.5 flex items-center justify-between px-0.5">
                    <span className="font-display text-[15px] font-bold tracking-tight">
                      Export frame
                    </span>
                    <span
                      className="text-[10px] tabular-nums"
                      style={{ color: glass.textMuted }}
                    >
                      {sizeCaption}
                    </span>
                  </div>

                  {/* Aspect Ratio / Format Picker (refits typography & stems cleanly to any ratio) */}
                  <div
                    role="group"
                    aria-label="Export aspect ratio"
                    className="mb-3 grid grid-cols-4 gap-1.5"
                  >
                    {EXPORT_FORMAT_PRESETS.map((preset) => {
                      const active = exportFormat === preset.id;
                      const maxBox = 14;
                      const ratio = preset.aspectW / preset.aspectH;
                      const boxW =
                        ratio >= 1 ? maxBox : Math.max(6, Math.round(maxBox * ratio));
                      const boxH =
                        ratio <= 1 ? maxBox : Math.max(6, Math.round(maxBox / ratio));
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          data-testid={`export-format-${preset.id.replace(':', 'x')}`}
                          aria-pressed={active}
                          onClick={() => setExportFormat(preset.id)}
                          className="liquid-glass-button flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border px-1 py-1.5 text-center"
                          style={{
                            borderColor: active ? glass.borderStrong : glass.border,
                            backgroundColor: active ? glass.surfaceActive : 'transparent',
                            color: active ? activeText : glass.textPrimary,
                          }}
                        >
                          <span className="flex h-4 items-center justify-center">
                            <span
                              aria-hidden="true"
                              className="block rounded-[2.5px] border-[1.4px]"
                              style={{
                                width: `${boxW}px`,
                                height: `${boxH}px`,
                                borderColor: active ? activeText : glass.textMuted,
                              }}
                            />
                          </span>
                          <span className="text-[10.5px] font-medium leading-none">
                            {preset.label}
                          </span>
                          <span
                            className="text-[8.5px] leading-none truncate max-w-full"
                            style={{ color: active ? activeSub : glass.textMuted }}
                          >
                            {preset.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div
                    className="space-y-1 border-t pt-2.5"
                    style={{ borderColor: glass.border }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      data-testid="export-png-button"
                      onClick={() => {
                        setDownloadOpen(false);
                        onExportPNG(exportFormat);
                      }}
                      className="liquid-glass-button flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2 text-left text-xs hover:bg-white/10"
                    >
                      <FileImage className="h-4 w-4 shrink-0 opacity-80" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">PNG image</div>
                        <div className="text-[10px] truncate" style={{ color: glass.textMuted }}>
                          Retina still · {selectedPreset.label} fitted
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="export-svg-button"
                      onClick={() => {
                        setDownloadOpen(false);
                        onExportSVG(exportFormat);
                      }}
                      className="liquid-glass-button flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2 text-left text-xs hover:bg-white/10"
                    >
                      <Sparkles className="h-4 w-4 shrink-0 opacity-80" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">SVG vector</div>
                        <div className="text-[10px] truncate" style={{ color: glass.textMuted }}>
                          Crisp Bézier paths · {selectedPreset.label}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      role="menuitem"
                      data-testid="export-html-button"
                      onClick={() => {
                        setDownloadOpen(false);
                        onExportHTML(exportFormat);
                      }}
                      className="liquid-glass-button flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2 text-left text-xs hover:bg-white/10"
                    >
                      <Code2 className="h-4 w-4 shrink-0 opacity-80" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">Embeddable HTML</div>
                        <div className="text-[10px] truncate" style={{ color: glass.textMuted }}>
                          Interactive widget · {selectedPreset.label}
                        </div>
                      </div>
                    </button>
                  </div>
                </motion.div>
              );
            })()}
          </AnimatePresence>

          {/* Expandable Up-Arrow Theme Color Gallery (All 33 Refined Palettes) */}
          <AnimatePresence>
            {themesOpen && (
              <motion.aside
                initial={{ opacity: 0, y: 12, scale: 0.965 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.975 }}
                transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.85 }}
                onClick={(e) => e.stopPropagation()}
                aria-label="All color themes"
                className="tg-scroll fixed right-3 bottom-[118px] left-3 z-30 mx-auto max-h-[calc(100dvh-210px)] w-[min(400px,calc(100vw-24px))] overflow-y-auto overscroll-contain rounded-3xl border p-4 liquid-glass sm:left-auto sm:right-6 sm:bottom-20 sm:mx-0 sm:max-h-[60vh]"
                style={glassVars}
              >
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <span className="font-display text-base font-bold tracking-tight">
                      Color themes
                    </span>
                    <span
                      className="ml-2 text-[10.5px] tabular-nums"
                      style={{ color: glass.textMuted }}
                    >
                      {PALETTES.length} palettes
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close color themes"
                    onClick={() => setThemesOpen(false)}
                    className="liquid-glass-button flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border"
                    style={{
                      borderColor: glass.border,
                      backgroundColor: 'transparent',
                      color: glass.textMuted,
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid cursor-pointer grid-cols-3 gap-1.5">
                  {PALETTES.map((p, idx) => {
                    const active = idx === paletteIndex;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={`${p.name} theme`}
                        aria-pressed={active}
                        data-active={active ? 'true' : 'false'}
                        onClick={() => onPaletteChange(idx)}
                        className="liquid-glass-button flex cursor-pointer items-center gap-2 rounded-xl border px-2 py-1.5 text-left"
                        style={{
                          borderColor: active ? glass.borderStrong : glass.border,
                          backgroundColor: active ? glass.surfaceHover : 'transparent',
                          color: glass.textPrimary,
                        }}
                      >
                        <span
                          className="pointer-events-none relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                          style={{
                            backgroundColor: p.bg,
                            borderColor: 'rgba(160,160,160,0.45)',
                          }}
                        >
                          <span
                            className="block h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: p.flower }}
                          />
                          <span
                            className="absolute -right-0.5 -bottom-0.5 block h-2 w-2 rounded-full border border-black/30"
                            style={{ backgroundColor: p.stem }}
                          />
                        </span>
                        <span className="pointer-events-none truncate text-[11px]">{p.name}</span>
                      </button>
                    );
                  })}
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Bottom Bar: Desktop minimalist layout + Mobile ergonomic Frosted Glass dock */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="fixed right-3 left-3 z-20 flex flex-col gap-2 transition-[bottom] duration-200 ease-out sm:right-6 sm:bottom-5 sm:left-6 sm:flex-row sm:items-center sm:justify-between"
            style={{
              bottom: 'calc(0.75rem + var(--tg-kb-inset, 0px))',
              paddingBottom: 'env(safe-area-inset-bottom)',
            }}
          >
            {/* Mobile-only compact touch actions row (hidden on desktop) */}
            <div className="flex items-center justify-between gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={onFocusKeyboard}
                aria-label="Open keyboard to type"
                className="liquid-glass-button relative flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5 text-xs liquid-glass whitespace-nowrap"
                style={glassVars}
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Tap to type</span>
              </button>

              {mode === 'type' && (
                <div
                  className="relative flex items-center gap-0.5 rounded-full border p-0.5 liquid-glass"
                  style={glassVars}
                >
                  <button
                    type="button"
                    data-testid="watering-toggle-mobile"
                    aria-label={wateringMode ? 'Cancel watering' : 'Water garden'}
                    aria-pressed={wateringMode}
                    title={wateringMode ? 'Cancel watering' : 'Water garden'}
                    onClick={onToggleWatering}
                    className="liquid-glass-button flex h-9 w-9 items-center justify-center rounded-full"
                    style={
                      wateringMode
                        ? {
                            backgroundColor: glass.isLightBg
                              ? 'rgba(14, 165, 233, 0.20)'
                              : 'rgba(125, 211, 252, 0.24)',
                            color: glass.isLightBg ? '#0369A1' : '#E0F2FE',
                            boxShadow: `inset 0 0 0 1px ${
                              glass.isLightBg
                                ? 'rgba(14, 165, 233, 0.48)'
                                : 'rgba(125, 211, 252, 0.55)'
                            }`,
                          }
                        : { color: glass.textPrimary }
                    }
                  >
                    {wateringMode ? (
                      <X className="h-3.5 w-3.5" />
                    ) : (
                      <WateringCanIcon size={17} />
                    )}
                  </button>
                  <button
                    type="button"
                    aria-label="Wither last letter"
                    onClick={onMobileWither}
                    className="liquid-glass-button flex h-9 w-9 items-center justify-center rounded-full"
                    style={{ color: glass.textPrimary }}
                  >
                    <Delete className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Clear garden"
                    onClick={onMobileClear}
                    className="liquid-glass-button flex h-9 w-9 items-center justify-center rounded-full"
                    style={{ color: glass.textPrimary }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Desktop unboxed typographic interaction hints + Watering Can tool right after bottom text */}
            <div className="hidden items-center gap-3 sm:flex">
              <div
                className="hidden items-center gap-2.5 text-xs tracking-[0.04em] transition-colors duration-500 lg:flex"
                style={{ color: glass.textMuted }}
              >
                {mode === 'speed' ? (
                  <>
                    <span>type the sentence</span>
                    <span aria-hidden="true">·</span>
                    <span>enter for next</span>
                  </>
                ) : (
                  <>
                    <span>type to grow</span>
                    <span aria-hidden="true">·</span>
                    <span>double-tap blooms</span>
                    <span aria-hidden="true">·</span>
                    <span>backspace withers</span>
                    <span aria-hidden="true">·</span>
                    <span>enter clears</span>
                  </>
                )}
              </div>

              {mode === 'type' && (
                <button
                  type="button"
                  data-testid="watering-toggle-desktop"
                  aria-label={wateringMode ? 'Cancel watering' : 'Water garden'}
                  aria-pressed={wateringMode}
                  title={
                    wateringMode
                      ? 'Cancel watering (Esc)'
                      : 'Pour water on flowers & letters to grow more'
                  }
                  onClick={onToggleWatering}
                  className="liquid-glass liquid-glass-button relative flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium tracking-[0.02em]"
                  style={{
                    ...glassVars,
                    ...(wateringMode
                      ? {
                          backgroundColor: glass.isLightBg
                            ? 'rgba(14, 165, 233, 0.16)'
                            : 'rgba(125, 211, 252, 0.22)',
                          borderColor: glass.isLightBg
                            ? 'rgba(14, 165, 233, 0.45)'
                            : 'rgba(125, 211, 252, 0.52)',
                          color: glass.isLightBg ? '#0369A1' : '#E0F2FE',
                        }
                      : {}),
                  }}
                >
                  {wateringMode ? (
                    <>
                      <X className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </>
                  ) : (
                    <>
                      <WateringCanIcon size={15} />
                      <span>Water</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Unified Frosted Glass Dock */}
            <div
              className="relative flex w-full items-center justify-between gap-2 rounded-full border px-2 py-1.5 liquid-glass sm:ml-auto sm:w-auto sm:max-w-[min(640px,calc(100vw-48px))] sm:justify-end sm:px-2.5"
              style={glassVars}
            >
              {/* Quick Swatches + Up-Arrow More Themes Trigger */}
              <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial">
                <div
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:max-w-[300px] sm:flex-initial sm:gap-1.5"
                  role="group"
                  aria-label="Color palettes"
                >
                  {PALETTES.slice(0, 10).map((p, idx) => {
                    const active = idx === paletteIndex;
                    const ringColor = active
                      ? glass.isLightBg
                        ? '#111111'
                        : '#FFFFFF'
                      : 'rgba(148,148,148,0.40)';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        aria-label={p.name}
                        aria-pressed={active}
                        title={p.name}
                        onClick={() => onPaletteChange(idx)}
                        className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full p-0 transition-[transform,border-color,box-shadow] duration-300 ease-out hover:scale-115 focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-[21px] sm:w-[21px]"
                        style={{
                          backgroundColor: p.bg,
                          border: active ? `2px solid ${ringColor}` : `1px solid ${ringColor}`,
                          boxShadow: active ? `0 0 0 2px ${p.flower}38` : 'none',
                          transform: active ? 'scale(1.14)' : 'scale(1)',
                        }}
                      >
                        <span
                          className="pointer-events-none block h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: p.flower }}
                        />
                      </button>
                    );
                  })}
                </div>

                {/* Up-Arrow Button to open all 33 color themes */}
                <button
                  type="button"
                  aria-expanded={themesOpen}
                  aria-label="More color themes"
                  title="More color themes"
                  data-active={themesOpen || paletteIndex >= 10 ? 'true' : 'false'}
                  onClick={handleToggleThemesClick}
                  className="liquid-glass-button flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-full border sm:h-6 sm:w-6"
                  style={{
                    borderColor: themesOpen || paletteIndex >= 10 ? glass.borderStrong : glass.border,
                    backgroundColor:
                      paletteIndex >= 10 && !themesOpen
                        ? palette.bg
                        : themesOpen
                          ? glass.surfaceHover
                          : 'transparent',
                    color: paletteIndex >= 10 && !themesOpen ? palette.flower : glass.textPrimary,
                  }}
                >
                  <ChevronUp
                    className="h-3.5 w-3.5 transition-transform duration-200"
                    style={{ transform: themesOpen ? 'rotate(180deg)' : 'rotate(0deg)' }}
                  />
                </button>
              </div>

              <span
                aria-hidden="true"
                className="h-4 w-px shrink-0 transition-colors duration-500"
                style={{ backgroundColor: glass.borderStrong }}
              />

              {/* Compact Frosted Glass Actions: Tune + Download */}
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  aria-expanded={tuneOpen}
                  aria-label="Tune garden"
                  data-active={tuneOpen ? 'true' : 'false'}
                  onClick={handleToggleTuneClick}
                  className="liquid-glass-button flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs tracking-[0.04em] whitespace-nowrap shrink-0 sm:min-h-0"
                  style={{
                    borderColor: tuneOpen ? glass.borderStrong : glass.border,
                    backgroundColor: tuneOpen ? glass.surfaceHover : 'transparent',
                    color: glass.textPrimary,
                  }}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Tune</span>
                </button>

                {mode === 'type' && (
                  <button
                    type="button"
                    aria-expanded={downloadOpen}
                    aria-haspopup="menu"
                    aria-label="Download garden"
                    data-active={downloadOpen ? 'true' : 'false'}
                    onClick={handleToggleDownloadClick}
                    className="liquid-glass-button flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs tracking-[0.04em] whitespace-nowrap shrink-0 sm:min-h-0"
                    style={{
                      borderColor: downloadOpen ? glass.borderStrong : glass.border,
                      backgroundColor: downloadOpen ? glass.surfaceHover : 'transparent',
                      color: glass.textPrimary,
                    }}
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Download</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </>
  );
});
