import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import {
  BarChart3,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Coffee,
  Flame,
  LayoutGrid,
  Monitor,
  Nfc,
  Package,
  Plus,
  Receipt,
  RotateCcw,
  Smartphone,
  Sparkles,
  Utensils,
  Watch,
  Wifi,
  Wine,
} from 'lucide-react';
import { Language } from '../utils/currency';

export interface HeroSpatialShowcaseProps {
  lang?: Language;
  exchangeRate?: number;
  onLaunchLiveApp?: (mode: 'cashier' | 'waiter' | 'manager' | 'admin') => void;
  onToast?: (msg: string) => void;
}

interface DishTile {
  id: string;
  name: string;
  priceUsd: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  tag: string;
}

const DISH_TILES: DishTile[] = [
  { id: 'camel-steak', name: 'Camel Steak', priceUsd: 12.0, icon: Utensils, accent: '#ef4444', tag: 'Grill KDS' },
  { id: 'spiced-mandi', name: 'Spiced Mandi', priceUsd: 9.5, icon: Flame, accent: '#f97316', tag: 'Oven KDS' },
  { id: 'fresh-mango', name: 'Fresh Mango', priceUsd: 3.0, icon: Wine, accent: '#f59e0b', tag: 'Barista' },
  { id: 'somali-tea', name: 'Somali Tea', priceUsd: 1.5, icon: Coffee, accent: '#10b981', tag: 'Shaah Bar' },
];

type RailTab = 'POS' | 'Tables' | 'KDS' | 'Stock' | 'Reports';

const RAIL_ITEMS: { id: RailTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'POS', label: 'POS', icon: Monitor },
  { id: 'Tables', label: 'Tables', icon: LayoutGrid },
  { id: 'KDS', label: 'KDS', icon: ChefHat },
  { id: 'Stock', label: 'Stock', icon: Package },
  { id: 'Reports', label: 'Reports', icon: BarChart3 },
];

const INITIAL_FOLIO: Record<string, number> = {
  'camel-steak': 1,
  'spiced-mandi': 1,
  'fresh-mango': 1,
  'somali-tea': 1,
};

export const HeroSpatialShowcase: React.FC<HeroSpatialShowcaseProps> = ({
  lang = 'en',
  exchangeRate = 11800,
  onLaunchLiveApp,
  onToast,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);

  // Smooth spring-damped 3D perspective tilt
  const rawX = useMotionValue(0.5);
  const rawY = useMotionValue(0.5);
  const smoothX = useSpring(rawX, { stiffness: 160, damping: 24, mass: 0.5 });
  const smoothY = useSpring(rawY, { stiffness: 160, damping: 24, mass: 0.5 });
  const rotateX = useTransform(smoothY, [0, 1], [5, -5]);
  const rotateY = useTransform(smoothX, [0, 1], [-6, 6]);

  // Interactive states
  const [activeRail, setActiveRail] = useState<RailTab>('POS');
  const [folio, setFolio] = useState<Record<string, number>>(INITIAL_FOLIO);
  const [activeDishIdx, setActiveDishIdx] = useState<number>(0);
  const [payState, setPayState] = useState<'ready' | 'pushing' | 'paid'>('ready');
  const [bellAlert, setBellAlert] = useState<boolean>(false);
  const [watchAccepted, setWatchAccepted] = useState<boolean>(false);
  const [nfcPulsing, setNfcPulsing] = useState<boolean>(false);

  // Subtle idle highlight across dishes
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveDishIdx((prev) => (prev + 1) % DISH_TILES.length);
    }, 2600);
    return () => clearInterval(timer);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    rawX.set(Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)));
    rawY.set(Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height)));
  };

  const handleMouseLeave = () => {
    rawX.set(0.5);
    rawY.set(0.5);
  };

  const { subtotal, vat, totalUsd, totalSlsh, totalItems } = useMemo(() => {
    let sub = 0;
    let count = 0;
    for (const dish of DISH_TILES) {
      const qty = folio[dish.id] || 0;
      sub += qty * dish.priceUsd;
      count += qty;
    }
    const tax = sub * 0.048;
    const total = sub + tax;
    return {
      subtotal: sub,
      vat: tax,
      totalUsd: total,
      totalSlsh: Math.round(total * exchangeRate),
      totalItems: count,
    };
  }, [folio, exchangeRate]);

  const handleAddDish = (dish: DishTile, idx: number) => {
    setActiveDishIdx(idx);
    setPayState('ready');
    setFolio((prev) => ({ ...prev, [dish.id]: (prev[dish.id] || 0) + 1 }));
    onToast?.(`+1 ${dish.name} ($${dish.priceUsd.toFixed(2)}) added to Table #04 · Synced to ${dish.tag}`);
  };

  const handleResetFolio = () => {
    setFolio(INITIAL_FOLIO);
    setPayState('ready');
  };

  const handleTriggerPayment = () => {
    if (payState === 'pushing') return;
    if (payState === 'paid') {
      setPayState('ready');
      return;
    }
    setPayState('pushing');
    onToast?.(`Sending ZAAD *880# USSD Push for $${totalUsd.toFixed(2)} (${totalSlsh.toLocaleString('en-US')} SLSH)...`);
    setTimeout(() => {
      setPayState('paid');
      onToast?.(`Paid $${totalUsd.toFixed(2)} via ZAAD in 2.8s · 80mm Dual-Currency Receipt Printed!`);
    }, 1100);
  };

  const handleTriggerBell = () => {
    setBellAlert(true);
    setWatchAccepted(false);
    onToast?.('Table #04 VIP Ring Bell pinged! Alert dispatched to Waiter Watch & Cashier Terminal #01.');
  };

  const handleAcceptWatch = () => {
    setWatchAccepted(true);
    setBellAlert(false);
    onToast?.('Waiter Ahmed M. accepted Table #04 VIP call on Smart Watch (14ms LAN sync).');
  };

  const handleNfcTap = () => {
    setNfcPulsing(true);
    setFolio((prev) => ({ ...prev, 'somali-tea': (prev['somali-tea'] || 0) + 1 }));
    setPayState('ready');
    onToast?.('NFC Table #04 Puck tapped! Guest ordered +1 Somali Tea ($1.50) straight to KDS.');
    setTimeout(() => setNfcPulsing(false), 1400);
  };

  return (
    <div
      ref={stageRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className="spatial-deck-root relative w-full select-none"
      style={{ perspective: '1400px' }}
    >
      {/* Ambient Radial Aura Behind Deck */}
      <div className="spatial-deck-aura" aria-hidden="true" />

      <motion.div
        style={{ rotateX, rotateY, transformStyle: 'preserve-3d' }}
        className="relative flex flex-col gap-3.5"
      >
        {/* Subtle Behind-the-Deck SVG Fiber Conduits (strictly z-0, never over text) */}
        <svg
          className="pointer-events-none absolute inset-0 w-full h-full z-0 opacity-70"
          viewBox="0 0 600 520"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="spatialBeamGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#ef4444" stopOpacity="0.85" />
              <stop offset="50%" stopColor="#f97316" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          <path
            d="M 110 38 C 110 85, 190 95, 240 120"
            className={`spatial-conduit ${nfcPulsing ? 'spatial-conduit-surge' : ''}`}
          />
          <path
            d="M 480 42 C 480 85, 410 95, 365 120"
            className={`spatial-conduit ${bellAlert ? 'spatial-conduit-surge' : ''}`}
          />
          <path
            d="M 485 480 C 485 430, 420 420, 370 395"
            className={`spatial-conduit ${bellAlert ? 'spatial-conduit-surge' : ''}`}
          />
          <path
            d="M 120 480 C 120 430, 190 420, 240 395"
            className={`spatial-conduit ${payState === 'paid' ? 'spatial-conduit-surge' : ''}`}
          />
        </svg>

        {/* =================================================================
            TOP SATELLITE ROW (Non-Overlapping: NFC Puck + Waiter Watch HUD)
           ================================================================= */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
          {/* Top-Left: Tactile NFC Smart Table Puck */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleNfcTap}
            className={`sm:col-span-6 spatial-capsule group flex items-center gap-3 px-3.5 py-2.5 text-left cursor-pointer transition-all ${
              nfcPulsing ? 'ring-1 ring-[#f97316] shadow-[0_0_28px_rgba(249,115,22,0.35)]' : ''
            }`}
          >
            <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#dc2626] to-[#f97316] flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(220,38,38,0.45)]">
              <Nfc className="w-4 h-4 text-white" />
              {nfcPulsing && (
                <span className="absolute inset-0 rounded-full border-2 border-[#fbbf24] animate-ping opacity-75" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-white tracking-tight truncate">
                  {lang === 'so' ? 'NFC Miiska #04 · Taabo' : 'NFC Table #04 · Tap to Order'}
                </span>
                <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/25 shrink-0">
                  0.6s
                </span>
              </div>
              <p className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                {nfcPulsing ? 'Menu launched · +1 Shaah sent to KDS' : 'NTAG215 · Click to simulate guest tap'}
              </p>
            </div>
          </motion.button>

          {/* Top-Right: Waiter Smart Watch Alert HUD */}
          <div
            className={`sm:col-span-6 spatial-capsule px-3.5 py-2.5 flex items-center justify-between gap-2.5 transition-all ${
              bellAlert
                ? 'ring-1 ring-[#ef4444] shadow-[0_0_32px_rgba(239,68,68,0.4)]'
                : watchAccepted
                  ? 'ring-1 ring-emerald-500/60'
                  : ''
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                  bellAlert
                    ? 'bg-red-500/20 border-red-500/40 text-red-400 animate-pulse'
                    : watchAccepted
                      ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-400'
                      : 'bg-white/[0.06] border-white/10 text-amber-400'
                }`}
              >
                <Watch className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      bellAlert ? 'bg-red-500 animate-ping' : 'bg-emerald-400'
                    }`}
                  />
                  <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-slate-300 truncate">
                    {bellAlert ? 'CALL ALERT · NOW' : watchAccepted ? 'ACCEPTED · T04' : 'WAITER WATCH'}
                  </span>
                </div>
                <div className="text-[11px] font-bold text-white truncate">
                  {bellAlert ? 'Table #04 VIP Ring Bell' : 'Ahmed M. · Floor Synced'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleAcceptWatch}
                className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                  bellAlert
                    ? 'bg-emerald-500 text-slate-950 shadow-[0_0_16px_rgba(16,185,129,0.5)]'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                }`}
              >
                <Check className="w-3 h-3" />
                <span>{watchAccepted ? 'Done' : 'Accept'}</span>
              </button>
              <button
                type="button"
                onClick={() => onToast?.('Bill requested for Table #04 VIP · Sent to Cashier Terminal #01')}
                className="px-2 py-1.5 rounded-lg text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 transition-all cursor-pointer"
              >
                Bill
              </button>
            </div>
          </div>
        </div>

        {/* =================================================================
            CENTERPIECE: BEZEL-LESS FLOATING POS GLASS TERMINAL
           ================================================================= */}
        <div
          className={`spatial-terminal relative z-10 overflow-hidden transition-all duration-300 ${
            bellAlert ? 'ring-1 ring-[#f97316]/70' : ''
          }`}
        >
          {/* Specular Top Edge Highlight */}
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
            aria-hidden="true"
          />

          {/* Terminal Top OS Chrome */}
          <div className="px-4 py-2.5 bg-[#0c070a]/95 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ef4444]/90" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#f59e0b]/90" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#10b981]/90" />
              </div>
              <img
                src="/images/sombill-logo.jpeg"
                alt="SomBill"
                className="w-4.5 h-4.5 rounded-[5px] object-cover border border-white/15 shrink-0"
              />
              <span className="text-[11px] font-mono font-semibold text-slate-200 tracking-tight">
                SomBill POS OS <span className="text-slate-500">·</span>{' '}
                <span className="text-slate-400">Terminal #01</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5 text-[9.5px] font-mono font-semibold">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/12 border border-emerald-500/30 text-emerald-400">
                <Wifi className="w-2.5 h-2.5" />
                LAN 14ms
              </span>
              <span className="hidden sm:inline-flex px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-amber-300">
                1 USD = {exchangeRate.toLocaleString('en-US')} SLSH
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-slate-300">
                VAT 4.8%
              </span>
            </div>
          </div>

          {/* Terminal Body: 3-Column Interactive Command Surface */}
          <div className="grid grid-cols-12 gap-2.5 p-3 bg-[#090508]/95">
            {/* Column 1: Interactive Module Rail */}
            <div className="col-span-2 flex flex-col gap-1.5 bg-white/[0.025] border border-white/[0.06] rounded-xl p-1.5">
              {RAIL_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeRail === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveRail(item.id);
                      if (item.id === 'POS') {
                        onToast?.('Interactive POS Terminal active — tap any dish to add to Table #04');
                      } else {
                        onToast?.(`Terminal preview switched to ${item.label} module`);
                      }
                    }}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-lg transition-all cursor-pointer ${
                      isActive
                        ? 'bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-[0_6px_16px_rgba(220,38,38,0.45)]'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-bold mt-1 leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Column 2: Dynamic Center Workspace */}
            <div className="col-span-10 sm:col-span-6 flex flex-col justify-between bg-white/[0.02] border border-white/[0.06] rounded-xl p-2.5 min-h-[246px]">
              <AnimatePresence mode="wait">
                {activeRail === 'POS' && (
                  <motion.div
                    key="pos-view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="flex flex-col justify-between h-full gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] pb-2">
                      <div>
                        <div className="text-[11px] font-extrabold text-white leading-tight">
                          VIP Majlis · Table #04
                        </div>
                        <div className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                          Tap dish to add · {totalItems} items live
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-orange-500/15 border border-orange-500/35 text-[9px] font-mono font-bold text-orange-300 shrink-0">
                        KDS Synced
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {DISH_TILES.map((dish, idx) => {
                        const DishIcon = dish.icon;
                        const isHighlighted = activeDishIdx === idx;
                        const qty = folio[dish.id] || 0;
                        return (
                          <button
                            key={dish.id}
                            type="button"
                            onClick={() => handleAddDish(dish, idx)}
                            className={`group relative rounded-xl p-2.5 text-left border transition-all cursor-pointer ${
                              isHighlighted
                                ? 'bg-white/[0.07] border-[#f97316]/60 shadow-[0_0_20px_rgba(249,115,22,0.18)]'
                                : 'bg-white/[0.025] border-white/[0.07] hover:bg-white/[0.06] hover:border-white/20'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span
                                className="w-6 h-6 rounded-lg flex items-center justify-center"
                                style={{ backgroundColor: `${dish.accent}20`, color: dish.accent }}
                              >
                                <DishIcon className="w-3.5 h-3.5" />
                              </span>
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-white/[0.07] text-[9px] font-mono font-bold text-slate-200 group-hover:bg-[#f97316] group-hover:text-white transition-colors">
                                <Plus className="w-2.5 h-2.5" />
                                {qty}
                              </span>
                            </div>
                            <div className="text-[11px] font-bold text-white mt-2 truncate">{dish.name}</div>
                            <div className="flex items-baseline justify-between gap-1 mt-0.5">
                              <span className="text-[10.5px] font-mono font-extrabold text-[#fb923c]">
                                ${dish.priceUsd.toFixed(2)}
                              </span>
                              <span className="text-[8.5px] font-mono text-slate-400">
                                {Math.round(dish.priceUsd * exchangeRate).toLocaleString('en-US')}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center justify-between text-[9px] font-mono text-slate-400 pt-1 border-t border-white/[0.06]">
                      <span className="truncate">Local Mesh: POS #01 ⇄ Watch ⇄ KDS #01</span>
                      <span className="text-emerald-400 font-bold shrink-0">0.014s</span>
                    </div>
                  </motion.div>
                )}

                {activeRail === 'KDS' && (
                  <motion.div
                    key="kds-view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="space-y-2 h-full flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                      <span className="text-[11px] font-extrabold text-white">Live Kitchen KDS Queue</span>
                      <span className="text-[9px] font-mono text-emerald-400">3 Stations Online</span>
                    </div>
                    <div className="space-y-2 flex-1">
                      {[
                        { ticket: '#T04 VIP', station: 'Grill KDS', items: 'Camel Steak · Med-Well', time: '01:42', state: 'Firing' },
                        { ticket: '#T04 VIP', station: 'Oven KDS', items: 'Spiced Mandi · Extra Sauce', time: '01:15', state: 'Plating' },
                        { ticket: '#T09 Patio', station: 'Shaah Bar', items: '2x Somali Tea · Fresh Mango', time: '00:38', state: 'Ready' },
                      ].map((t) => (
                        <div
                          key={t.station}
                          className="p-2 rounded-lg bg-white/[0.03] border border-white/[0.07] flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold text-white truncate">
                              {t.ticket} · <span className="text-orange-400">{t.station}</span>
                            </div>
                            <div className="text-[9.5px] text-slate-400 truncate">{t.items}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-[10px] font-mono font-bold text-amber-300">{t.time}</div>
                            <div className="text-[8.5px] font-mono text-emerald-400">{t.state}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {activeRail === 'Tables' && (
                  <motion.div
                    key="tables-view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="space-y-2.5 h-full flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                      <span className="text-[11px] font-extrabold text-white">Live Floor Map</span>
                      <span className="text-[9px] font-mono text-orange-300">4 / 6 Occupied</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 flex-1">
                      {[
                        { id: 'T01', status: 'Free', color: 'emerald' },
                        { id: 'T02', status: 'Seated', color: 'amber' },
                        { id: 'T04 VIP', status: 'Active', color: 'red' },
                        { id: 'T06', status: 'Bill Req', color: 'orange' },
                        { id: 'M01', status: 'Seated', color: 'amber' },
                        { id: 'M02', status: 'Free', color: 'emerald' },
                      ].map((tbl) => (
                        <div
                          key={tbl.id}
                          className={`rounded-lg p-2 border flex flex-col justify-between ${
                            tbl.id === 'T04 VIP'
                              ? 'bg-red-500/15 border-red-500/45'
                              : 'bg-white/[0.03] border-white/[0.08]'
                          }`}
                        >
                          <span className="text-[10px] font-mono font-extrabold text-white">{tbl.id}</span>
                          <span className="text-[9px] font-mono text-slate-300">{tbl.status}</span>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                )}

                {(activeRail === 'Stock' || activeRail === 'Reports') && (
                  <motion.div
                    key="analytics-view"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="space-y-2.5 h-full flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between border-b border-white/[0.07] pb-2">
                      <span className="text-[11px] font-extrabold text-white">
                        {activeRail === 'Stock' ? 'Live Recipe BOM Stock' : 'Shift Revenue Telemetry'}
                      </span>
                      <span className="text-[9px] font-mono text-emerald-400">Auto-Synced</span>
                    </div>
                    <div className="space-y-2.5 flex-1">
                      {[
                        { label: 'Prime Camel Cuts', pct: 84, val: '21.4 kg' },
                        { label: 'Aged Basmati Rice', pct: 91, val: '45.5 kg' },
                        { label: 'ZAAD Settlement Share', pct: 68, val: '$1,932' },
                      ].map((row) => (
                        <div key={row.label} className="space-y-1">
                          <div className="flex justify-between text-[10px]">
                            <span className="text-slate-200 font-semibold">{row.label}</span>
                            <span className="font-mono text-amber-300 font-bold">{row.val}</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.07] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#dc2626] to-[#f97316]"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => onLaunchLiveApp?.('manager')}
                      className="w-full py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-[10px] font-bold text-white border border-white/10 transition-colors cursor-pointer"
                    >
                      Open Full Manager Dashboard →
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Column 3: Live Dual-Currency Folio & ZAAD Settlement */}
            <div className="col-span-12 sm:col-span-4 flex flex-col justify-between bg-white/[0.03] border border-white/[0.08] rounded-xl p-2.5">
              <div>
                <div className="flex items-center justify-between border-b border-white/[0.07] pb-1.5 mb-2">
                  <span className="text-[10px] font-mono font-extrabold text-white tracking-wide flex items-center gap-1">
                    <Receipt className="w-3 h-3 text-[#f97316]" />
                    FOLIO #T04
                  </span>
                  <button
                    type="button"
                    onClick={handleResetFolio}
                    title="Reset demo folio"
                    className="text-slate-400 hover:text-white transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                  </button>
                </div>

                <div className="space-y-1 text-[10px]">
                  {DISH_TILES.map((dish) => {
                    const qty = folio[dish.id] || 0;
                    if (!qty) return null;
                    return (
                      <div key={dish.id} className="flex items-center justify-between gap-1 text-slate-200">
                        <span className="truncate">
                          <span className="font-mono text-[#fb923c] font-bold">{qty}x</span> {dish.name}
                        </span>
                        <span className="font-mono font-semibold text-white shrink-0">
                          ${(qty * dish.priceUsd).toFixed(2)}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="mt-2 pt-2 border-t border-dashed border-white/10 space-y-0.5 text-[9.5px] font-mono">
                  <div className="flex justify-between text-slate-400">
                    <span>Subtotal</span>
                    <span>${subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-slate-400">
                    <span>MOF VAT (4.8%)</span>
                    <span className="text-amber-300">${vat.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 space-y-2">
                <div className="rounded-lg bg-black/40 border border-white/[0.08] px-2.5 py-2 flex items-center justify-between">
                  <span className="text-[9px] font-mono uppercase tracking-wider text-slate-400">Total Due</span>
                  <div className="text-right">
                    <div className="text-sm font-mono font-extrabold text-white leading-none">
                      ${totalUsd.toFixed(2)}
                    </div>
                    <div className="text-[9px] font-mono font-bold text-amber-400 mt-0.5">
                      {totalSlsh.toLocaleString('en-US')} SLSH
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleTriggerPayment}
                  className={`w-full py-2 px-2.5 rounded-lg text-[10px] font-mono font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    payState === 'paid'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/45 shadow-[0_0_20px_rgba(16,185,129,0.25)]'
                      : payState === 'pushing'
                        ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50 animate-pulse'
                        : 'bg-gradient-to-r from-[#dc2626] to-[#f97316] text-white shadow-[0_6px_20px_rgba(220,38,38,0.45)] hover:brightness-110'
                  }`}
                >
                  {payState === 'paid' ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>PAID IN 2.8s · Receipt Sent</span>
                    </>
                  ) : payState === 'pushing' ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Pushing ZAAD *880#...</span>
                    </>
                  ) : (
                    <span>Pay via ZAAD *880# →</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* =================================================================
            BOTTOM SATELLITE ROW (Non-Overlapping: Guest Phone + Ring Bell)
           ================================================================= */}
        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
          {/* Bottom-Left: Guest QR/NFC Mobile Checkout Sync Pill */}
          <button
            type="button"
            onClick={() => onLaunchLiveApp?.('waiter')}
            className="sm:col-span-6 spatial-capsule px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left cursor-pointer hover:border-white/25 transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0 text-[#fb923c]">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white truncate">Table #04 · Guest QR &amp; NFC Menu</div>
                <div className="text-[10px] font-mono text-emerald-400 truncate">
                  ✓ Synced to KDS #01 · EN / SO / AR
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-[#dc2626] to-[#f97316] text-[10px] font-mono font-bold text-white shrink-0">
              ${totalUsd.toFixed(2)}
            </span>
          </button>

          {/* Bottom-Right: Interactive VIP Table Ring Bell */}
          <motion.button
            type="button"
            whileHover={{ y: -2 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleTriggerBell}
            className={`sm:col-span-6 spatial-capsule px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left cursor-pointer transition-all ${
              bellAlert ? 'ring-1 ring-[#ef4444] shadow-[0_0_28px_rgba(239,68,68,0.4)]' : 'hover:border-[#f97316]/50'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="relative w-9 h-9 rounded-full bg-gradient-to-br from-[#dc2626] to-[#f97316] flex items-center justify-center shrink-0 shadow-[0_6px_18px_rgba(239,68,68,0.45)]">
                <BellRing className={`w-4 h-4 text-white ${bellAlert ? 'animate-bounce' : ''}`} />
                <span className="absolute -inset-0.5 rounded-full border border-[#f97316]/50 animate-ping opacity-40" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-white truncate">
                  {lang === 'so' ? 'Gambaleelka Miiska VIP' : 'Table Ring Bell'}
                </div>
                <div className="text-[10px] font-mono text-slate-400 truncate">
                  Pings Watch &amp; POS · Click to Test
                </div>
              </div>
            </div>
            <span className="text-[9.5px] font-mono font-bold px-2 py-1 rounded-md bg-white/[0.06] border border-white/10 text-orange-300 shrink-0">
              PING
            </span>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
};
