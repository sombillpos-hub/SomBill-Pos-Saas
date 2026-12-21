import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useMotionTemplate, useMotionValue, useSpring } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  PlayCircle,
  Rocket,
  ShieldCheck,
  Wifi,
  Zap,
} from 'lucide-react';
import { Language } from '../utils/currency';
import { HeroSpatialShowcase } from './HeroSpatialShowcase';

export interface HeroFlagshipSectionProps {
  lang: Language;
  exchangeRate: number;
  onOpenDemoModal: () => void;
  onLaunchLiveApp: (mode: 'cashier' | 'waiter' | 'manager' | 'admin') => void;
  onToast: (msg: string) => void;
}

const EASE_OUT_EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1];

const HERO_PHRASES_EN = [
  'Modern Restaurants.',
  'ZAAD & e-Dahab Pay.',
  'Smart NFC Dining.',
  'Offline Kitchen KDS.',
  'Multi-Branch Hotels.',
];

const HERO_RAIL = [
  { name: 'Telesom ZAAD', meta: '*880#' },
  { name: 'Dahabshiil e-Dahab', meta: 'USSD push' },
  { name: 'EVC Plus', meta: '*770#' },
  { name: 'Visa / Mastercard', meta: 'card' },
  { name: 'USD ⇄ SLSH', meta: 'dual ledger' },
  { name: 'Offline LAN Mesh', meta: '14ms' },
  { name: 'NFC Table Pucks', meta: 'NTAG215' },
  { name: '80mm Thermal', meta: 'ESC/POS' },
  { name: 'Kitchen KDS', meta: 'live' },
  { name: 'MOF VAT', meta: 'Z-Report' },
];

const HERO_PHRASES_SO = [
  'Makhaayadaha Casriga.',
  'Bixinta ZAAD & e-Dahab.',
  'Dalbashada NFC & QR.',
  'Shaashadda Jikada KDS.',
  'Huteelada & Laamaha.',
];

export const HeroFlagshipSection: React.FC<HeroFlagshipSectionProps> = ({
  lang,
  exchangeRate,
  onOpenDemoModal,
  onLaunchLiveApp,
  onToast,
}) => {
  const phrases = lang === 'so' ? HERO_PHRASES_SO : HERO_PHRASES_EN;
  const [phraseIndex, setPhraseIndex] = useState(0);

  // Silky 60fps cursor-following spotlight via motion values (zero React re-renders)
  const mouseX = useMotionValue(520);
  const mouseY = useMotionValue(260);
  const smoothX = useSpring(mouseX, { stiffness: 120, damping: 24, mass: 0.4 });
  const smoothY = useSpring(mouseY, { stiffness: 120, damping: 24, mass: 0.4 });
  const spotlightBg = useMotionTemplate`radial-gradient(640px circle at ${smoothX}px ${smoothY}px, rgba(243, 106, 25, 0.13), rgba(216, 23, 11, 0.06) 38%, transparent 72%)`;

  useEffect(() => {
    setPhraseIndex(0);
  }, [lang]);

  useEffect(() => {
    const id = setInterval(() => {
      setPhraseIndex((prev) => (prev + 1) % phrases.length);
    }, 3200);
    return () => clearInterval(id);
  }, [phrases.length]);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  return (
    <section
      onMouseMove={handleMouseMove}
      className="flagship-hero-shell relative overflow-hidden pt-12 sm:pt-16 lg:pt-20 pb-14 lg:pb-16 px-4 sm:px-6 lg:px-8"
    >
      {/* Atmospheric Architectural Layers */}
      <div className="flagship-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="flagship-hero-grain pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="flagship-orb-primary pointer-events-none absolute" aria-hidden="true" />
      <div className="flagship-orb-secondary pointer-events-none absolute" aria-hidden="true" />
      {/* Ember Horizon: SomBill's signature sunrise arc at the foot of the hero */}
      <div className="ember-horizon" aria-hidden="true" />

      {/* 60fps Cursor-Reactive Spotlight */}
      <motion.div
        className="pointer-events-none absolute inset-0"
        style={{ background: spotlightBg }}
        aria-hidden="true"
      />

      {/* Main Content Container */}
      <div className="relative z-10 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* ===============================================================
              LEFT COLUMN (6 cols): MONUMENTAL EDITORIAL TYPOGRAPHY & CTAS
             =============================================================== */}
          <div className="lg:col-span-6 space-y-6">
            {/* 1. Precision Live Status Capsule */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: EASE_OUT_EXPO }}
              className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full flagship-status-pill"
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              <span className="text-[11px] font-mono font-bold tracking-wide uppercase text-slate-200 [.light-theme_&]:text-slate-700">
                {lang === 'so' ? 'SomBill OS 2026 · Geeska Afrika' : 'SomBill OS 2026 · Somaliland & East Africa'}
              </span>
              <span className="hidden sm:inline-block w-px h-3 bg-white/15 [.light-theme_&]:bg-slate-300" />
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-emerald-400 [.light-theme_&]:text-emerald-700">
                <ShieldCheck className="w-3.5 h-3.5" />
                520+ Venues
              </span>
            </motion.div>

            {/* 2. Monumental 3-Line Editorial Headline with Kinetic Blur-Slide Slot */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.08, ease: EASE_OUT_EXPO }}
              className="space-y-1"
            >
              <h1 className="flagship-display-title text-white [.light-theme_&]:text-stone-950">
                <span className="block">
                  {lang === 'so' ? 'Nidaamka Casriga ah ee' : 'The Operating System for'}
                </span>

                <span className="relative block h-[1.18em] overflow-hidden my-0.5">
                  <AnimatePresence mode="wait">
                    <motion.span
                      key={phrases[phraseIndex]}
                      initial={{ opacity: 0, y: '48%' }}
                      animate={{ opacity: 1, y: '0%' }}
                      exit={{ opacity: 0, y: '-48%' }}
                      transition={{ duration: 0.55, ease: EASE_OUT_EXPO }}
                      className="flagship-gradient-word block leading-[1.12]"
                    >
                      {phrases[phraseIndex]}
                    </motion.span>
                  </AnimatePresence>
                </span>

                <span className="block text-slate-300 [.light-theme_&]:text-stone-700 font-bold">
                  {lang === 'so' ? 'Somaliland & Geeska Afrika.' : 'Built for East Africa.'}
                </span>
              </h1>
            </motion.div>

            {/* 3. Breathable Editorial Lead Copy (Zero Box-Trap) */}
            <motion.p
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.16, ease: EASE_OUT_EXPO }}
              className="text-base sm:text-[17.5px] leading-[1.68] text-slate-300 [.light-theme_&]:text-stone-600 max-w-xl font-normal"
            >
              {lang === 'so' ? (
                <>
                  Ku maamul makhaayaddaada ama huteelkaaga{' '}
                  <strong className="text-white [.light-theme_&]:text-stone-950 font-semibold">Touchscreen POS</strong>,
                  dalbashada degdegga ah ee{' '}
                  <strong className="text-white [.light-theme_&]:text-stone-950 font-semibold">NFC &amp; QR Menu</strong>
                  , shaashadaha jikada{' '}
                  <strong className="text-white [.light-theme_&]:text-stone-950 font-semibold">Kitchen KDS</strong>, iyo
                  lacag-bixinta tooska ah ee{' '}
                  <strong className="text-[#FC8321] [.light-theme_&]:text-[#c2410c] font-bold">
                    Telesom ZAAD &amp; Dahabshiil e-Dahab
                  </strong>{' '}
                  — xitaa marka internetku go’o.
                </>
              ) : (
                <>
                  Run high-volume dining on one unified platform:{' '}
                  <strong className="text-white [.light-theme_&]:text-stone-950 font-semibold">Touchscreen POS</strong>,
                  instant{' '}
                  <strong className="text-white [.light-theme_&]:text-stone-950 font-semibold">
                    NFC &amp; QR Table Ordering
                  </strong>
                  , real-time{' '}
                  <strong className="text-white [.light-theme_&]:text-stone-950 font-semibold">Kitchen KDS</strong>, and
                  native{' '}
                  <strong className="text-[#FC8321] [.light-theme_&]:text-[#c2410c] font-bold">
                    Telesom ZAAD &amp; Dahabshiil e-Dahab
                  </strong>{' '}
                  checkout — engineered to stay 100% live even when internet drops.
                </>
              )}
            </motion.p>

            {/* 4. Signature Dual CTA Row */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.24, ease: EASE_OUT_EXPO }}
              className="flex flex-wrap items-center gap-3.5 pt-1"
            >
              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={onOpenDemoModal}
                className="flagship-primary-btn px-6 py-4 rounded-2xl text-white font-bold text-sm sm:text-[15px] inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
              >
                <Rocket className="w-4 h-4 shrink-0" />
                <span>{lang === 'so' ? 'Ka Hirgeli Xaruntaada' : 'Deploy SomBill in Your Branch'}</span>
                <ArrowRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </motion.button>

              <motion.button
                type="button"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => onLaunchLiveApp('cashier')}
                className="flagship-secondary-btn px-5 py-4 rounded-2xl font-bold text-sm sm:text-[15px] inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
              >
                <PlayCircle className="w-4 h-4 text-[#F36A19] shrink-0" />
                <span>{lang === 'so' ? 'Tijaabi Live POS' : 'Launch Interactive Live POS'}</span>
              </motion.button>
            </motion.div>

            {/* 5. Minimalist Hairline Live Telemetry Rail (All 4 Interactive Toasts Preserved) */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.34, ease: EASE_OUT_EXPO }}
              className="pt-2"
            >
              <div className="flagship-telemetry-rail flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToast('ZAAD *880# & e-Dahab USSD Push — Verified 2.8s average checkout speed')}
                  className="flagship-telemetry-item cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>ZAAD *880# · 2.8s</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToast('100% Offline Local LAN Mesh — 14ms sync across POS, Watch & Kitchen KDS')}
                  className="flagship-telemetry-item cursor-pointer"
                >
                  <Wifi className="w-3.5 h-3.5 text-[#F36A19] shrink-0" />
                  <span>Offline LAN · 14ms</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onToast(`Live Dual-Currency Ledger: 1 USD = ${exchangeRate.toLocaleString('en-US')} SLSH`)
                  }
                  className="flagship-telemetry-item cursor-pointer"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>1 USD = {exchangeRate.toLocaleString('en-US')} SLSH</span>
                </button>

                <button
                  type="button"
                  onClick={() => onToast('Automated Somaliland MOF 4.8% VAT & Z-Report Compliance')}
                  className="flagship-telemetry-item cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>MOF 4.8% VAT</span>
                </button>
              </div>
            </motion.div>
          </div>

          {/* ===============================================================
              RIGHT COLUMN (6 cols): SPATIAL 3D ECOSYSTEM COMMAND DECK
             =============================================================== */}
          <motion.div
            initial={{ opacity: 0, y: 28, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.18, ease: EASE_OUT_EXPO }}
            className="lg:col-span-6"
          >
            <HeroSpatialShowcase
              lang={lang}
              exchangeRate={exchangeRate}
              onLaunchLiveApp={onLaunchLiveApp}
              onToast={onToast}
            />
          </motion.div>
        </div>

        {/* Works-with rail: payment rails, hardware and compliance SomBill speaks natively */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.5, ease: EASE_OUT_EXPO }}
          className="mt-12 lg:mt-14"
        >
          <div className="mb-3 text-center text-[10.5px] font-mono font-bold uppercase tracking-[0.24em] text-slate-400 [.light-theme_&]:text-stone-500">
            {lang === 'so' ? 'Wuxuu si toos ah ula shaqeeyaa' : 'Works natively with'}
          </div>
          <div className="ember-rail">
            {[0, 1].map((copy) => (
              <div key={copy} className="ember-rail__track" aria-hidden={copy === 1}>
                {HERO_RAIL.map((r) => (
                  <span key={r.name} className="ember-rail__item">
                    <span className="ember-rail__dot" />
                    {r.name}
                    <span className="ember-rail__meta">{r.meta}</span>
                  </span>
                ))}
              </div>
            ))}
          </div>
        </motion.div>

        {/* Minimalist Scroll Cue */}
        <motion.a
          href="#live-simulator"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.65 }}
          className="mt-10 lg:mt-12 flex flex-col items-center justify-center gap-1 text-slate-400 [.light-theme_&]:text-stone-500 hover:text-[#F36A19] transition-colors"
        >
          <span className="text-[10px] font-mono uppercase tracking-[0.2em]">
            {lang === 'so' ? 'Hoos u deg si aad u aragto 13-ka Module' : 'Explore Live Simulator & 13 Modules'}
          </span>
          <ChevronDown className="w-4 h-4 text-[#F36A19] animate-scroll-bounce" />
        </motion.a>
      </div>
    </section>
  );
};
