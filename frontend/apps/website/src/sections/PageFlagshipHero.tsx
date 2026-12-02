import React from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';

export interface PageFlagshipHeroProps {
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  rightSlot?: React.ReactNode;
  bottomSlot?: React.ReactNode;
  align?: 'center' | 'left';
  statusDot?: boolean;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

/**
 * Reusable 2026 Flagship Architectural Hero for all SomBill landing pages
 * (Products, Solutions, Pricing, Resources, Company).
 * Shares the exact Obsidian Velvet (Dark) & Warm Alabaster (Light) DNA as the Home Hero.
 */
export const PageFlagshipHero: React.FC<PageFlagshipHeroProps> = ({
  eyebrow,
  title,
  subtitle,
  actions,
  rightSlot,
  bottomSlot,
  align = 'center',
  statusDot = true,
}) => {
  const mouseX = useMotionValue(520);
  const mouseY = useMotionValue(180);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 24, mass: 0.4 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 24, mass: 0.4 });
  const spotlightBg = useMotionTemplate`radial-gradient(580px circle at ${smoothX}px ${smoothY}px, rgba(249, 115, 22, 0.11), rgba(220, 38, 38, 0.05) 40%, transparent 72%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const isSplit = Boolean(rightSlot);
  const isCentered = !isSplit && align === 'center';

  return (
    <section
      onMouseMove={handleMouseMove}
      className="flagship-hero-shell relative overflow-hidden pt-12 sm:pt-16 pb-12 sm:pb-16 px-4 sm:px-6 lg:px-8"
    >
      {/* Architectural Canvas Layers */}
      <div className="flagship-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="flagship-hero-grain pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="flagship-orb-primary pointer-events-none absolute opacity-75" aria-hidden="true" />
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ background: spotlightBg }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-7xl mx-auto space-y-10">
        {isSplit ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-8 space-y-5">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full flagship-status-pill"
              >
                {statusDot && (
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                )}
                <span className="text-[11px] font-mono font-bold tracking-wide uppercase text-slate-200 [.light-theme_&]:text-stone-700">
                  {eyebrow}
                </span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.06, ease: EASE_OUT_EXPO }}
                className="flagship-subpage-title text-white [.light-theme_&]:text-stone-950 text-balance"
              >
                {title}
              </motion.h1>

              {subtitle && (
                <motion.p
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.12, ease: EASE_OUT_EXPO }}
                  className="text-base sm:text-[17px] leading-[1.68] text-slate-300 [.light-theme_&]:text-stone-600 max-w-2xl"
                >
                  {subtitle}
                </motion.p>
              )}

              {actions && (
                <motion.div
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.18, ease: EASE_OUT_EXPO }}
                  className="pt-1 flex flex-wrap items-center gap-3.5"
                >
                  {actions}
                </motion.div>
              )}
            </div>

            <motion.div
              initial={{ opacity: 0, y: 22, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, delay: 0.15, ease: EASE_OUT_EXPO }}
              className="lg:col-span-4"
            >
              {rightSlot}
            </motion.div>
          </div>
        ) : (
          <div className={isCentered ? 'text-center max-w-4xl mx-auto space-y-5' : 'max-w-4xl space-y-5'}>
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
              className={`inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full flagship-status-pill ${
                isCentered ? 'mx-auto' : ''
              }`}
            >
              {statusDot && (
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
              )}
              <span className="text-[11px] font-mono font-bold tracking-wide uppercase text-slate-200 [.light-theme_&]:text-stone-700">
                {eyebrow}
              </span>
            </motion.div>

            <motion.h1
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.06, ease: EASE_OUT_EXPO }}
              className="flagship-subpage-title text-white [.light-theme_&]:text-stone-950 text-balance"
            >
              {title}
            </motion.h1>

            {subtitle && (
              <motion.p
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.12, ease: EASE_OUT_EXPO }}
                className={`text-base sm:text-[17px] leading-[1.68] text-slate-300 [.light-theme_&]:text-stone-600 ${
                  isCentered ? 'max-w-2xl mx-auto' : 'max-w-2xl'
                }`}
              >
                {subtitle}
              </motion.p>
            )}

            {actions && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.18, ease: EASE_OUT_EXPO }}
                className={`pt-1 flex flex-wrap items-center gap-3.5 ${isCentered ? 'justify-center' : ''}`}
              >
                {actions}
              </motion.div>
            )}
          </div>
        )}

        {bottomSlot && (
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.22, ease: EASE_OUT_EXPO }}
          >
            {bottomSlot}
          </motion.div>
        )}
      </div>
    </section>
  );
};
