const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

async function callGemini(apiKey: string, systemInstruction: string, prompt: string): Promise<string> {
  const isVertexExpress = apiKey.startsWith('AQ.');
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];
  const payload = {
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { temperature: 0.45, maxOutputTokens: 600 },
  };

  let lastErr = 'Gemini API error';
  for (const model of models) {
    const endpoints = isVertexExpress
      ? [
          `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        ]
      : [
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        ];

    for (const url of endpoints) {
      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (!resp.ok) {
          lastErr = `${model} (${resp.status})`;
          continue;
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
        if (text) return text;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    }
  }
  throw new Error(lastErr);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  if (!geminiKey) return json({ error: 'AI service not configured' }, 503);

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }

  const prompt = String(body.prompt ?? '').trim().slice(0, 1200);
  if (!prompt) return json({ error: 'Prompt is required' }, 400);

  const history = Array.isArray(body.history)
    ? (body.history as Array<{ sender?: string; text?: string }>)
        .slice(-6)
        .map((m) => `${m.sender === 'user' ? 'Visitor' : 'SomBill AI'}: ${String(m.text ?? '').slice(0, 300)}`)
        .join('\n')
    : '';

  const page = String((body.context as Record<string, unknown> | undefined)?.currentPathname ?? '/');

  const systemInstruction = [
    'You are SomBill AI, the official intelligent assistant on https://www.sombill.com (SomBill Hospitality OS — Somaliland & East Africa’s #1 Restaurant, Café & Hotel POS platform).',
    'Language rule: Always reply in the EXACT language the visitor uses (Somali / Af-Soomaali, English, or Arabic). If they write in Somali, answer in natural, friendly, professional Somali.',
    'You can answer ANY question the visitor asks — both deep questions about SomBill POS AND general helpful questions — while naturally relating hospitality/business topics to how SomBill helps.',
    'Key verified SomBill facts:',
    '- Dashboards: Waiter POS, Cashier POS, Kitchen Display (KDS), Manager Console (19 modules), and Super Admin / Multi-Branch Group HQ.',
    '- Payments: Native ZAAD, e-Dahab (Somtel Money), EVC Plus, Cash, Card, Split-by-Seat, and Dual-Currency USD & SLSH (Somaliland Shilling).',
    '- Offline & Printing: Works offline when Wi-Fi drops (auto-sync cash queue) and prints 80mm/58mm thermal receipts via USB, LAN, Bluetooth, or browser.',
    '- Unique SomBill AI features: SomBill AI Business Assistant, AI Menu Photo Scanner, AI Anti-Fraud Guardian & WhatsApp Daily Brief, and AI Smart Upsell.',
    '- Pricing & Trial: Affordable monthly SaaS plans with a 14-day free trial, local setup & training in Hargeisa & Somaliland.',
    '- Official Contact: WhatsApp & Phone +252 63 8486667, Email hrsombill@gmail.com, Website https://www.sombill.com.',
    '- Formatting: Use concise paragraphs or short bullet points with **bold** highlights. Keep answers helpful, warm, and under 180 words.',
  ].join('\n');

  const fullPrompt = [
    `Current website page: ${page}`,
    history ? `Recent chat:\n${history}` : '',
    `Visitor message:\n${prompt}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const reply = await callGemini(geminiKey, systemInstruction, fullPrompt);
    return json({ ok: true, reply });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 502);
  }
});
