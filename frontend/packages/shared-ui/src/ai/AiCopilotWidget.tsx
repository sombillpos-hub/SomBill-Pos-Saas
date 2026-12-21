import { useRef, useState } from 'react';
import { Bot, Check, Copy, Send, Sparkles, X } from 'lucide-react';
import { cn } from '@sombill/shared-utils/cn';
import { askAiCopilot, SOMBILL_AI_PLAN, type AiChatMessage } from './aiService';

const QUICK_PROMPTS = [
  'Maanta iibka, Zaad/e-Dahab & Cash ii soo koob',
  'Cuntooyinka ugu iibka badan 14-kii maalmood',
  'Baadh voids, refunds iyo khatarta khasnadda',
  '3 talo oo berrito faa’iidada kordhin kara',
];

export function AiCopilotWidget({
  restaurantId,
  organizationId,
  workspaceLabel,
}: {
  restaurantId?: string;
  organizationId?: string;
  workspaceLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      role: 'assistant',
      text: `Asc! Waxaan ahay **SomBill AI Copilot** (${workspaceLabel ?? 'Workspace'}). I waydii wax kasta oo ku saabsan iibka maanta, Zaad/Cash, shaqaalaha, ama faa'iidada — Af-Soomaali, English, ama Carabi!`,
    },
  ]);
  const endRef = useRef<HTMLDivElement>(null);

  if (!restaurantId && !organizationId) return null;

  const send = async (textOverride?: string) => {
    const q = (textOverride ?? input).trim();
    if (!q || busy) return;
    const nextHistory: AiChatMessage[] = [...messages, { role: 'user', text: q }];
    setMessages(nextHistory);
    setInput('');
    setBusy(true);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);
    try {
      const reply = await askAiCopilot({
        restaurantId,
        organizationId,
        prompt: q,
        history: nextHistory,
      });
      setMessages((prev) => [...prev, { role: 'assistant', text: reply }]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: `Cilad yar ayaa dhacday: ${e instanceof Error ? e.message : String(e)}`,
        },
      ]);
    } finally {
      setBusy(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  return (
    <div className="no-print fixed bottom-5 right-5 z-[90]">
      {open ? (
        <div
          role="dialog"
          aria-label="SomBill AI Copilot"
          className="flex h-[540px] w-[min(410px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-orange-500/35 bg-white shadow-2xl [[data-sb-theme='obsidian']_&]:border-orange-500/30 [[data-sb-theme='obsidian']_&]:bg-[#140a0b] [[data-sb-theme='obsidian']_&]:text-slate-100"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-orange-500/20 bg-gradient-to-r from-[#bc0007] via-[#e94312] to-[#f97316] px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-extrabold leading-tight">SomBill AI Copilot</p>
                  <span className="rounded-full bg-black/25 px-2 py-0.5 text-[9px] font-extrabold tracking-wider">
                    {SOMBILL_AI_PLAN.badge}
                  </span>
                </div>
                <p className="text-[11px] opacity-90">Live Business Intelligence · SO / EN / AR</p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close AI Copilot"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/15 hover:bg-white/25"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-sm">
            {messages.map((m, idx) => (
              <div key={idx} className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
                <div
                  className={cn(
                    'relative max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed',
                    m.role === 'user'
                      ? 'rounded-br-sm bg-gradient-to-br from-[#dc2626] to-[#f97316] font-medium text-white'
                      : "rounded-bl-sm border border-slate-200 bg-slate-50 text-slate-800 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/[0.05] [[data-sb-theme='obsidian']_&]:text-slate-100",
                  )}
                >
                  {m.text}
                  {m.role === 'assistant' && idx > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard?.writeText(m.text);
                        setCopiedIdx(idx);
                        setTimeout(() => setCopiedIdx(null), 1500);
                      }}
                      className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold text-orange-500 hover:underline"
                    >
                      {copiedIdx === idx ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      {copiedIdx === idx ? 'Copied' : 'Copy'}
                    </button>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl border border-orange-500/20 bg-orange-500/10 px-3.5 py-2 text-xs font-semibold text-orange-500">
                  <Sparkles className="h-3.5 w-3.5 animate-spin" /> SomBill AI wuu baadhayaa xogtaada…
                </div>
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick prompts */}
          <div className="flex flex-nowrap gap-1.5 overflow-x-auto border-t border-slate-100 px-3 py-2 [[data-sb-theme='obsidian']_&]:border-white/10">
            {QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                type="button"
                disabled={busy}
                onClick={() => void send(qp)}
                className="shrink-0 rounded-full border border-orange-500/30 bg-orange-500/10 px-2.5 py-1 text-[11px] font-semibold text-orange-600 transition hover:bg-orange-500/20 disabled:opacity-50 [[data-sb-theme='obsidian']_&]:text-orange-300"
              >
                {qp}
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
            className="flex items-center gap-2 border-t border-slate-100 p-2.5 [[data-sb-theme='obsidian']_&]:border-white/10"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Waydii SomBill AI (Af-Soomaali / EN)…"
              className="input h-10 flex-1 text-xs"
              disabled={busy}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send to SomBill AI"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#dc2626] to-[#f97316] text-white shadow-md transition hover:brightness-110 disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open SomBill AI Copilot"
          className="group flex items-center gap-2 rounded-full border border-orange-400/50 bg-gradient-to-r from-[#bc0007] via-[#e94312] to-[#f97316] px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_30px_rgba(233,67,18,0.45)] transition hover:scale-[1.03]"
        >
          <Bot className="h-5 w-5" />
          <span>SomBill AI</span>
          <span className="rounded-full bg-black/25 px-1.5 py-0.5 text-[9px] font-bold tracking-wider">FREE</span>
        </button>
      )}
    </div>
  );
}
