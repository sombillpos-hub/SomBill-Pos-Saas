import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, ExternalLink, Moon, Printer, QrCode, Smartphone, Sun, Users } from 'lucide-react';
import { Modal } from '@sombill/shared-ui/ui/Modal';
import { Button } from '@sombill/shared-ui/ui/Button';
import { useToast } from '@sombill/shared-ui/ui/Toast';
import { cn } from '@sombill/shared-utils/cn';

export interface QrTableTarget {
  id: string;
  table_number: number;
  name?: string | null;
  section?: string;
  floor?: string;
  capacity?: number;
}

export function buildTableMenuUrl(table: QrTableTarget, restaurantName?: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const params = new URLSearchParams({ table: String(table.table_number) });
  if (table.name) params.set('name', table.name);
  if (table.section) params.set('section', table.section);
  if (table.floor) params.set('floor', table.floor);
  if (restaurantName) params.set('venue', restaurantName);
  return `${origin}/table-menu/${encodeURIComponent(table.id)}?${params.toString()}`;
}

export function TableQrModal({
  table,
  restaurantName,
  onClose,
}: {
  table: QrTableTarget;
  restaurantName: string;
  onClose: () => void;
}) {
  const toast = useToast();
  const [dataUrl, setDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [cardTheme, setCardTheme] = useState<'porcelain' | 'obsidian'>('porcelain');
  const url = buildTableMenuUrl(table, restaurantName);
  const subtitle = [table.name, table.section, table.floor].filter(Boolean).join(' · ') || 'Dining Floor';

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(url, {
      width: 560,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((src) => {
        if (alive) setDataUrl(src);
      })
      .catch(() => {
        if (alive) setDataUrl('');
      });
    return () => {
      alive = false;
    };
  }, [url]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success(`Table #${table.table_number} menu link copied.`);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link.');
    }
  };

  const downloadPng = async () => {
    if (!dataUrl) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 760;
      canvas.height = 1040;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('no-ctx');

      const dark = cardTheme === 'obsidian';
      ctx.fillStyle = dark ? '#12080a' : '#fffaf7';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top gradient accent bar
      const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
      grad.addColorStop(0, '#dc2626');
      grad.addColorStop(0.5, '#f97316');
      grad.addColorStop(1, '#fbbf24');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, canvas.width, 16);

      // Venue name
      ctx.fillStyle = dark ? '#fb923c' : '#c2410c';
      ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(restaurantName.toUpperCase(), canvas.width / 2, 92);

      // Table title
      ctx.fillStyle = dark ? '#ffffff' : '#0f172a';
      ctx.font = '900 58px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Table #${table.table_number}`, canvas.width / 2, 168);

      // Subtitle
      ctx.fillStyle = dark ? '#cbd5e1' : '#64748b';
      ctx.font = '600 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        table.capacity ? `${subtitle}  •  ${table.capacity} Seats` : subtitle,
        canvas.width / 2,
        214,
      );

      // White QR container
      const boxSize = 520;
      const boxX = (canvas.width - boxSize) / 2;
      const boxY = 264;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.roundRect(boxX, boxY, boxSize, boxSize, 32);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = dark ? 'rgba(249,115,22,0.45)' : '#e2e8f0';
      ctx.stroke();

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('img-load'));
      });
      ctx.drawImage(img, boxX + 26, boxY + 26, boxSize - 52, boxSize - 52);

      // CTA
      ctx.fillStyle = dark ? '#ffffff' : '#0f172a';
      ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      ctx.fillText('Scan to view live menu & order', canvas.width / 2, 868);

      ctx.fillStyle = dark ? '#94a3b8' : '#64748b';
      ctx.font = '600 20px system-ui, -apple-system, sans-serif';
      ctx.fillText('1. Scan QR   •   2. Order Dishes   •   3. Enjoy', canvas.width / 2, 916);

      ctx.fillStyle = dark ? '#64748b' : '#94a3b8';
      ctx.font = '500 18px system-ui, -apple-system, sans-serif';
      ctx.fillText('Powered by SomBill Hospitality OS', canvas.width / 2, 984);

      const a = document.createElement('a');
      a.href = canvas.toDataURL('image/png');
      a.download = `SomBill-Table-${table.table_number}-QR.png`;
      a.click();
      toast.success(`Downloaded Table #${table.table_number} QR card PNG.`);
    } catch {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `SomBill-Table-${table.table_number}-QR.png`;
      a.click();
      toast.success(`Downloaded Table #${table.table_number} QR PNG.`);
    }
  };

  const printCard = () => {
    if (!dataUrl) return;
    const w = window.open('', '_blank', 'width=560,height=780');
    if (!w) return;
    const dark = cardTheme === 'obsidian';
    w.document.write(`<!doctype html>
<html>
  <head>
    <title>SomBill · Table #${table.table_number} QR</title>
    <style>
      * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body { margin: 0; font-family: system-ui, -apple-system, sans-serif; display: flex; min-height: 100vh; align-items: center; justify-content: center; background: ${dark ? '#090406' : '#fffaf7'}; color: ${dark ? '#ffffff' : '#0f172a'}; }
      .tent { width: 360px; border: 2px solid ${dark ? '#f97316' : '#ea580c'}; border-radius: 30px; padding: 28px 24px 24px; text-align: center; background: ${dark ? 'linear-gradient(160deg, #1b0a0e, #0d0507)' : '#ffffff'}; box-shadow: 0 24px 56px rgba(15,23,42,0.16); }
      .bar { height: 6px; border-radius: 999px; background: linear-gradient(90deg, #dc2626, #f97316, #fbbf24); margin-bottom: 18px; }
      .venue { font-size: 12px; font-weight: 800; letter-spacing: 0.14em; text-transform: uppercase; color: ${dark ? '#fb923c' : '#c2410c'}; margin: 0; }
      .table { font-size: 30px; font-weight: 900; margin: 6px 0 4px; color: ${dark ? '#ffffff' : '#0f172a'}; }
      .sub { font-size: 12px; color: ${dark ? '#cbd5e1' : '#64748b'}; margin: 0 0 18px; font-weight: 600; }
      .qr-wrap { display: inline-block; background: #ffffff; border-radius: 20px; padding: 12px; border: 1px solid ${dark ? 'rgba(249,115,22,0.35)' : '#e2e8f0'}; }
      .qr { width: 220px; height: 220px; display: block; }
      .cta { margin-top: 16px; font-size: 14px; font-weight: 800; color: ${dark ? '#ffffff' : '#0f172a'}; }
      .steps { margin-top: 8px; font-size: 11px; font-weight: 600; color: ${dark ? '#cbd5e1' : '#475569'}; }
      .foot { margin-top: 14px; padding-top: 12px; border-top: 1px solid ${dark ? 'rgba(255,255,255,0.1)' : '#f1f5f9'}; font-size: 10px; letter-spacing: 0.06em; text-transform: uppercase; color: ${dark ? '#94a3b8' : '#94a3b8'}; }
    </style>
  </head>
  <body>
    <div class="tent">
      <div class="bar"></div>
      <p class="venue">${restaurantName}</p>
      <h1 class="table">Table #${table.table_number}</h1>
      <p class="sub">${subtitle}${table.capacity ? ` · ${table.capacity} Seats` : ''}</p>
      <div class="qr-wrap">
        <img class="qr" src="${dataUrl}" alt="Table ${table.table_number} QR Code" />
      </div>
      <p class="cta">Scan with phone camera to view menu &amp; order</p>
      <p class="steps">1. Scan QR &nbsp;·&nbsp; 2. Order Dishes &nbsp;·&nbsp; 3. Enjoy</p>
      <p class="foot">Powered by SomBill Hospitality OS</p>
    </div>
    <script>window.onload = () => { window.print(); };</script>
  </body>
</html>`);
    w.document.close();
  };

  const isObsidian = cardTheme === 'obsidian';

  return (
    <Modal
      open
      onClose={onClose}
      title={`Table #${table.table_number} · QR Code`}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <a href={url} target="_blank" rel="noreferrer" className="inline-flex">
            <Button variant="secondary" size="sm" icon={<ExternalLink className="h-4 w-4" />}>
              Open Customer Menu
            </Button>
          </a>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" icon={<Download className="h-4 w-4" />} onClick={() => void downloadPng()}>
              Download Card PNG
            </Button>
            <Button size="sm" icon={<Printer className="h-4 w-4" />} onClick={printCard}>
              Print Table Card
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col items-center text-center">
        {/* Card Theme Switcher */}
        <div
          className="mb-4 inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5"
          role="group"
          aria-label="QR card style"
        >
          <button
            type="button"
            onClick={() => setCardTheme('porcelain')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
              cardTheme === 'porcelain'
                ? 'bg-white text-slate-900 shadow-xs'
                : "text-slate-600 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300",
            )}
          >
            <Sun className="h-3.5 w-3.5 text-orange-500" />
            Porcelain Stand
          </button>
          <button
            type="button"
            onClick={() => setCardTheme('obsidian')}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition',
              cardTheme === 'obsidian'
                ? 'bg-[#1a0b0f] text-white shadow-xs'
                : "text-slate-600 hover:text-slate-900 [[data-sb-theme='obsidian']_&]:text-slate-300",
            )}
          >
            <Moon className="h-3.5 w-3.5 text-amber-400" />
            Obsidian Gold
          </button>
        </div>

        {/* Luxury Table Tent Visual Preview */}
        <div
          className={cn(
            'relative w-full max-w-[330px] overflow-hidden rounded-3xl border p-6 shadow-xl transition-colors duration-300',
            isObsidian
              ? 'border-orange-500/40 bg-gradient-to-b from-[#1f0d12] via-[#14070a] to-[#0b0406] text-white'
              : 'border-orange-200/90 bg-gradient-to-b from-white via-[#fffcfa] to-[#fff4ed] text-slate-900',
          )}
        >
          <div
            className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#dc2626] via-[#f97316] to-[#fbbf24]"
            aria-hidden
          />
          <div
            className={cn(
              'pointer-events-none absolute -top-12 -right-12 h-32 w-32 rounded-full blur-2xl',
              isObsidian ? 'bg-orange-500/20' : 'bg-orange-300/25',
            )}
            aria-hidden
          />

          <div className="relative flex items-center justify-center gap-2">
            <img
              src="/branding/sombill-logo.jpg"
              alt="SomBill"
              className="h-7 w-7 rounded-lg object-cover ring-1 ring-orange-400/50"
            />
            <span
              className={cn(
                'text-[11px] font-extrabold uppercase tracking-[0.14em]',
                isObsidian ? 'text-orange-400' : 'text-orange-700',
              )}
            >
              {restaurantName}
            </span>
          </div>

          <h3
            className={cn(
              'mt-2.5 text-2xl font-black tracking-tight',
              isObsidian ? 'text-white' : 'text-slate-900',
            )}
          >
            Table #{table.table_number}
          </h3>
          <p
            className={cn(
              'mt-1 flex items-center justify-center gap-2 text-xs font-medium',
              isObsidian ? 'text-slate-300' : 'text-slate-500',
            )}
          >
            <span>{subtitle}</span>
            {table.capacity ? (
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold',
                  isObsidian ? 'bg-white/10 text-slate-200' : 'bg-slate-100 text-slate-700',
                )}
              >
                <Users className="h-3 w-3 text-orange-500" /> {table.capacity}
              </span>
            ) : null}
          </p>

          {/* Corner-bracketed QR Viewfinder */}
          <div className="relative mx-auto mt-4 w-[216px] p-2">
            <span className="pointer-events-none absolute top-0 left-0 h-5 w-5 rounded-tl-xl border-t-2 border-l-2 border-orange-500" />
            <span className="pointer-events-none absolute top-0 right-0 h-5 w-5 rounded-tr-xl border-t-2 border-r-2 border-orange-500" />
            <span className="pointer-events-none absolute bottom-0 left-0 h-5 w-5 rounded-bl-xl border-b-2 border-l-2 border-orange-500" />
            <span className="pointer-events-none absolute right-0 bottom-0 h-5 w-5 rounded-br-xl border-r-2 border-b-2 border-orange-500" />

            <div className="flex h-[200px] w-[200px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 shadow-inner">
              {dataUrl ? (
                <img
                  src={dataUrl}
                  alt={`QR Code for Table #${table.table_number}`}
                  className="h-full w-full rounded-lg object-contain"
                />
              ) : (
                <QrCode className="h-12 w-12 animate-pulse text-slate-300" />
              )}
            </div>
          </div>

          <p
            className={cn(
              'mt-3.5 inline-flex items-center justify-center gap-1.5 text-xs font-bold',
              isObsidian ? 'text-white' : 'text-slate-800',
            )}
          >
            <Smartphone className="h-3.5 w-3.5 text-orange-500" />
            Scan with phone camera to view menu &amp; order
          </p>

          <div
            className={cn(
              'mt-3 flex items-center justify-center gap-2 border-t pt-2.5 text-[10px] font-bold uppercase tracking-wider',
              isObsidian ? 'border-white/10 text-slate-400' : 'border-orange-200/70 text-slate-500',
            )}
          >
            <span>1. Scan</span>
            <span className="text-orange-500">•</span>
            <span>2. Order</span>
            <span className="text-orange-500">•</span>
            <span>3. Enjoy</span>
          </div>
        </div>

        {/* Direct shareable link box */}
        <div className="mt-4 flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left [[data-sb-theme='obsidian']_&]:border-white/10 [[data-sb-theme='obsidian']_&]:bg-white/5">
          <span
            className="min-w-0 flex-1 truncate font-mono text-[11px] text-slate-700 [[data-sb-theme='obsidian']_&]:text-slate-300"
            title={url}
          >
            {url}
          </span>
          <button
            type="button"
            onClick={() => void copyLink()}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:border-orange-300 hover:text-orange-700 [[data-sb-theme='obsidian']_&]:bg-white/10 [[data-sb-theme='obsidian']_&]:text-white [[data-sb-theme='obsidian']_&]:ring-white/15"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
    </Modal>
  );
}
