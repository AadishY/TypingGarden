import { useState, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Code2,
  Delete,
  Download,
  FileImage,
  Keyboard,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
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
  relativeLuminance,
} from '../engine/palettes';
import type { GardenSettings } from '../engine/gardenLogic';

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
  onExportPNG: () => void;
  onExportSVG: () => void;
  onExportHTML: () => void;
  onFocusKeyboard: () => void;
  onMobileCut: () => void;
  onMobileWither: () => void;
  onMobileClear: () => void;
}

const QUICK_FONT_COUNT = 6;
const BOTANICAL_FLOWERS = FLOWER_STYLES.filter((f) => f.group === 'botanical');
const DOODLE_FLOWERS = FLOWER_STYLES.filter((f) => f.group === 'doodle');

export function LiquidControls({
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
  onExportPNG,
  onExportSVG,
  onExportHTML,
  onFocusKeyboard,
  onMobileCut,
  onMobileWither,
  onMobileClear,
}: LiquidControlsProps) {
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [themesOpen, setThemesOpen] = useState(false);
  const [fontsExpanded, setFontsExpanded] = useState(false);

  const glassVars: CSSProperties = {
    backgroundColor: glass.surface,
    borderColor: glass.border,
    color: glass.textPrimary,
    ['--glass-highlight' as string]: glass.highlight,
    ['--glass-edge' as string]: glass.edge,
    ['--glass-sheen-top' as string]: glass.sheenTop,
    ['--glass-sheen-bottom' as string]: glass.sheenBottom,
    ['--slider-track' as string]: glass.sliderTrack,
    ['--slider-thumb' as string]: glass.sliderThumb,
  };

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
      {/* Top-left Frosted Glass GitHub Profile Pill */}
      <a
        href="https://github.com/AadishY"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="AadishY on GitHub"
        onClick={(e) => e.stopPropagation()}
        className="fixed top-3.5 left-3.5 z-30 inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs tracking-[0.04em] liquid-glass liquid-glass-button sm:top-4 sm:left-4 sm:px-3.5"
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

      {/* Top-right Frosted Glass Mode Switcher */}
      <div
        className="fixed top-3.5 right-3.5 z-30 flex items-center gap-0.5 rounded-full border p-1 liquid-glass sm:top-4 sm:right-4"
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
              className="relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 text-xs tracking-[0.04em] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 sm:px-4"
              style={{
                color: active ? activeText : glass.textMuted,
              }}
            >
              {active && (
                <motion.span
                  layoutId="tg-mode-pill"
                  transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                  className="absolute inset-0 -z-10 rounded-full"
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

      {/* Type & Speed Mode Bottom Bar + Floating Popovers */}
      {showCanvasDock && (
        <>
          {/* Tune Popover (Frosted Glass) */}
          <AnimatePresence>
            {tuneOpen && (
              <motion.aside
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                aria-label="Garden tuning"
                className="fixed right-3 bottom-24 z-30 max-h-[72vh] w-[min(368px,calc(100vw-24px))] overflow-y-auto rounded-3xl border p-4.5 liquid-glass sm:right-6 sm:bottom-20 sm:p-5"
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
                      backgroundColor: glass.surfaceHover,
                      color: glass.textMuted,
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* 13 Flower Collections: Botanical (10) + Doodle Sketch (3) */}
                <div className="mb-4">
                  <div className="mb-2 flex items-center justify-between">
                    <span
                      className="text-[11px] tracking-[0.06em]"
                      style={{ color: glass.textMuted }}
                    >
                      Botanical blooms
                    </span>
                    <span
                      className="text-[10.5px]"
                      style={{ color: glass.textMuted }}
                    >
                      {palette.name}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BOTANICAL_FLOWERS.map((st) => {
                      const active = settings.flowerStyle === st.id;
                      const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
                      const activeSub = glass.isLightBg ? 'rgba(255,255,255,0.75)' : 'rgba(10,10,10,0.68)';
                      return (
                        <button
                          key={st.id}
                          type="button"
                          data-active={active ? 'true' : 'false'}
                          onClick={() => onSettingsChange({ flowerStyle: st.id as FlowerStyle })}
                          className="liquid-glass-button cursor-pointer rounded-xl border px-2 py-1.5 text-left"
                          style={{
                            borderColor: active ? glass.borderStrong : glass.border,
                            backgroundColor: active ? glass.surfaceActive : glass.surfaceHover,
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

                  <div
                    className="mt-3 mb-1.5 flex items-center justify-between text-[11px] tracking-[0.06em]"
                    style={{ color: glass.textMuted }}
                  >
                    <span>Doodle sketch</span>
                    <span className="text-[10px] opacity-80">{DOODLE_FLOWERS.length} styles</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {DOODLE_FLOWERS.map((st) => {
                      const active = settings.flowerStyle === st.id;
                      const activeText = glass.isLightBg ? '#FFFFFF' : '#0A0A0A';
                      const activeSub = glass.isLightBg ? 'rgba(255,255,255,0.75)' : 'rgba(10,10,10,0.68)';
                      return (
                        <button
                          key={st.id}
                          type="button"
                          data-active={active ? 'true' : 'false'}
                          onClick={() => onSettingsChange({ flowerStyle: st.id as FlowerStyle })}
                          className="liquid-glass-button cursor-pointer rounded-xl border px-2 py-1.5 text-left"
                          style={{
                            borderColor: active ? glass.borderStrong : glass.border,
                            backgroundColor: active ? glass.surfaceActive : glass.surfaceHover,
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
                      const activeSub = glass.isLightBg ? 'rgba(255,255,255,0.75)' : 'rgba(10,10,10,0.68)';
                      return (
                        <button
                          key={f.id}
                          type="button"
                          data-active={active ? 'true' : 'false'}
                          onClick={() => onSettingsChange({ fontId: f.id as FontFamilyId })}
                          className="liquid-glass-button cursor-pointer rounded-xl border px-2 py-1.5 text-center"
                          style={{
                            borderColor: active ? glass.borderStrong : glass.border,
                            backgroundColor: active ? glass.surfaceActive : glass.surfaceHover,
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
                            backgroundColor: active ? glass.surfaceActive : glass.surfaceHover,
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
                      max={1.5}
                      step={0.1}
                      value={settings.density}
                      onChange={(e) => onSettingsChange({ density: parseFloat(e.target.value) })}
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

                  <div className="flex items-center justify-between pt-1">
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
                </div>
              </motion.aside>
            )}
          </AnimatePresence>

          {/* Consolidated Download Popover (Type Mode Only) */}
          <AnimatePresence>
            {mode === 'type' && downloadOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                role="menu"
                aria-label="Download options"
                className="fixed right-3 bottom-24 z-30 w-56 rounded-3xl border p-2 liquid-glass sm:right-6 sm:bottom-20"
                style={glassVars}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDownloadOpen(false);
                    onExportPNG();
                  }}
                  className="liquid-glass-button flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <FileImage className="h-4 w-4 shrink-0 opacity-80" />
                  <div>
                    <div className="font-medium">PNG image</div>
                    <div className="text-[10px]" style={{ color: glass.textMuted }}>
                      High-res garden still
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDownloadOpen(false);
                    onExportSVG();
                  }}
                  className="liquid-glass-button mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <Sparkles className="h-4 w-4 shrink-0 opacity-80" />
                  <div>
                    <div className="font-medium">SVG vector</div>
                    <div className="text-[10px]" style={{ color: glass.textMuted }}>
                      Scalable botanical paths
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setDownloadOpen(false);
                    onExportHTML();
                  }}
                  className="liquid-glass-button mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-transparent px-3 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <Code2 className="h-4 w-4 shrink-0 opacity-80" />
                  <div>
                    <div className="font-medium">Embeddable HTML</div>
                    <div className="text-[10px]" style={{ color: glass.textMuted }}>
                      Clean interactive site widget
                    </div>
                  </div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Expandable Up-Arrow Theme Color Gallery (All 33 Refined Palettes) */}
          <AnimatePresence>
            {themesOpen && (
              <motion.aside
                initial={{ opacity: 0, y: 12, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.97 }}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                onClick={(e) => e.stopPropagation()}
                aria-label="All color themes"
                className="fixed right-3 bottom-24 z-30 max-h-[60vh] w-[min(400px,calc(100vw-24px))] overflow-y-auto rounded-3xl border p-4 liquid-glass sm:right-6 sm:bottom-20"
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
                      backgroundColor: glass.surfaceHover,
                      color: glass.textMuted,
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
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
                          className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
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
                        <span className="truncate text-[11px]">{p.name}</span>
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
            className="fixed right-3 bottom-3 left-3 z-20 flex flex-col gap-2 sm:right-6 sm:bottom-5 sm:left-6 sm:flex-row sm:items-center sm:justify-between"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {/* Mobile-only compact touch actions row (hidden on desktop) */}
            <div className="flex items-center justify-between gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={onFocusKeyboard}
                aria-label="Open keyboard to type"
                className="liquid-glass-button relative flex flex-1 items-center justify-center gap-1.5 rounded-full border px-3 py-2 text-xs liquid-glass whitespace-nowrap"
                style={glassVars}
              >
                <Keyboard className="h-3.5 w-3.5" />
                <span>Tap to type</span>
              </button>

              {mode === 'type' && (
                <div
                  className="relative flex items-center gap-0.5 rounded-full border p-1 liquid-glass"
                  style={glassVars}
                >
                  <button
                    type="button"
                    aria-label="Cut stems"
                    onClick={onMobileCut}
                    className="liquid-glass-button flex h-8 w-9 items-center justify-center rounded-full"
                    style={{ color: glass.textPrimary }}
                  >
                    <Scissors className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Wither last letter"
                    onClick={onMobileWither}
                    className="liquid-glass-button flex h-8 w-9 items-center justify-center rounded-full"
                    style={{ color: glass.textPrimary }}
                  >
                    <Delete className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Clear garden"
                    onClick={onMobileClear}
                    className="liquid-glass-button flex h-8 w-9 items-center justify-center rounded-full"
                    style={{ color: glass.textPrimary }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Desktop unboxed typographic interaction hints */}
            <div
              className="hidden items-center gap-2.5 text-xs tracking-[0.04em] lg:flex"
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
                  <span>space cuts</span>
                  <span aria-hidden="true">·</span>
                  <span>backspace withers</span>
                  <span aria-hidden="true">·</span>
                  <span>enter clears</span>
                </>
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
                  className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:max-w-[300px] sm:flex-initial"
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
                        className="flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full p-0 transition-transform duration-150 hover:scale-120 focus-visible:outline-2 focus-visible:outline-offset-2 sm:h-[21px] sm:w-[21px]"
                        style={{
                          backgroundColor: p.bg,
                          border: active ? `2px solid ${ringColor}` : `1px solid ${ringColor}`,
                          transform: active ? 'scale(1.15)' : 'scale(1)',
                        }}
                      >
                        <span
                          className="block h-2.5 w-2.5 rounded-full"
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
                  className="liquid-glass-button flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full border"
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
                className="h-4 w-px shrink-0"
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
                  className="liquid-glass-button flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs tracking-[0.04em] whitespace-nowrap shrink-0 sm:px-3"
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
                    className="liquid-glass-button flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs tracking-[0.04em] whitespace-nowrap shrink-0 sm:px-3"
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
}
