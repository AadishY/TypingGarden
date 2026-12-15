import { memo, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { mixHex, rgba, type GardenPalette, type GlassThemeTokens } from '../engine/palettes';

interface AmbientBackdropProps {
  palette: GardenPalette;
  glass: GlassThemeTokens;
  glow: number;
}

export const AmbientBackdrop = memo(function AmbientBackdrop({
  palette,
  glass,
  glow,
}: AmbientBackdropProps) {
  const glowScale = Math.max(0, Math.min(1.4, glow));
  const isLight = glass.isLightBg;

  const layers = useMemo(() => {
    if (glowScale <= 0.01) return null;
    const bridge = mixHex(palette.flower, palette.stem, 0.5);
    const warmMix = mixHex(palette.flower, palette.line, 0.36);
    const coolMix = mixHex(palette.stem, palette.line, 0.34);
    const harmonicMid = mixHex(warmMix, coolMix, 0.5);

    const primaryStrength = (isLight ? 0.14 : 0.28) * glowScale;
    const secondaryStrength = (isLight ? 0.13 : 0.25) * glowScale;
    const bridgeStrength = (isLight ? 0.09 : 0.18) * glowScale;
    const coreStrength = (isLight ? 0.07 : 0.13) * glowScale;

    return {
      mobileBg: [
        `radial-gradient(circle 76vw at 16% 16%, ${rgba(palette.flower, primaryStrength * 0.95)} 0%, ${rgba(warmMix, primaryStrength * 0.45)} 34%, ${rgba(bridge, primaryStrength * 0.16)} 58%, transparent 78%)`,
        `radial-gradient(circle 74vw at 86% 84%, ${rgba(palette.stem, secondaryStrength * 0.95)} 0%, ${rgba(coolMix, secondaryStrength * 0.42)} 36%, ${rgba(bridge, secondaryStrength * 0.14)} 60%, transparent 78%)`,
        `radial-gradient(ellipse 84vw 48vh at 50% 48%, ${rgba(harmonicMid, bridgeStrength * 0.78)} 0%, transparent 72%)`,
      ].join(', '),
      auraA: `radial-gradient(circle at 46% 46%, ${rgba(palette.flower, primaryStrength)} 0%, ${rgba(warmMix, primaryStrength * 0.56)} 26%, ${rgba(bridge, primaryStrength * 0.22)} 52%, transparent 74%)`,
      auraB: `radial-gradient(circle at 52% 52%, ${rgba(palette.stem, secondaryStrength)} 0%, ${rgba(coolMix, secondaryStrength * 0.54)} 28%, ${rgba(bridge, secondaryStrength * 0.22)} 54%, transparent 76%)`,
      auraC: `radial-gradient(ellipse at 50% 48%, ${rgba(harmonicMid, bridgeStrength)} 0%, ${rgba(palette.line, coreStrength)} 34%, ${rgba(bridge, coreStrength * 0.45)} 56%, transparent 74%)`,
      rimBg: [
        `radial-gradient(circle 44vw at 84% 16%, ${rgba(warmMix, coreStrength * 0.88)} 0%, transparent 72%)`,
        `radial-gradient(circle 44vw at 16% 84%, ${rgba(coolMix, coreStrength * 0.88)} 0%, transparent 72%)`,
      ].join(', '),
    };
  }, [palette.flower, palette.stem, palette.line, isLight, glowScale]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden"
      style={{
        backgroundColor: palette.bg,
        transition: 'background-color 580ms cubic-bezier(0.22, 1, 0.36, 1)',
      }}
    >
      <AnimatePresence initial={false}>
        {layers && (
          <motion.div
            key={palette.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 will-change-[opacity]"
          >
            {/* Rich yet ultra-fast single-layer chromatic mix on mobile for silky 60fps */}
            <div
              className="absolute inset-0 sm:hidden"
              style={{ backgroundImage: layers.mobileBg }}
            />

            {/* Multi-layered fluid chromatic color-mixing aura on tablet & desktop (GPU-fast, zero blend-mode stall) */}
            <div className="hidden sm:block">
              <div
                className="animate-aura-a absolute -top-[18vw] -left-[12vw] h-[72vw] w-[72vw] rounded-full will-change-transform"
                style={{ background: layers.auraA }}
              />
              <div
                className="animate-aura-b absolute -right-[12vw] -bottom-[20vw] h-[70vw] w-[70vw] rounded-full will-change-transform"
                style={{ background: layers.auraB }}
              />
              <div
                className="animate-aura-c absolute top-[12%] left-[16%] h-[68vh] w-[68vw] rounded-full will-change-transform"
                style={{ background: layers.auraC }}
              />
              <div
                className="absolute inset-0"
                style={{ backgroundImage: layers.rimBg }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});
