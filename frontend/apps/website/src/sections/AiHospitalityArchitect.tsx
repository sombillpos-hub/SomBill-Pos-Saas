import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  ChefHat,
  Cpu,
  Monitor,
  Nfc,
  PlayCircle,
  Printer,
  Sparkles,
  TrendingUp,
  Wifi,
} from 'lucide-react';
import { Language } from '../utils/currency';
import { generateVenueBlueprint, VenueBlueprint } from '../services/sombillAiEngine';

export interface AiHospitalityArchitectProps {
  lang: Language;
  exchangeRate: number;
  onOpenDemoModal: () => void;
  onLaunchLiveApp: (mode: 'cashier' | 'waiter' | 'manager' | 'admin') => void;
  onToast: (msg: string) => void;
}

const VENUE_PRESETS = [
  {
    label: '35-Table Mandi & Grill · Hargeisa',
    prompt: '35-table Mandi and Camel Steak restaurant in Hargeisa with VIP Majlis',
  },
  {
    label: '5-Star Coastal Resort · Berbera',
    prompt: '60-room 5-star hotel and coastal resort in Berbera with banquet dining',
  },
  {
    label: '3-Branch Qawa & Bakery Chain',
    prompt: '3-branch Qawa coffee and bakery chain across Hargeisa and Burao',
  },
  {
    label: 'High-Speed Shawarma QSR · Mogadishu',
    prompt: '16-table fast food shawarma and takeaway QSR in Mogadishu',
  },
];

export const AiHospitalityArchitect: React.FC<AiHospitalityArchitectProps> = ({
  lang,
  exchangeRate,
  onOpenDemoModal,
  onLaunchLiveApp,
  onToast,
}) => {
  const [prompt, setPrompt] = useState(VENUE_PRESETS[0].prompt);
  const [isGenerating, setIsGenerating] = useState(false);
  const [blueprint, setBlueprint] = useState<VenueBlueprint>(() =>
    generateVenueBlueprint(VENUE_PRESETS[0].prompt, exchangeRate),
  );

  const runArchitect = (inputText: string) => {
    const clean = inputText.trim();
    if (!clean) return;
    setPrompt(clean);
    setIsGenerating(true);
    setTimeout(() => {
      const next = generateVenueBlueprint(clean, exchangeRate);
      setBlueprint(next);
      setIsGenerating(false);
      onToast(`SomBill AI generated a ${next.meshNodes}-node blueprint for ${next.city}!`);
    }, 520);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runArchitect(prompt);
  };

  return (
    <section id="ai-architect" className="scroll-mt-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="ai-studio-shell relative overflow-hidden rounded-[28px] p-6 sm:p-10 lg:p-12">
        {/* Ambient Accent Glow */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 rounded-full bg-[#f97316]/15 blur-[100px]"
          aria-hidden="true"
        />

        <div className="relative z-10 space-y-8">
          {/* Header Row */}
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full flagship-status-pill">
                <Brain className="w-3.5 h-3.5 text-[#f97316]" />
                <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200 [.light-theme_&]:text-stone-700">
                  {lang === 'so' ? 'SomBill AI Architect · 2026' : 'SomBill AI Hospitality Architect · Live Engine'}
                </span>
              </div>
              <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.12] text-white [.light-theme_&]:text-stone-950">
                {lang === 'so' ? (
                  <>
                    Sharax Makhaayaddaada. <span className="flagship-gradient-word">AI ayaa kuu Naqshadeynaya.</span>
                  </>
                ) : (
                  <>
                    Describe Your Venue. <span className="flagship-gradient-word">AI Architects Your Entire OS.</span>
                  </>
                )}
              </h2>
              <p className="text-sm sm:text-base text-slate-300 [.light-theme_&]:text-stone-600 leading-relaxed">
                {lang === 'so'
                  ? 'Ku qor tirada miisaska, magaalada, ama nooca ganacsigaaga — SomBill AI wuxuu kuu xisaabinayaa qalabka, shabakadda Offline LAN Mesh, iyo faa’iidada USD & SLSH.'
                  : 'Type your tables, city, or hospitality format in English or Somali. SomBill AI instantly computes your exact POS & KDS hardware stack, Offline LAN Mesh topology, and USD/SLSH monthly savings.'}
              </p>
            </div>

            <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-400 [.light-theme_&]:text-emerald-700 shrink-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>AI Blueprint Engine · 0.5s Synthesis</span>
            </div>
          </div>

          {/* Prompt Bar + 1-Click Presets */}
          <div className="space-y-3">
            <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Sparkles className="w-4 h-4 text-[#f97316] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. 40-table Mandi restaurant in Hargeisa with 2 branches..."
                  className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white/[0.06] [.light-theme_&]:bg-white border border-white/12 [.light-theme_&]:border-stone-300 text-sm text-white [.light-theme_&]:text-stone-950 placeholder:text-slate-400 focus:outline-none focus:border-[#f97316] transition-colors"
                />
              </div>
              <button
                type="submit"
                disabled={isGenerating}
                className="flagship-primary-btn px-6 py-3.5 rounded-2xl text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-70"
              >
                <Cpu className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>{isGenerating ? 'Synthesizing...' : lang === 'so' ? 'Samee Naqshadda AI' : 'Generate AI Blueprint'}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-mono text-slate-400 [.light-theme_&]:text-stone-500 mr-1">Try preset:</span>
              {VENUE_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => runArchitect(preset.prompt)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer ${
                    prompt === preset.prompt
                      ? 'bg-[#f97316]/15 border-[#f97316]/60 text-[#fb923c] [.light-theme_&]:text-[#c2410c]'
                      : 'bg-white/[0.04] [.light-theme_&]:bg-white border-white/10 [.light-theme_&]:border-stone-200 text-slate-300 [.light-theme_&]:text-stone-600 hover:border-[#f97316]/50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Generated Blueprint Output Grid */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`${blueprint.venueLabel}-${blueprint.tables}-${blueprint.branches}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: isGenerating ? 0.5 : 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.35 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-5"
            >
              {/* Left 7 Cols: Hardware Bill of Materials + KDS Routing */}
              <div className="lg:col-span-7 spatial-terminal p-5 sm:p-6 space-y-5 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-[#fb923c] font-bold">
                      {blueprint.format} · {blueprint.city}
                    </div>
                    <h3 className="text-base sm:text-lg font-extrabold text-white mt-0.5">
                      Recommended {blueprint.meshNodes}-Node SomBill Architecture
                    </h3>
                  </div>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-400">
                    Offline LAN · 14ms
                  </span>
                </div>

                <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed">
                  {lang === 'so' ? blueprint.summarySo : blueprint.summary}
                </p>

                {/* 4 Hardware Counters */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { icon: Monitor, label: 'Touch POS', val: `${blueprint.posTerminals}x`, accent: '#ef4444' },
                    { icon: ChefHat, label: 'Kitchen KDS', val: `${blueprint.kdsStations.length * blueprint.branches}x`, accent: '#f97316' },
                    { icon: Nfc, label: 'NFC Pucks', val: `${blueprint.nfcPucks}x`, accent: '#f59e0b' },
                    { icon: Printer, label: '80mm Printers', val: `${blueprint.thermalPrinters}x`, accent: '#10b981' },
                  ].map((hw) => {
                    const Icon = hw.icon;
                    return (
                      <div
                        key={hw.label}
                        className="rounded-xl p-3 bg-white/[0.035] border border-white/[0.08] space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <Icon className="w-4 h-4" style={{ color: hw.accent }} />
                          <span className="text-lg font-mono font-extrabold text-white">{hw.val}</span>
                        </div>
                        <div className="text-[10.5px] font-medium text-slate-400">{hw.label}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Station Routing Breakdown */}
                <div className="space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 font-bold">
                    Auto-Configured Kitchen KDS &amp; LAN Mesh Stations
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {blueprint.kdsStations.map((st) => (
                      <div
                        key={st.name}
                        className="rounded-xl p-3 bg-white/[0.025] border border-white/[0.07] flex flex-col justify-between gap-1"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                          <Wifi className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="truncate">{st.name}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 leading-snug">{st.role}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right 5 Cols: Financial ROI & Instant Action Card */}
              <div className="lg:col-span-5 spatial-capsule p-5 sm:p-6 flex flex-col justify-between gap-5 text-white">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-widest text-amber-300 font-bold flex items-center gap-1.5">
                      <TrendingUp className="w-3.5 h-3.5" />
                      Projected Monthly Impact
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white/[0.08] text-[10px] font-mono text-slate-200">
                      Payback ~{blueprint.paybackDays} days
                    </span>
                  </div>

                  <div className="rounded-2xl p-4 bg-gradient-to-br from-[#dc2626]/20 via-[#f97316]/12 to-black/40 border border-[#f97316]/35">
                    <div className="text-[11px] text-slate-300 font-medium">Estimated Monthly Profit &amp; Waste Recovery</div>
                    <div className="text-3xl sm:text-4xl font-mono font-extrabold text-white mt-1">
                      +${blueprint.monthlySavingsUsd.toLocaleString('en-US')}
                      <span className="text-sm font-normal text-slate-400"> / mo</span>
                    </div>
                    <div className="text-xs font-mono font-bold text-amber-300 mt-1">
                      ≈ +{blueprint.monthlySavingsSlsh.toLocaleString('en-US')} SLSH / mo
                    </div>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-2 border-b border-white/10">
                      <span className="text-slate-400">Recommended Tier</span>
                      <span className="font-bold text-white">{blueprint.recommendedPlan}</span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b border-white/10">
                      <span className="text-slate-400">Estimated Subscription</span>
                      <span className="font-mono font-bold text-[#fb923c]">${blueprint.monthlyPlanUsd}/mo</span>
                    </div>
                    <div className="flex items-center gap-2 pt-1 text-[11px] text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>Includes on-site LAN setup, menu upload &amp; staff training</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      onToast(`Blueprint attached! Opening demo booking for ${blueprint.recommendedPlan}.`);
                      onOpenDemoModal();
                    }}
                    className="flagship-primary-btn flex-1 py-3 px-4 rounded-xl text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Deploy This Blueprint</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchLiveApp(blueprint.suggestedConsole)}
                    className="py-3 px-4 rounded-xl bg-white/[0.08] hover:bg-white/14 border border-white/15 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5 text-[#f97316]" />
                    <span>Live Console</span>
                  </button>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
};
