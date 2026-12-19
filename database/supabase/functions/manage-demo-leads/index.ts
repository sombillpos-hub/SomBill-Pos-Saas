import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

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

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function sendResendEmail(to: string, subject: string, textBody: string, businessName?: string) {
  const apiKey = Deno.env.get('RESEND_API_KEY')?.trim();
  if (!apiKey) {
    return {
      sent: false,
      needsConfig: true,
      error: 'RESEND_API_KEY is not configured in Supabase Edge Function secrets yet.',
    };
  }
  const from = Deno.env.get('EMAIL_FROM')?.trim() || 'SomBill POS <onboarding@resend.dev>';
  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;box-shadow:0 8px 30px rgba(15,23,42,0.06);">
      <div style="height:5px;background:linear-gradient(90deg,#dc2626,#f97316,#fbbf24);"></div>
      <div style="padding:24px 28px;border-bottom:1px solid #f1f5f9;">
        <div style="font-size:11px;font-weight:800;letter-spacing:0.12em;text-transform:uppercase;color:#ea580c;">SomBill Hospitality OS</div>
        <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;color:#0f172a;">${escapeHtml(subject)}</h1>
        ${businessName ? `<p style="margin:4px 0 0;font-size:13px;color:#64748b;">Prepared for <strong>${escapeHtml(businessName)}</strong></p>` : ''}
      </div>
      <div style="padding:24px 28px;font-size:14px;line-height:1.65;color:#334155;white-space:pre-line;">${escapeHtml(textBody)}</div>
      <div style="padding:16px 28px;background:#f8fafc;border-top:1px solid #f1f5f9;font-size:12px;color:#64748b;">
        SomBill POS · Hargeisa, Somaliland · WhatsApp: <strong style="color:#0f172a;">+252 63 8486667</strong> · <a href="https://www.sombill.com" style="color:#ea580c;text-decoration:none;font-weight:700;">sombill.com</a>
      </div>
    </div>
  </body>
</html>`;

  const resp = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject,
      text: textBody,
      html,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text();
    return { sent: false, needsConfig: false, error: `Email provider error (${resp.status}): ${errText}` };
  }
  const data = await resp.json();
  return { sent: true, id: data.id ?? null };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;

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
  const { data: ownerRows } = await admin
    .from('organization_members')
    .select('organization_id, role')
    .eq('user_id', user.id)
    .eq('role', 'owner')
    .limit(1);

  if (!ownerRows || ownerRows.length === 0) {
    return json({ error: 'Forbidden: Super Admin (owner) permission required.' }, 403);
  }
  const ownerOrgId = ownerRows[0].organization_id as string;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return json({ error: 'Invalid JSON body' }, 400);
  }

  const action = String(body.action ?? '');
  const leadId = String(body.leadId ?? '');
  if (!leadId) return json({ error: 'leadId is required' }, 400);

  const { data: lead, error: leadErr } = await admin
    .from('demo_requests')
    .select('*')
    .eq('id', leadId)
    .single();
  if (leadErr || !lead) return json({ error: 'Demo request not found' }, 404);

  if (action === 'send_email') {
    const to = String(body.to ?? lead.email ?? '').trim();
    const subject = String(body.subject ?? '').trim();
    const message = String(body.message ?? '').trim();
    if (!to || !to.includes('@')) return json({ error: 'A valid recipient email address is required.' }, 400);
    if (!subject || !message) return json({ error: 'Subject and message are required.' }, 400);

    const res = await sendResendEmail(to, subject, message, lead.business_name);
    if (!res.sent) {
      return json(res, res.needsConfig ? 200 : 502);
    }

    await admin
      .from('demo_requests')
      .update({
        last_emailed_at: new Date().toISOString(),
        emailed_count: (Number(lead.emailed_count) || 0) + 1,
        status: lead.status === 'new' ? 'contacted' : lead.status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leadId);

    return json({ sent: true, id: res.id });
  }

  if (action === 'provision_account') {
    const email = String(body.email ?? lead.email ?? '').trim().toLowerCase();
    const password = String(body.password ?? '');
    const attachToOrg = Boolean(body.attachToOrg ?? false);
    const sendWelcomeEmail = Boolean(body.sendWelcomeEmail ?? true);

    if (!email || !email.includes('@')) return json({ error: 'Valid email is required.' }, 400);
    if (password.length < 8) return json({ error: 'Password must be at least 8 characters.' }, 400);

    const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: lead.full_name, phone: lead.phone },
    });
    if (createErr || !createdUser.user) {
      return json({ error: createErr?.message || 'Failed to create user account.' }, 400);
    }
    const newUserId = createdUser.user.id;

    await admin.from('profiles').upsert(
      {
        id: newUserId,
        full_name: lead.full_name,
        email,
        phone: lead.phone,
      },
      { onConflict: 'id' },
    );

    const { data: rest, error: restErr } = await admin
      .from('restaurants')
      .insert({
        name: lead.business_name,
        phone: lead.phone,
        email,
        address: lead.city,
        currency: 'USD',
        timezone: 'Africa/Mogadishu',
        organization_id: attachToOrg ? ownerOrgId : null,
      })
      .select('id, name')
      .single();

    if (restErr || !rest) {
      return json({ error: restErr?.message || 'Failed to create restaurant workspace.' }, 500);
    }

    const { error: memErr } = await admin.from('restaurant_members').insert({
      restaurant_id: rest.id,
      user_id: newUserId,
      role: 'manager',
      status: 'active',
    });
    if (memErr) {
      return json({ error: memErr.message }, 500);
    }

    await admin
      .from('demo_requests')
      .update({
        status: 'approved',
        email,
        created_user_id: newUserId,
        created_restaurant_id: rest.id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', leadId);

    let emailResult: { sent: boolean; needsConfig?: boolean; error?: string } = { sent: false };
    if (sendWelcomeEmail) {
      const welcomeMsg = [
        `Asc ${lead.full_name},`,
        '',
        `Ku soo dhawaaw SomBill POS! Koontadaada ganacsiga (${lead.business_name}) waa la xaqiijiyay waana la diyaariyay.`,
        '',
        'Xogtaada Login-ka:',
        `• Website / Login: https://www.sombill.com/login`,
        `• Email: ${email}`,
        `• Password: ${password}`,
        '',
        'Fadlan marka aad gasho kadib beddel password-kaaga qaybta My Profile. Haddii aad u baahato caawimo ama tababar degdeg ah, WhatsApp noogu soo dir +252 63 8486667.',
        '',
        'Mahadsanid,',
        'Kooxda SomBill Hospitality OS',
      ].join('\n');
      emailResult = await sendResendEmail(
        email,
        `Your SomBill POS Account is Ready — ${lead.business_name}`,
        welcomeMsg,
        lead.business_name,
      );
      if (emailResult.sent) {
        await admin
          .from('demo_requests')
          .update({
            last_emailed_at: new Date().toISOString(),
            emailed_count: (Number(lead.emailed_count) || 0) + 1,
          })
          .eq('id', leadId);
      }
    }

    return json({
      ok: true,
      userId: newUserId,
      restaurantId: rest.id,
      restaurantName: rest.name,
      emailResult,
    });
  }

  return json({ error: `Unknown action: ${action}` }, 400);
});
