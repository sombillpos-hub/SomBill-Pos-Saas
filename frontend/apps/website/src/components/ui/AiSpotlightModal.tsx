import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Brain,
  Command,
  Globe,
  Moon,
  PlayCircle,
  Rocket,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { Language } from '../../utils/currency';
import {
  PRODUCT_PAGES,
  ProductSlug,
  SOLUTION_PAGES,
  SolutionSlug,
  WebsitePageRoute,
} from '../../services/websiteData';
import { AiActionChip, AiCopilotReply, resolveAiCommand } from '../../services/sombillAiEngine';

export interface AiSpotlightModalProps {
  open: boolean;
  onClose: () => void;
  lang: Language;
  darkMode: boolean;
  exchangeRate: number;
  onToggleLang: () => void;
  onToggleDarkMode: () => void;
  onNavigate: (route: WebsitePageRoute) => void;
  onOpenDemoModal: () => void;
  onLaunchLiveApp: (mode: 'cashier' | 'waiter' | 'manager' | 'admin') => void;
  onToast: (msg: string) => void;
}

interface QuickDestination {
  id: string;
  label: string;
  category: string;
  route: WebsitePageRoute;
}

const SUGGESTED_PROMPTS = [
  'How does ZAAD *880# push work?',
  'What happens if internet goes down?',
  'Compare pricing for 2 branches in SLSH',
  'How fast is NFC Smart Table ordering?',
];

export const AiSpotlightModal: React.FC<AiSpotlightModalProps> = ({
  open,
  onClose,
  lang,
  darkMode,
  exchangeRate,
  onToggleLang,
  onToggleDarkMode,
  onNavigate,
  onOpenDemoModal,
  onLaunchLiveApp,
  onToast,
}) => {
  const [query, setQuery] = useState('');
  const [aiReply, setAiReply] = useState<AiCopilotReply | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
      setAiReply(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const allDestinations = useMemo<QuickDestination[]>(() => {
    const items: QuickDestination[] = [
      { id: 'home', label: 'Home — Flagship Command Deck', category: 'Core', route: { type: 'home' } },
      { id: 'pricing', label: 'Pricing & Branch Cost Estimator', category: 'Core', route: { type: 'pricing' } },
      { id: 'about', label: 'About SomBill Technologies', category: 'Company', route: { type: 'company', slug: 'about' } },
      { id: 'why', label: 'Why SomBill vs Legacy POS', category: 'Company', route: { type: 'company', slug: 'why-sombill' } },
      { id: 'contact', label: 'Contact Hargeisa HQ Engineers', category: 'Company', route: { type: 'company', slug: 'contact' } },
      { id: 'docs', label: 'Technical Documentation & LAN Setup', category: 'Resources', route: { type: 'resource', slug: 'documentation' } },
      { id: 'blog', label: 'Hospitality Engineering Blog', category: 'Resources', route: { type: 'resource', slug: 'blog' } },
    ];
    (Object.keys(PRODUCT_PAGES) as ProductSlug[]).forEach((slug) => {
      const p = PRODUCT_PAGES[slug];
      items.push({ id: `prod-${slug}`, label: p.highlightWord, category: 'Product', route: { type: 'product', slug } });
    });
    (Object.keys(SOLUTION_PAGES) as SolutionSlug[]).forEach((slug) => {
      const s = SOLUTION_PAGES[slug];
      items.push({ id: `sol-${slug}`, label: s.badge, category: 'Solution', route: { type: 'solution', slug } });
    });
    return items;
  }, []);

  const filteredDestinations = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allDestinations.slice(0, 6);
    return allDestinations
      .filter((d) => d.label.toLowerCase().includes(q) || d.category.toLowerCase().includes(q))
      .slice(0, 6);
  }, [query, allDestinations]);

  const handleAskAi = (promptText?: string) => {
    const clean = (promptText ?? query).trim();
    if (!clean) return;
    setQuery(clean);
    setAiReply(resolveAiCommand(clean, exchangeRate));
  };

  const executeAction = (action: AiActionChip) => {
    onClose();
    if (action.type === 'navigate' && action.route) {
      onNavigate(action.route);
    } else if (action.type === 'demo') {
      onOpenDemoModal();
    } else if (action.type === 'console' && action.consoleMode) {
      onLaunchLiveApp(action.consoleMode);
    } else if (action.type === 'scroll' && action.targetId) {
      onNavigate({ type: 'home' });
      setTimeout(() => {
        document.getElementById(action.targetId!)?.scrollIntoView({ behavior: 'smooth' });
      }, 150);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-md flex items-start justify-center pt-[10vh] px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="spatial-terminal w-full max-w-2xl overflow-hidden text-white"
          >
            {/* Search & AI Prompt Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAskAi();
              }}
              className="flex items-center gap-3 px-4 py-3.5 border-b border-white/10 bg-[#0d070b]"
            >
              <Brain className="w-5 h-5 text-[#f97316] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) setAiReply(null);
                }}
                placeholder={
                  lang === 'so'
                    ? 'Weydii SomBill AI ama raadi bog kasta (tusaale: ZAAD, NFC, qiimaha)...'
                    : 'Ask SomBill AI anything or jump to any of 35 pages...'
                }
                className="flex-1 bg-transparent text-sm text-white placeholder:text-slate-400 focus:outline-none"
              />
              {query.trim() && (
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-gradient-to-r from-[#dc2626] to-[#f97316] text-[11px] font-bold text-white cursor-pointer shrink-0"
                >
                  Ask AI ↵
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close AI Spotlight"
                className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/12 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </form>

            {/* Body */}
            <div className="max-h-[65vh] overflow-y-auto p-4 space-y-4">
              {/* Instant AI Answer Panel */}
              {aiReply ? (
                <div className="rounded-2xl p-4 bg-gradient-to-br from-[#dc2626]/16 via-[#f97316]/10 to-white/[0.03] border border-[#f97316]/35 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-bold text-[#fb923c] uppercase">
                      <Sparkles className="w-3.5 h-3.5" />
                      SomBill AI Answer
                    </span>
                    {aiReply.highlightMetric && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-400">
                        {aiReply.highlightMetric.label}: {aiReply.highlightMetric.value}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-[13px] text-slate-200 leading-relaxed">
                    {aiReply.text.replace(/\*\*/g, '')}
                  </p>
                  {aiReply.actions && aiReply.actions.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {aiReply.actions.map((act) => (
                        <button
                          key={act.label}
                          type="button"
                          onClick={() => executeAction(act)}
                          className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-[#f97316] text-[11px] font-bold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <span>{act.label}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-1">
                    Instant AI Questions
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {SUGGESTED_PROMPTS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => handleAskAi(p)}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.05] hover:bg-[#f97316]/20 border border-white/10 hover:border-[#f97316]/50 text-[11px] text-slate-200 transition-all cursor-pointer"
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick OS Commands */}
              <div className="space-y-2">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-1">
                  Quick OS Actions
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onToggleDarkMode();
                      onToast(`Switched to ${darkMode ? 'Light Alabaster' : 'Dark Obsidian'} theme`);
                    }}
                    className="px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer"
                  >
                    {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-orange-400" />}
                    <span>{darkMode ? 'Light Mode' : 'Dark Mode'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onToggleLang();
                      onToast(`Language switched to ${lang === 'so' ? 'English' : 'Somali'}`);
                    }}
                    className="px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer"
                  >
                    <Globe className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{lang === 'so' ? 'Switch to EN' : 'Switch to SO'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onLaunchLiveApp('cashier');
                    }}
                    className="px-3 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/[0.08] text-xs font-semibold text-slate-200 flex items-center gap-2 cursor-pointer"
                  >
                    <PlayCircle className="w-3.5 h-3.5 text-[#f97316]" />
                    <span>Live POS</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDemoModal();
                    }}
                    className="px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#dc2626]/30 to-[#f97316]/30 hover:from-[#dc2626]/50 hover:to-[#f97316]/50 border border-[#f97316]/40 text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
                  >
                    <Rocket className="w-3.5 h-3.5 text-[#fb923c]" />
                    <span>Book Demo</span>
                  </button>
                </div>
              </div>

              {/* Fuzzy Page Jump */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 px-1 flex items-center gap-1.5">
                  <Search className="w-3 h-3" />
                  <span>Jump to Page</span>
                </div>
                <div className="space-y-1">
                  {filteredDestinations.map((dest) => (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onNavigate(dest.route);
                      }}
                      className="w-full px-3 py-2.5 rounded-xl hover:bg-white/[0.07] flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
                    >
                      <span className="text-xs font-semibold text-slate-100">{dest.label}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-400">
                        {dest.category}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer Hint */}
            <div className="px-4 py-2.5 border-t border-white/[0.08] bg-black/40 flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="inline-flex items-center gap-2">
                <img
                  src="/images/sombill-logo.jpeg"
                  alt="SomBill"
                  className="w-4 h-4 rounded-[4px] object-cover border border-white/15 shrink-0"
                />
                <Command className="w-3 h-3" />
                <span>SomBill AI Spotlight · Press Esc to close</span>
              </span>
              <span className="text-emerald-400">1 USD = {exchangeRate.toLocaleString('en-US')} SLSH</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
