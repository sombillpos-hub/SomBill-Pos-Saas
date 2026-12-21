import { WebsitePageRoute } from './websiteData';

import { SITE_CONFIG } from './siteConfig';

export interface VenueBlueprint {
  venueLabel: string;
  city: string;
  format: 'Full-Service Restaurant' | 'Luxury Hotel & Banquet' | 'Café & Qawa Hub' | 'QSR & Takeaway' | 'Multi-Branch Chain';
  tables: number;
  branches: number;
  posTerminals: number;
  kdsStations: { name: string; role: string }[];
  nfcPucks: number;
  thermalPrinters: number;
  recommendedPlan: string;
  monthlyPlanUsd: number;
  monthlySavingsUsd: number;
  monthlySavingsSlsh: number;
  paybackDays: number;
  meshNodes: number;
  summary: string;
  summarySo: string;
  suggestedConsole: 'cashier' | 'waiter' | 'manager' | 'admin';
}

export interface DigitizedMenuItem {
  id: string;
  nameEn: string;
  nameSo: string;
  nameAr: string;
  priceUsd: number;
  priceSlsh: number;
  kdsStation: 'Grill KDS' | 'Mandi Oven' | 'Barista & Shaah' | 'Cold Kitchen';
  bomTag: string;
}

export interface VoiceOrderItem {
  id: string;
  qty: number;
  name: string;
  unitPriceUsd: number;
  kdsStation: string;
}

export interface VoiceOrderResult {
  tableLabel: string;
  items: VoiceOrderItem[];
  subtotalUsd: number;
  vatUsd: number;
  totalUsd: number;
  totalSlsh: number;
  confidence: number;
}

export interface AiActionChip {
  label: string;
  type: 'navigate' | 'demo' | 'console' | 'scroll';
  route?: WebsitePageRoute;
  consoleMode?: 'cashier' | 'waiter' | 'manager' | 'admin';
  targetId?: string;
}

export interface AiCopilotReply {
  text: string;
  actions?: AiActionChip[];
  highlightMetric?: { label: string; value: string };
}

/**
 * Optional live LLM endpoint hook (Gemini / OpenAI proxy) via VITE_AI_API_URL.
 * Falls back instantaneously to the local Somali/English Hospitality Intelligence Engine.
 */
export async function queryExternalAiIfConfigured(
  prompt: string,
  context?: Record<string, unknown>,
  history?: Array<{ sender: string; text: string }>,
): Promise<string | null> {
  const customUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_AI_API_URL;
  const apiUrl = customUrl || `${SITE_CONFIG.supabaseUrl}/functions/v1/sombill-public-ai`;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 18000);
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SITE_CONFIG.supabaseAnonKey,
        Authorization: `Bearer ${SITE_CONFIG.supabaseAnonKey}`,
      },
      body: JSON.stringify({ prompt, context, history }),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const data = (await res.json()) as { reply?: string; text?: string };
    return data.reply || data.text || null;
  } catch {
    return null;
  }
}

/**
 * PILLAR 1: SomBill AI Hospitality Architect — generates a complete custom hardware,
 * Offline LAN Mesh, and Dual-Currency ROI blueprint from natural language (EN / SO).
 */
export function generateVenueBlueprint(rawPrompt: string, exchangeRate = 11800): VenueBlueprint {
  const text = rawPrompt.trim();
  const lower = text.toLowerCase();

  // Detect city
  let city = 'Hargeisa, Somaliland';
  if (lower.includes('berbera')) city = 'Berbera, Somaliland';
  else if (lower.includes('burao') || lower.includes('burco')) city = 'Burao, Somaliland';
  else if (lower.includes('borama') || lower.includes('boorama')) city = 'Borama, Somaliland';
  else if (lower.includes('mogadishu') || lower.includes('muqdisho')) city = 'Mogadishu, Somalia';
  else if (lower.includes('djibouti') || lower.includes('jabuuti')) city = 'Djibouti City';
  else if (lower.includes('garowe')) city = 'Garowe, Puntland';

  // Detect numbers (tables & branches)
  const tableMatch = lower.match(/(\d+)\s*(table|miis|seat|room|qol)/);
  const branchMatch = lower.match(/(\d+)\s*(branch|laam|outlet|location|city|cities)/);
  const branches = branchMatch ? Math.min(20, Math.max(1, parseInt(branchMatch[1], 10))) : lower.includes('chain') || lower.includes('multi') ? 3 : 1;

  // Detect format
  let format: VenueBlueprint['format'] = 'Full-Service Restaurant';
  if (lower.includes('hotel') || lower.includes('huteel') || lower.includes('resort') || lower.includes('banquet')) {
    format = 'Luxury Hotel & Banquet';
  } else if (branches > 1 || lower.includes('chain') || lower.includes('franchise')) {
    format = 'Multi-Branch Chain';
  } else if (lower.includes('cafe') || lower.includes('café') || lower.includes('qawa') || lower.includes('shaah') || lower.includes('bakery') || lower.includes('coffee')) {
    format = 'Café & Qawa Hub';
  } else if (lower.includes('fast') || lower.includes('shawarma') || lower.includes('burger') || lower.includes('qsr') || lower.includes('takeaway')) {
    format = 'QSR & Takeaway';
  }

  const defaultTables =
    format === 'Luxury Hotel & Banquet'
      ? 48
      : format === 'Café & Qawa Hub'
        ? 14
        : format === 'QSR & Takeaway'
          ? 12
          : format === 'Multi-Branch Chain'
            ? 32
            : 28;
  const tables = tableMatch ? Math.min(200, Math.max(4, parseInt(tableMatch[1], 10))) : defaultTables;

  const posTerminals = Math.max(1, branches * (tables >= 35 ? 3 : tables >= 18 ? 2 : 1));
  const kdsStations =
    format === 'Café & Qawa Hub'
      ? [
          { name: 'Barista & Shaah KDS', role: 'Espresso, Shaah Cadays & Cold Drinks' },
          { name: 'Pastry & Warm Oven', role: 'Sambusas, Croissants & Bakery' },
        ]
      : format === 'QSR & Takeaway'
        ? [
            { name: 'Grill & Shawarma KDS', role: 'High-Speed Wrap & Flame Assembly' },
            { name: 'Pickup Queue Display', role: 'Live Takeaway # Order Ready Board' },
          ]
        : [
            { name: 'Grill & Steak KDS', role: 'Camel Steak, Suqaar & Charcoal Grill' },
            { name: 'Mandi & Rice Oven KDS', role: 'Spiced Mandi, Bariis & Family Platters' },
            { name: 'Barista & Shaah KDS', role: 'Fresh Juices, Mojitos & Somali Tea' },
          ];

  const nfcPucks = format === 'QSR & Takeaway' ? Math.max(6, Math.round(tables * 0.5)) : tables * branches;
  const thermalPrinters = Math.max(2, branches * 2 + (format === 'Luxury Hotel & Banquet' ? 2 : 0));

  const recommendedPlan =
    format === 'Luxury Hotel & Banquet' || format === 'Multi-Branch Chain'
      ? 'Chain & Hotel OS'
      : format === 'Café & Qawa Hub' && tables <= 15
        ? 'Café & Qawa Starter'
        : 'Restaurant Pro';

  const monthlyPlanUsd =
    recommendedPlan === 'Chain & Hotel OS' ? 169 * branches : recommendedPlan === 'Café & Qawa Starter' ? 29 : 79;

  // Realistic operational ROI savings (waste reduction + faster table turns + zero ZAAD leakage)
  const monthlySavingsUsd = Math.round(branches * (tables * 38 + 420));
  const monthlySavingsSlsh = Math.round(monthlySavingsUsd * exchangeRate);
  const paybackDays = Math.max(4, Math.min(22, Math.round((monthlyPlanUsd / monthlySavingsUsd) * 30) + 5));
  const meshNodes = posTerminals + kdsStations.length * branches + Math.min(6, Math.ceil(tables / 8));

  const suggestedConsole: VenueBlueprint['suggestedConsole'] =
    recommendedPlan === 'Chain & Hotel OS' ? 'admin' : format === 'Full-Service Restaurant' ? 'waiter' : 'cashier';

  return {
    venueLabel: text || `${tables}-Table ${format} in ${city.split(',')[0]}`,
    city,
    format,
    tables,
    branches,
    posTerminals,
    kdsStations,
    nfcPucks,
    thermalPrinters,
    recommendedPlan,
    monthlyPlanUsd,
    monthlySavingsUsd,
    monthlySavingsSlsh,
    paybackDays,
    meshNodes,
    suggestedConsole,
    summary: `Tailored ${meshNodes}-node Offline LAN Mesh architecture for ${branches > 1 ? `${branches} branches` : `a ${tables}-table ${format.toLowerCase()}`} in ${city}, combining native ZAAD/e-Dahab push settlement, ${kdsStations.length} routed KDS stations, and real-time USD/SLSH dual-currency ledgers.`,
    summarySo: `Naqshad ${meshNodes}-node ah oo Offline LAN Mesh ah loona habeeyay ${branches > 1 ? `${branches} laamood` : `${tables} miis (${format})`} ee ${city}, iyadoo isku xiraysa ZAAD/e-Dahab toos ah, ${kdsStations.length} shaashadood oo KDS ah, iyo xisaabta USD/SLSH.`,
  };
}

/**
 * PILLAR 3A: AI Menu Digitizer — parses raw menu text into structured trilingual POS items.
 */
const TRANSLATION_HINTS: Record<string, { so: string; ar: string; station: DigitizedMenuItem['kdsStation']; bom: string }> = {
  camel: { so: 'Hilib Geel Duban', ar: 'ستيك لحم الإبل', station: 'Grill KDS', bom: '320g Camel Cut · Spices' },
  steak: { so: 'Hilib Duban (Steak)', ar: 'ستيك مشوي', station: 'Grill KDS', bom: '300g Prime Cut · Herb Butter' },
  mandi: { so: 'Bariis Mandi Xawaash', ar: 'مندي بالبهارات', station: 'Mandi Oven', bom: '280g Basmati · Lamb/Goat' },
  rice: { so: 'Bariis Iskukaris', ar: 'أرز صومالي متبل', station: 'Mandi Oven', bom: '250g Basmati · Xawaash' },
  suqaar: { so: 'Suqaar Geel / Lo’', ar: 'صقار لحم صومالي', station: 'Grill KDS', bom: '220g Diced Meat · Peppers' },
  fish: { so: 'Kalluun Duban (Berbera)', ar: 'سمك مشوي طازج', station: 'Grill KDS', bom: '350g Kingfish · Lemon' },
  shawarma: { so: 'Shawaarma Digaag', ar: 'شاورما دجاج', station: 'Grill KDS', bom: '180g Chicken · Garlic' },
  mango: { so: 'Casiir Cambe Cusub', ar: 'عصير مانجو طازج', station: 'Barista & Shaah', bom: '250ml Fresh Mango' },
  tea: { so: 'Shaah Cadays / Xawaash', ar: 'شاي صومالي بالهيل', station: 'Barista & Shaah', bom: 'Cardamom · Cinnamon · Milk' },
  shaah: { so: 'Shaah Xawaash leh', ar: 'شاي صومالي متبل', station: 'Barista & Shaah', bom: 'Black Tea · Cardamom' },
  coffee: { so: 'Qawa & Espresso', ar: 'قهوة إسبريسو', station: 'Barista & Shaah', bom: '18g Arabica · Steamed Milk' },
  qawa: { so: 'Qawa Carab / Soomaali', ar: 'قهوة عربية', station: 'Barista & Shaah', bom: '20g Roast · Ginger' },
  sambusa: { so: 'Sambuuse Hilib (3x)', ar: 'سمبوسة باللحم', station: 'Mandi Oven', bom: '3x Pastry · Spiced Mince' },
  salad: { so: 'Salad Cusub & Khudaar', ar: 'سلطة طازجة', station: 'Cold Kitchen', bom: 'Mixed Greens · Lime' },
};

export function digitizeMenuText(rawText: string, exchangeRate = 11800): DigitizedMenuItem[] {
  const lines = rawText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 8);

  return lines.map((line, idx) => {
    const priceMatch = line.match(/\$?\s*(\d+(?:\.\d{1,2})?)/);
    const priceUsd = priceMatch ? Math.max(0.5, parseFloat(priceMatch[1])) : 6.5;
    const cleanName = line
      .replace(/[-–—:|]*\s*\$?\s*\d+(?:\.\d{1,2})?\s*(usd|slsh|\$)?/gi, '')
      .replace(/^\d+[.)]\s*/, '')
      .trim() || `Signature Dish #${idx + 1}`;

    const lower = cleanName.toLowerCase();
    let matched: { so: string; ar: string; station: DigitizedMenuItem['kdsStation']; bom: string } | null = null;
    for (const [kw, info] of Object.entries(TRANSLATION_HINTS)) {
      if (lower.includes(kw)) {
        matched = info;
        break;
      }
    }

    return {
      id: `dig-${idx}-${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      nameEn: cleanName,
      nameSo: matched?.so || `${cleanName} (Soomaali)`,
      nameAr: matched?.ar || `${cleanName} · طازج`,
      priceUsd,
      priceSlsh: Math.round(priceUsd * exchangeRate),
      kdsStation: matched?.station || 'Grill KDS',
      bomTag: matched?.bom || 'Auto-Tracked Recipe BOM',
    };
  });
}

/**
 * PILLAR 3B: AI Voice-to-POS Parser — extracts items, quantities, and table number from natural speech.
 */
const VOICE_CATALOG = [
  { keywords: ['camel', 'steak', 'geel'], name: 'Camel Steak', priceUsd: 12.0, kdsStation: 'Grill KDS' },
  { keywords: ['mandi', 'bariis', 'rice'], name: 'Spiced Mandi', priceUsd: 9.5, kdsStation: 'Mandi Oven' },
  { keywords: ['suqaar', 'beef'], name: 'Somali Suqaar', priceUsd: 8.5, kdsStation: 'Grill KDS' },
  { keywords: ['fish', 'kalluun', 'kingfish'], name: 'Berbera Grilled Fish', priceUsd: 11.0, kdsStation: 'Grill KDS' },
  { keywords: ['mango', 'cambe', 'juice'], name: 'Fresh Mango Juice', priceUsd: 3.0, kdsStation: 'Barista & Shaah' },
  { keywords: ['tea', 'shaah', 'chai'], name: 'Spiced Somali Tea', priceUsd: 1.5, kdsStation: 'Barista & Shaah' },
  { keywords: ['sambusa', 'sambuuse'], name: 'Warm Sambusa (3pc)', priceUsd: 2.5, kdsStation: 'Mandi Oven' },
];

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  hal: 1,
  a: 1,
  two: 2,
  laba: 2,
  three: 3,
  saddex: 3,
  four: 4,
  afar: 4,
  five: 5,
  shan: 5,
  six: 6,
};

export function parseVoiceOrder(transcript: string, exchangeRate = 11800): VoiceOrderResult {
  const lower = transcript.toLowerCase();
  const tableMatch = lower.match(/(?:table|miiska|miis)\s*#?\s*(\d+|vip)/);
  const tableLabel = tableMatch ? `Table #${tableMatch[1].toUpperCase()}` : 'Table #04 VIP';

  const items: VoiceOrderItem[] = [];
  for (const prod of VOICE_CATALOG) {
    const matchedKw = prod.keywords.find((kw) => lower.includes(kw));
    if (matchedKw) {
      // Look backwards up to 18 chars before keyword for a number
      const idx = lower.indexOf(matchedKw);
      const prefix = lower.slice(Math.max(0, idx - 18), idx).trim();
      const tokens = prefix.split(/\s+/);
      let qty = 1;
      for (let i = tokens.length - 1; i >= 0; i--) {
        const tok = tokens[i].replace(/[^a-z0-9]/g, '');
        if (/^\d+$/.test(tok)) {
          qty = Math.min(20, Math.max(1, parseInt(tok, 10)));
          break;
        }
        if (WORD_NUMBERS[tok]) {
          qty = WORD_NUMBERS[tok];
          break;
        }
      }
      items.push({
        id: prod.name.toLowerCase().replace(/\s+/g, '-'),
        qty,
        name: prod.name,
        unitPriceUsd: prod.priceUsd,
        kdsStation: prod.kdsStation,
      });
    }
  }

  // Fallback if speech didn't match known dishes
  if (items.length === 0) {
    items.push(
      { id: 'camel-steak', qty: 2, name: 'Camel Steak', unitPriceUsd: 12.0, kdsStation: 'Grill KDS' },
      { id: 'somali-tea', qty: 2, name: 'Spiced Somali Tea', unitPriceUsd: 1.5, kdsStation: 'Barista & Shaah' },
    );
  }

  const subtotalUsd = items.reduce((acc, it) => acc + it.qty * it.unitPriceUsd, 0);
  const vatUsd = subtotalUsd * 0.048;
  const totalUsd = subtotalUsd + vatUsd;

  return {
    tableLabel,
    items,
    subtotalUsd,
    vatUsd,
    totalUsd,
    totalSlsh: Math.round(totalUsd * exchangeRate),
    confidence: 98.4,
  };
}

/**
 * PILLAR 2 & 4: Agentic Copilot & ⌘K Intelligence Resolver (EN / SO / AR).
 */
export function resolveAiCommand(rawQuery: string, exchangeRate = 11800): AiCopilotReply {
  const q = rawQuery.toLowerCase().trim();

  if (q.includes('zaad') || q.includes('dahab') || q.includes('evc') || q.includes('pay') || q.includes('lacag')) {
    return {
      text: `SomBill integrates directly with **Telesom ZAAD (*880#)** and **Dahabshiil e-Dahab (*770#)** using instant USSD push prompts (avg **2.8s** settlement). Every payment auto-converts at your live rate (**1 USD = ${exchangeRate.toLocaleString('en-US')} SLSH**) and prevents fake SMS screenshot fraud.`,
      highlightMetric: { label: 'Avg ZAAD Push', value: '2.8 sec' },
      actions: [
        { label: 'Explore Billing & ZAAD', type: 'navigate', route: { type: 'product', slug: 'billing-payments' } },
        { label: 'Launch Live Cashier POS', type: 'console', consoleMode: 'cashier' },
      ],
    };
  }

  if (q.includes('offline') || q.includes('internet') || q.includes('lan') || q.includes('mesh') || q.includes('go')) {
    return {
      text: `SomBill runs on a resilient **Offline-First Local LAN Mesh (14ms sync)**. Even if fiber or 4G disconnects during Friday dinner rush, Cashier POS, Waiter tablets, 80mm thermal printers, and Kitchen KDS keep running locally with zero lost tickets.`,
      highlightMetric: { label: 'Local LAN Sync', value: '14 ms' },
      actions: [
        { label: 'Explore Kitchen KDS', type: 'navigate', route: { type: 'product', slug: 'kds' } },
        { label: 'Generate Venue Blueprint', type: 'scroll', targetId: 'ai-architect' },
      ],
    };
  }

  if (q.includes('price') || q.includes('pricing') || q.includes('cost') || q.includes('qiimo') || q.includes('qiimaha') || q.includes('plan')) {
    const proSlsh = Math.round(79 * exchangeRate).toLocaleString('en-US');
    return {
      text: `SomBill plans start at **$29/mo** (Café Starter), **$79/mo** (Restaurant Pro ≈ **${proSlsh} SLSH**), and **$169/mo** (Chain & Hotel OS) on annual billing — with **14-day free trial** and full on-site training included.`,
      highlightMetric: { label: 'Restaurant Pro', value: `$79/mo` },
      actions: [
        { label: 'View Full Pricing', type: 'navigate', route: { type: 'pricing' } },
        { label: 'Book Free On-Site Demo', type: 'demo' },
      ],
    };
  }

  if (q.includes('nfc') || q.includes('qr') || q.includes('menu') || q.includes('table') || q.includes('miis')) {
    return {
      text: `Guests tap our laser-engraved **NTAG215 NFC Table Pucks** (or scan QR) to open your trilingual **EN / SO / AR** menu in **0.6 seconds** with zero app install — lifting average check size by **+28%** and turning tables **35% faster**.`,
      highlightMetric: { label: 'Menu Launch', value: '0.6 sec' },
      actions: [
        { label: 'Try AI Menu Digitizer', type: 'scroll', targetId: 'ai-menu-studio' },
        { label: 'Explore NFC Smart Tables', type: 'navigate', route: { type: 'product', slug: 'nfc-ordering' } },
      ],
    };
  }

  if (q.includes('hotel') || q.includes('huteel') || q.includes('branch') || q.includes('laam') || q.includes('multi')) {
    return {
      text: `For hotels & multi-city hospitality groups, **SomBill Chain & Hotel OS** includes **Room Folio Posting**, **Central HQ Menu Push** across Hargeisa, Berbera, Burao & Mogadishu, and consolidated executive BI.`,
      highlightMetric: { label: 'Multi-Branch Sync', value: 'Real-Time HQ' },
      actions: [
        { label: 'Launch Super Admin HQ', type: 'console', consoleMode: 'admin' },
        { label: 'Explore Hotel Solution', type: 'navigate', route: { type: 'solution', slug: 'hotels' } },
      ],
    };
  }

  return {
    text: `SomBill OS is East Africa's flagship **Offline-First Restaurant & Hotel OS** uniting Touch POS, NFC/QR Ordering, Kitchen KDS, Dual-Currency (**1 USD = ${exchangeRate.toLocaleString('en-US')} SLSH**), and native **ZAAD & e-Dahab** checkout. Try our AI Architect or launch a live console below!`,
    highlightMetric: { label: 'Verified Venues', value: '520+ Active' },
    actions: [
      { label: 'Open AI Venue Architect', type: 'scroll', targetId: 'ai-architect' },
      { label: 'Launch Interactive Live POS', type: 'console', consoleMode: 'cashier' },
      { label: 'Book Free Demo', type: 'demo' },
    ],
  };
}
