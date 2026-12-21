import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

/**
 * Subscription readiness flag:
 * - While `true`, ALL SomBill workspaces get full AI Pro features for FREE (launch preview).
 * - To enforce paid subscription tiers later, flip to `false` and gate on `organizations.plan`.
 */
const AI_FREE_LAUNCH_MODE = true;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, 'Content-Type': 'application/json' },
  });
}

interface GeminiPart {
  text?: string;
  inlineData?: { mimeType: string; data: string };
}

async function callGemini(
  apiKey: string,
  parts: GeminiPart[],
  opts?: { systemInstruction?: string; jsonMode?: boolean; temperature?: number },
): Promise<string> {
  const isVertexExpress = apiKey.startsWith('AQ.');
  const models = ['gemini-2.5-flash', 'gemini-2.0-flash'];

  const bodyPayload: Record<string, unknown> = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: opts?.temperature ?? 0.3,
      ...(opts?.jsonMode ? { responseMimeType: 'application/json' } : {}),
    },
  };
  if (opts?.systemInstruction) {
    bodyPayload.systemInstruction = { parts: [{ text: opts.systemInstruction }] };
  }

  let lastErr = 'Gemini API request failed.';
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
          body: JSON.stringify(bodyPayload),
        });
        if (!resp.ok) {
          const txt = await resp.text();
          lastErr = `Gemini (${model}, ${resp.status}): ${txt.slice(0, 260)}`;
          continue;
        }
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
        if (text) return text;
        lastErr = `Gemini (${model}) returned an empty response.`;
      } catch (e) {
        lastErr = e instanceof Error ? e.message : String(e);
      }
    }
  }
  throw new Error(lastErr);
}

function extractJsonObject(raw: string): unknown {
  const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    const aStart = cleaned.indexOf('[');
    const aEnd = cleaned.lastIndexOf(']');
    if (aStart !== -1 && aEnd > aStart) {
      return JSON.parse(cleaned.slice(aStart, aEnd + 1));
    }
    throw new Error('AI response could not be parsed as JSON.');
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim();

  if (!geminiKey) {
    return json({ error: 'GEMINI_API_KEY secret is not configured in Supabase Edge Function Secrets.' }, 503);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return json({ error: 'Missing Authorization header' }, 401);
  }

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false },
  });
  const {
    data: { user },
    error: userErr,
  } = await callerClient.auth.getUser();
  if (userErr || !user) return json({ error: 'Unauthorized' }, 401);

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const action = String(body.action ?? '');
  const restaurantId = body.restaurantId ? String(body.restaurantId) : null;
  const organizationId = body.organizationId ? String(body.organizationId) : null;

  // Verify tenant access (strict isolation!)
  let allowedBranchIds: string[] = [];
  let workspaceName = 'SomBill POS';
  let currency = 'USD';

  if (organizationId) {
    const { data: ownerRow } = await admin
      .from('organization_members')
      .select('organization_id')
      .eq('organization_id', organizationId)
      .eq('user_id', user.id)
      .eq('status', 'active')
      .maybeSingle();
    if (!ownerRow) return json({ error: 'Forbidden: organization access required.' }, 403);

    const [{ data: org }, { data: orgBranches }] = await Promise.all([
      admin.from('organizations').select('name, plan, license_status').eq('id', organizationId).maybeSingle(),
      admin.from('restaurants').select('id, name, currency').eq('organization_id', organizationId),
    ]);
    workspaceName = org?.name ?? 'Group HQ';
    allowedBranchIds = (orgBranches ?? []).map((b) => b.id as string);
    currency = (orgBranches?.[0]?.currency as string) ?? 'USD';
    if (!AI_FREE_LAUNCH_MODE && org?.plan === 'starter') {
      return json({ error: 'SomBill AI requires Growth or Enterprise plan.', upgradeRequired: true }, 402);
    }
  } else if (restaurantId) {
    const [{ data: mem }, { data: rest }] = await Promise.all([
      admin
        .from('restaurant_members')
        .select('role, status')
        .eq('restaurant_id', restaurantId)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle(),
      admin.from('restaurants').select('id, name, currency, organization_id').eq('id', restaurantId).maybeSingle(),
    ]);

    let authorized = Boolean(mem);
    if (!authorized && rest?.organization_id) {
      const { data: ownerRow } = await admin
        .from('organization_members')
        .select('id')
        .eq('organization_id', rest.organization_id)
        .eq('user_id', user.id)
        .eq('status', 'active')
        .maybeSingle();
      authorized = Boolean(ownerRow);
    }
    if (!authorized || !rest) return json({ error: 'Forbidden: restaurant access required.' }, 403);
    allowedBranchIds = [rest.id as string];
    workspaceName = rest.name as string;
    currency = (rest.currency as string) || 'USD';
  } else {
    return json({ error: 'restaurantId or organizationId is required.' }, 400);
  }

  // Helper to fetch live analytics snapshot for allowedBranchIds
  async function loadLiveSnapshot(days = 7) {
    if (!allowedBranchIds.length) {
      return {
        workspaceName,
        currency,
        branchCount: 0,
        todaySales: 0,
        periodSales: 0,
        ordersCount: 0,
        cancelledCount: 0,
        refundsTotal: 0,
        discountsTotal: 0,
        paymentsByMethod: {} as Record<string, number>,
        topProducts: [] as Array<{ name: string; qty: number; revenue: number }>,
        lowStock: [] as Array<{ name: string; stock: number; reorder: number }>,
        openShifts: 0,
        expensesTotal: 0,
      };
    }

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
    const since = new Date(now.getTime() - days * 86400_000).toISOString();

    const [ordersRes, paymentsRes, itemsRes, invRes, shiftsRes, expRes] = await Promise.all([
      admin
        .from('orders')
        .select('id, order_number, status, total, discount_amount, amount_refunded, created_at')
        .in('restaurant_id', allowedBranchIds)
        .gte('created_at', since)
        .limit(1000),
      admin
        .from('payments')
        .select('method, kind, amount, status, created_at')
        .in('restaurant_id', allowedBranchIds)
        .gte('created_at', since)
        .limit(1000),
      admin
        .from('order_items')
        .select('product_name, quantity, line_total, is_voided, void_reason, created_at')
        .in('restaurant_id', allowedBranchIds)
        .gte('created_at', since)
        .limit(1500),
      admin
        .from('inventory_items')
        .select('name, current_stock, reorder_level')
        .in('restaurant_id', allowedBranchIds)
        .is('archived_at', null)
        .limit(300),
      admin
        .from('cashier_shifts')
        .select('id, status, cash_difference, opening_cash, expected_cash, counted_cash')
        .in('restaurant_id', allowedBranchIds)
        .gte('opened_at', since)
        .limit(100),
      admin
        .from('expenses')
        .select('amount, category')
        .in('restaurant_id', allowedBranchIds)
        .gte('expense_date', since.slice(0, 10))
        .limit(300),
    ]);

    const orders = ordersRes.data ?? [];
    const payments = paymentsRes.data ?? [];
    const items = itemsRes.data ?? [];
    const inv = invRes.data ?? [];
    const shifts = shiftsRes.data ?? [];
    const expenses = expRes.data ?? [];

    let todaySales = 0;
    let periodSales = 0;
    let cancelledCount = 0;
    let discountsTotal = 0;
    let refundsTotal = 0;

    for (const o of orders) {
      if (o.status === 'cancelled') {
        cancelledCount++;
        continue;
      }
      const tot = Number(o.total) || 0;
      periodSales += tot;
      discountsTotal += Number(o.discount_amount) || 0;
      refundsTotal += Number(o.amount_refunded) || 0;
      if (String(o.created_at) >= todayStart) todaySales += tot;
    }

    const paymentsByMethod: Record<string, number> = {};
    for (const p of payments) {
      if (p.status !== 'succeeded') continue;
      const m = String(p.method || 'other');
      const amt = Number(p.amount) || 0;
      if (p.kind === 'refund') {
        refundsTotal = Math.max(refundsTotal, amt);
      } else {
        paymentsByMethod[m] = (paymentsByMethod[m] ?? 0) + amt;
      }
    }

    const prodMap = new Map<string, { name: string; qty: number; revenue: number }>();
    let voidedItemsCount = 0;
    let voidedItemsValue = 0;
    for (const it of items) {
      if (it.is_voided) {
        voidedItemsCount++;
        voidedItemsValue += Number(it.line_total) || 0;
        continue;
      }
      const name = String(it.product_name || 'Item');
      const prev = prodMap.get(name) ?? { name, qty: 0, revenue: 0 };
      prev.qty += Number(it.quantity) || 0;
      prev.revenue += Number(it.line_total) || 0;
      prodMap.set(name, prev);
    }
    const topProducts = [...prodMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 8);
    const lowStock = inv
      .filter((x) => Number(x.current_stock) <= Number(x.reorder_level))
      .slice(0, 10)
      .map((x) => ({
        name: String(x.name),
        stock: Number(x.current_stock),
        reorder: Number(x.reorder_level),
      }));

    const openShifts = shifts.filter((s) => s.status === 'open').length;
    const shiftVariances = shifts
      .filter((s) => s.status === 'closed' && Math.abs(Number(s.cash_difference) || 0) > 0.5)
      .map((s) => Number(s.cash_difference));
    const expensesTotal = expenses.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

    return {
      workspaceName,
      currency,
      branchCount: allowedBranchIds.length,
      windowDays: days,
      todaySales: Number(todaySales.toFixed(2)),
      periodSales: Number(periodSales.toFixed(2)),
      ordersCount: orders.length,
      cancelledCount,
      voidedItemsCount,
      voidedItemsValue: Number(voidedItemsValue.toFixed(2)),
      refundsTotal: Number(refundsTotal.toFixed(2)),
      discountsTotal: Number(discountsTotal.toFixed(2)),
      paymentsByMethod,
      topProducts,
      lowStock,
      openShifts,
      shiftVariances,
      expensesTotal: Number(expensesTotal.toFixed(2)),
    };
  }

  try {
    // 1. SOMBILL AI COPILOT (Somali / English / Arabic)
    if (action === 'copilot') {
      const prompt = String(body.prompt ?? '').trim();
      const history = Array.isArray(body.history) ? (body.history as Array<{ role: string; text: string }>) : [];
      if (!prompt) return json({ error: 'Prompt is required.' }, 400);

      const snapshot = await loadLiveSnapshot(14);
      const historyText = history
        .slice(-6)
        .map((m) => `${m.role === 'user' ? 'User' : 'SomBill AI'}: ${m.text}`)
        .join('\n');

      const systemInstruction = [
        'You are SomBill AI Copilot — an elite hospitality POS business advisor built for Somaliland & East Africa restaurants and hotels.',
        'Always reply in the EXACT language the user writes in (Somali, English, or Arabic). If they write in Somali, respond in clear, natural Somali.',
        'Use ONLY the real live business numbers provided below. Never invent fake numbers. If a number is 0, say 0 clearly and offer a helpful tip.',
        'Keep answers crisp, actionable, bulleted, and under 220 words. Mention USD and approximate SLSH (1 USD ≈ 11,800 SLSH) when helpful.',
      ].join(' ');

      const fullPrompt = [
        `LIVE WORKSPACE DATA (${snapshot.workspaceName}, last ${snapshot.windowDays} days):`,
        JSON.stringify(snapshot, null, 2),
        historyText ? `\nRECENT CONVERSATION:\n${historyText}` : '',
        `\nUSER QUESTION:\n${prompt}`,
      ].join('\n');

      const reply = await callGemini(geminiKey, [{ text: fullPrompt }], { systemInstruction, temperature: 0.35 });
      return json({ ok: true, reply, planMode: AI_FREE_LAUNCH_MODE ? 'free_preview' : 'pro' });
    }

    // 2. AI MENU PHOTO SCANNER (Multimodal Gemini Vision)
    if (action === 'scan_menu') {
      const imageBase64 = String(body.imageBase64 ?? '').trim();
      const mimeType = String(body.mimeType ?? 'image/jpeg').trim();
      if (!imageBase64) return json({ error: 'Menu image is required.' }, 400);

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1]! : imageBase64;
      const prompt = [
        'Extract EVERY food and drink item from this restaurant menu image.',
        'Return strict JSON with this exact shape:',
        '{ "items": [ { "category": "Main Dishes", "name": "Bariis iyo Hilib", "price": 8.5, "description": "Optional short description" } ] }',
        'Rules:',
        '- price must be a positive number (convert currency symbols like $8.50 -> 8.5). If a price is unclear, use 0.',
        '- Group items under clean category names (e.g. Breakfast, Main Dishes, Grills, Fresh Juices, Hot Drinks, Desserts).',
        '- Do not invent items not visible in the image.',
      ].join('\n');

      const raw = await callGemini(
        geminiKey,
        [
          { text: prompt },
          { inlineData: { mimeType, data: cleanBase64 } },
        ],
        { jsonMode: true, temperature: 0.1 },
      );

      const parsed = extractJsonObject(raw) as { items?: Array<Record<string, unknown>> };
      const items = (Array.isArray(parsed?.items) ? parsed.items : [])
        .map((it) => ({
          category: String(it.category ?? 'General').trim() || 'General',
          name: String(it.name ?? '').trim(),
          price: Math.max(0, Number(it.price) || 0),
          description: String(it.description ?? '').trim(),
        }))
        .filter((it) => it.name.length >= 2);

      return json({ ok: true, items, planMode: AI_FREE_LAUNCH_MODE ? 'free_preview' : 'pro' });
    }

    // 3. AI ANTI-FRAUD GUARDIAN & NIGHTLY EXECUTIVE BRIEF
    if (action === 'fraud_brief') {
      const lang = String(body.lang ?? 'so');
      const snapshot = await loadLiveSnapshot(7);

      const prompt = [
        `Analyze this hospitality POS operational snapshot for "${snapshot.workspaceName}" and return strict JSON:`,
        JSON.stringify(snapshot, null, 2),
        'Return JSON with this exact schema:',
        '{',
        '  "riskScore": 0-100 integer (0 = completely clean, 100 = critical fraud risk),',
        '  "riskLevel": "low" | "medium" | "high",',
        '  "headline": "Short 1-sentence summary",',
        '  "anomalies": [ { "severity": "low"|"medium"|"high", "title": "...", "detail": "...", "action": "..." } ],',
        `  "executiveBrief": "A crisp 5-line WhatsApp-ready daily owner brief in ${lang === 'so' ? 'Somali (Af-Soomaali)' : 'English'} covering today sales (USD & SLSH), payment mix, top item, cash/risk status, and 1 profit tip."`,
        '}',
        'If there are 0 voids, 0 refunds, 0 cancelled orders, and 0 cash variances, set riskScore between 5 and 15, riskLevel "low", and anomalies [].',
      ].join('\n');

      const raw = await callGemini(geminiKey, [{ text: prompt }], { jsonMode: true, temperature: 0.2 });
      const parsed = extractJsonObject(raw) as Record<string, unknown>;
      return json({
        ok: true,
        riskScore: Math.max(0, Math.min(100, Number(parsed.riskScore) || 10)),
        riskLevel: parsed.riskLevel === 'high' || parsed.riskLevel === 'medium' ? parsed.riskLevel : 'low',
        headline: String(parsed.headline ?? 'Operations look healthy.'),
        anomalies: Array.isArray(parsed.anomalies) ? parsed.anomalies : [],
        executiveBrief: String(parsed.executiveBrief ?? ''),
        snapshot,
        planMode: AI_FREE_LAUNCH_MODE ? 'free_preview' : 'pro',
      });
    }

    // 4. AI SMART UPSELL FOR POS CART
    if (action === 'upsell') {
      const cartNames = Array.isArray(body.cartNames) ? (body.cartNames as string[]) : [];
      const candidates = Array.isArray(body.candidates)
        ? (body.candidates as Array<{ id: string; name: string; price: number; category?: string }>)
        : [];
      if (!cartNames.length || !candidates.length) {
        return json({ ok: true, suggestions: [] });
      }

      const prompt = [
        `Customer cart: ${cartNames.join(', ')}`,
        `Available add-on products: ${JSON.stringify(candidates.slice(0, 40))}`,
        'Pick the TOP 3 complementary add-ons (drinks, juices, sides, desserts) that pair best with the cart.',
        'Return strict JSON: { "suggestions": [ { "id": "product-id", "reason": "Short 3-5 word pitch" } ] }',
      ].join('\n');

      const raw = await callGemini(geminiKey, [{ text: prompt }], { jsonMode: true, temperature: 0.2 });
      const parsed = extractJsonObject(raw) as { suggestions?: Array<{ id: string; reason: string }> };
      const validIds = new Set(candidates.map((c) => c.id));
      const suggestions = (parsed.suggestions ?? [])
        .filter((s) => validIds.has(s.id))
        .slice(0, 3);
      return json({ ok: true, suggestions });
    }

    return json({ error: `Unknown AI action: ${action}` }, 400);
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : String(err) }, 500);
  }
});
