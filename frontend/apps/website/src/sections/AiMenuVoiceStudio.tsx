import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CheckCircle2,
  ChefHat,
  FileText,
  Globe,
  Mic,
  MicOff,
  ScanLine,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Language } from '../utils/currency';
import {
  DigitizedMenuItem,
  digitizeMenuText,
  parseVoiceOrder,
  VoiceOrderResult,
} from '../services/sombillAiEngine';

export interface AiMenuVoiceStudioProps {
  lang: Language;
  exchangeRate: number;
  onToast: (msg: string) => void;
  onOpenDemoModal: () => void;
}

const SAMPLE_MENUS = [
  {
    label: 'Hargeisa Grill & Mandi',
    text: `Camel Steak Platter - $12.00\nSpiced Lamb Mandi - $9.50\nSomali Beef Suqaar - $8.50\nFresh Mango Juice - $3.00\nSpiced Somali Tea - $1.50`,
  },
  {
    label: 'Berbera Seafood Lounge',
    text: `Grilled Kingfish Berbera - $11.00\nBariis Iskukaris Special - $7.50\nWarm Beef Sambusa - $2.50\nFresh Mango Smoothie - $3.50\nArabic Qawa Pot - $4.00`,
  },
  {
    label: 'Qawa & Bakery Express',
    text: `Qawa & Espresso Latte - $3.50\nShaah Cadays Cardamom - $1.50\nWarm Sambusa Trio - $2.50\nChicken Shawarma Wrap - $4.50\nFresh Garden Salad - $4.00`,
  },
];

const VOICE_PRESETS = [
  'Two Camel Steak, one Spiced Mandi, and three Somali Tea for Table 4',
  'Laba Suqaar, hal Mango Juice, iyo saddex Sambusa miiska 7',
  'One Grilled Fish, two Rice, and two Mango Juice for Table 12',
];

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export const AiMenuVoiceStudio: React.FC<AiMenuVoiceStudioProps> = ({
  lang,
  exchangeRate,
  onToast,
  onOpenDemoModal,
}) => {
  const [activeTab, setActiveTab] = useState<'digitizer' | 'voice'>('digitizer');

  // Tab A: Menu Digitizer state
  const [rawMenu, setRawMenu] = useState(SAMPLE_MENUS[0].text);
  const [isScanning, setIsScanning] = useState(false);
  const [digitizedItems, setDigitizedItems] = useState<DigitizedMenuItem[]>(() =>
    digitizeMenuText(SAMPLE_MENUS[0].text, exchangeRate),
  );
  const [previewLang, setPreviewLang] = useState<'en' | 'so' | 'ar'>('en');

  // Tab B: Voice-to-POS state
  const [transcript, setTranscript] = useState(VOICE_PRESETS[0]);
  const [isListening, setIsListening] = useState(false);
  const [voiceOrder, setVoiceOrder] = useState<VoiceOrderResult>(() =>
    parseVoiceOrder(VOICE_PRESETS[0], exchangeRate),
  );
  const [firedToKds, setFiredToKds] = useState(false);

  const runDigitize = (textToScan: string) => {
    setRawMenu(textToScan);
    setIsScanning(true);
    setTimeout(() => {
      const items = digitizeMenuText(textToScan, exchangeRate);
      setDigitizedItems(items);
      setIsScanning(false);
      onToast(`SomBill AI digitized ${items.length} dishes into EN / SO / AR + KDS routing in 0.6s!`);
    }, 600);
  };

  const runVoiceParse = (spokenText: string) => {
    setTranscript(spokenText);
    setFiredToKds(false);
    const parsed = parseVoiceOrder(spokenText, exchangeRate);
    setVoiceOrder(parsed);
    onToast(`Voice AI parsed ${parsed.items.length} items for ${parsed.tableLabel} (${parsed.confidence}% confidence)`);
  };

  const handleToggleMic = () => {
    if (isListening) {
      setIsListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      // Graceful fallback: cycle a realistic voice preset with animation
      setIsListening(true);
      onToast('Browser mic API unavailable — running simulated live Voice-to-POS capture...');
      setTimeout(() => {
        const nextPreset = VOICE_PRESETS[(VOICE_PRESETS.indexOf(transcript) + 1) % VOICE_PRESETS.length];
        setIsListening(false);
        runVoiceParse(nextPreset);
      }, 1200);
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-US';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setIsListening(true);
      rec.onresult = (event) => {
        const spoken = event.results?.[0]?.[0]?.transcript || VOICE_PRESETS[0];
        setIsListening(false);
        runVoiceParse(spoken);
      };
      rec.onerror = () => {
        setIsListening(false);
        onToast('Microphone permission declined — click any voice preset below to test instantly.');
      };
      rec.onend = () => setIsListening(false);
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  return (
    <section id="ai-menu-studio" className="scroll-mt-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="ai-studio-shell relative overflow-hidden rounded-[28px] p-6 sm:p-10 lg:p-12 space-y-8">
        {/* Header + Mode Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 relative z-10">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full flagship-status-pill">
              <Sparkles className="w-3.5 h-3.5 text-[#f97316]" />
              <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-200 [.light-theme_&]:text-stone-700">
                {lang === 'so' ? 'AI Menu & Codka Dalabka · 2026' : '2026 AI Vision & Voice Hospitality Studio'}
              </span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-[-0.03em] leading-[1.12] text-white [.light-theme_&]:text-stone-950">
              {lang === 'so' ? (
                <>
                  Menu-gaaga ku Beddel <span className="flagship-gradient-word">POS &amp; QR 3 Ilbiriqsi</span>
                </>
              ) : (
                <>
                  Digitize Paper Menus &amp; <span className="flagship-gradient-word">Take Voice Orders with AI</span>
                </>
              )}
            </h2>
            <p className="text-sm sm:text-base text-slate-300 [.light-theme_&]:text-stone-600 leading-relaxed">
              Eliminate hours of manual menu typing. Paste any menu to auto-generate trilingual EN / SO / AR NFC items
              with Kitchen KDS routing — or speak an order live straight into the POS.
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="inline-flex items-center p-1.5 rounded-2xl bg-white/[0.06] [.light-theme_&]:bg-white border border-white/12 [.light-theme_&]:border-stone-200 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setActiveTab('digitizer')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'digitizer'
                  ? 'flagship-primary-btn text-white'
                  : 'text-slate-300 [.light-theme_&]:text-stone-600 hover:text-white [.light-theme_&]:hover:text-stone-950'
              }`}
            >
              <ScanLine className="w-3.5 h-3.5" />
              <span>AI Menu Digitizer</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('voice')}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 transition-all cursor-pointer ${
                activeTab === 'voice'
                  ? 'flagship-primary-btn text-white'
                  : 'text-slate-300 [.light-theme_&]:text-stone-600 hover:text-white [.light-theme_&]:hover:text-stone-950'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Live Voice-to-POS</span>
            </button>
          </div>
        </div>

        {/* Studio Body */}
        <AnimatePresence mode="wait">
          {activeTab === 'digitizer' ? (
            <motion.div
              key="tab-digitizer"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 relative z-10"
            >
              {/* Input Column */}
              <div className="lg:col-span-5 spatial-capsule p-5 space-y-4 text-white">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#f97316]" />
                    Raw Paper / WhatsApp Menu Text
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">Editable</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_MENUS.map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      onClick={() => runDigitize(m.text)}
                      className="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/12 border border-white/10 text-[10.5px] font-semibold text-slate-200 transition-colors cursor-pointer"
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <textarea
                    rows={6}
                    value={rawMenu}
                    onChange={(e) => setRawMenu(e.target.value)}
                    className="w-full rounded-xl p-3.5 bg-black/45 border border-white/12 text-xs font-mono text-slate-100 leading-relaxed focus:outline-none focus:border-[#f97316]"
                  />
                  {isScanning && (
                    <motion.div
                      initial={{ top: '0%' }}
                      animate={{ top: '92%' }}
                      transition={{ duration: 0.55, ease: 'easeInOut' }}
                      className="pointer-events-none absolute inset-x-0 h-1 bg-gradient-to-r from-transparent via-[#f97316] to-transparent shadow-[0_0_20px_#f97316]"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => runDigitize(rawMenu)}
                  disabled={isScanning}
                  className="flagship-primary-btn w-full py-3 rounded-xl text-white font-bold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ScanLine className={`w-4 h-4 ${isScanning ? 'animate-pulse' : ''}`} />
                  <span>{isScanning ? 'AI Extracting EN / SO / AR & KDS...' : 'Scan & Digitize Menu with AI'}</span>
                </button>
              </div>

              {/* Output Column: Trilingual Live POS + QR Preview */}
              <div className="lg:col-span-7 spatial-terminal p-5 space-y-4 text-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs font-extrabold">Generated Trilingual POS &amp; NFC Menu</span>
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/[0.06] border border-white/10 text-[10px] font-mono">
                    {(['en', 'so', 'ar'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setPreviewLang(code)}
                        className={`px-2 py-0.5 rounded-md font-bold uppercase cursor-pointer transition-colors ${
                          previewLang === code ? 'bg-[#f97316] text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {digitizedItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl p-3 bg-white/[0.03] border border-white/[0.08] flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-extrabold text-white truncate ${
                              previewLang === 'ar' ? 'text-right' : ''
                            }`}
                          >
                            {previewLang === 'en' ? item.nameEn : previewLang === 'so' ? item.nameSo : item.nameAr}
                          </div>
                          <div className="text-[10px] text-slate-400 truncate mt-0.5">{item.bomTag}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-xs font-mono font-extrabold text-[#fb923c]">
                            ${item.priceUsd.toFixed(2)}
                          </div>
                          <div className="text-[9.5px] font-mono text-slate-400">
                            {item.priceSlsh.toLocaleString('en-US')} Sh
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.06] text-[9.5px] font-mono">
                        <span className="inline-flex items-center gap-1 text-emerald-400">
                          <ChefHat className="w-3 h-3" />
                          {item.kdsStation}
                        </span>
                        <span className="text-slate-400">NFC Ready ✓</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="tab-voice"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 relative z-10"
            >
              {/* Left: Mic & Spoken Presets */}
              <div className="lg:col-span-5 spatial-capsule p-5 space-y-4 text-white flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-[#f97316]" />
                      Speak or Tap a Waiter Voice Command
                    </span>
                    <span className="text-[10px] font-mono text-emerald-400">EN + SO NLP</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className={`w-full py-5 rounded-2xl border flex flex-col items-center justify-center gap-2 transition-all cursor-pointer ${
                      isListening
                        ? 'bg-red-500/20 border-red-500/60 shadow-[0_0_32px_rgba(239,68,68,0.35)]'
                        : 'bg-white/[0.04] border-white/12 hover:border-[#f97316]/60'
                    }`}
                  >
                    <div
                      className={`w-12 h-12 rounded-full flex items-center justify-center ${
                        isListening
                          ? 'bg-red-500 text-white animate-pulse'
                          : 'bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-lg'
                      }`}
                    >
                      {isListening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    </div>
                    <span className="text-xs font-bold text-white">
                      {isListening ? 'Listening... Speak your order now' : 'Click to Speak Live Order'}
                    </span>
                  </button>

                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase text-slate-400">Or click a sample phrase:</div>
                    {VOICE_PRESETS.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => runVoiceParse(phrase)}
                        className={`w-full text-left px-3 py-2 rounded-xl text-[11px] border transition-all cursor-pointer ${
                          transcript === phrase
                            ? 'bg-[#f97316]/15 border-[#f97316]/50 text-white font-semibold'
                            : 'bg-white/[0.03] border-white/[0.07] text-slate-300 hover:border-white/25'
                        }`}
                      >
                        “{phrase}”
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right: Parsed Structured POS & KDS Ticket */}
              <div className="lg:col-span-7 spatial-terminal p-5 space-y-4 text-white flex flex-col justify-between">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-[#fb923c] font-bold">
                        Parsed Live POS Ticket · {voiceOrder.tableLabel}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5 italic">“{transcript}”</div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-mono font-bold text-emerald-400">
                      {voiceOrder.confidence}% AI Match
                    </span>
                  </div>

                  <div className="space-y-2">
                    {voiceOrder.items.map((item) => (
                      <div
                        key={item.id}
                        className="rounded-xl p-3 bg-white/[0.03] border border-white/[0.08] flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="w-7 h-7 rounded-lg bg-[#f97316]/20 text-[#fb923c] font-mono font-extrabold text-xs flex items-center justify-center">
                            {item.qty}x
                          </span>
                          <div>
                            <div className="text-xs font-bold text-white">{item.name}</div>
                            <div className="text-[10px] font-mono text-emerald-400">→ Routed to {item.kdsStation}</div>
                          </div>
                        </div>
                        <span className="text-xs font-mono font-bold text-white">
                          ${(item.qty * item.unitPriceUsd).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <div className="text-[10px] font-mono text-slate-400">
                      Subtotal ${voiceOrder.subtotalUsd.toFixed(2)} + MOF 4.8% VAT (${voiceOrder.vatUsd.toFixed(2)})
                    </div>
                    <div className="text-lg font-mono font-extrabold text-white">
                      ${voiceOrder.totalUsd.toFixed(2)}{' '}
                      <span className="text-xs font-bold text-amber-400">
                        ({voiceOrder.totalSlsh.toLocaleString('en-US')} SLSH)
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFiredToKds(true);
                        onToast(`Voice ticket for ${voiceOrder.tableLabel} fired to Kitchen KDS in 14ms!`);
                      }}
                      className={`px-4 py-2.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer transition-all ${
                        firedToKds
                          ? 'bg-emerald-500/20 border border-emerald-500/45 text-emerald-300'
                          : 'flagship-primary-btn text-white'
                      }`}
                    >
                      {firedToKds ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Fired to KDS (14ms)</span>
                        </>
                      ) : (
                        <>
                          <Send className="w-3.5 h-3.5" />
                          <span>Fire Order to KDS</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenDemoModal}
                      className="px-3.5 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/12 border border-white/12 text-xs font-bold text-white cursor-pointer"
                    >
                      Get This AI
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
