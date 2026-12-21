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

  if (action === 'create_multi_branch_group') {
    const groupName = String(body.groupName ?? '').trim();
    const planRaw = String(body.plan ?? 'growth').toLowerCase();
    const plan = planRaw === 'starter' || planRaw === 'enterprise' ? planRaw : 'growth';
    const maxBranches = Math.max(1, Math.min(200, Number(body.maxBranches) || 10));
    const maxStaff = Math.max(10, Math.min(2000, Number(body.maxStaff) || 150));
    const currency = String(body.currency ?? 'USD').trim().toUpperCase().slice(0, 3) || 'USD';
    const timezone = String(body.timezone ?? 'Africa/Mogadishu').trim() || 'Africa/Mogadishu';

    const owner = (body.owner ?? {}) as Record<string, unknown>;
    const ownerName = String(owner.fullName ?? '').trim();
    const ownerEmail = String(owner.email ?? '').trim().toLowerCase();
    const ownerPassword = String(owner.password ?? '');
    const ownerPhone = String(owner.phone ?? '').trim() || null;

    const rawBranches = Array.isArray(body.branches) ? (body.branches as Array<Record<string, unknown>>) : [];

    if (groupName.length < 2) return json({ error: 'Business group name must be at least 2 characters.' }, 400);
    if (ownerName.length < 2) return json({ error: 'Group owner full name is required.' }, 400);
    if (!ownerEmail || !ownerEmail.includes('@')) return json({ error: 'Valid group owner email is required.' }, 400);
    if (ownerPassword.length < 8) return json({ error: 'Group owner password must be at least 8 characters.' }, 400);
    if (rawBranches.length < 1) return json({ error: 'Add at least 1 branch.' }, 400);

    for (let i = 0; i < rawBranches.length; i++) {
      const br = rawBranches[i]!;
      const bName = String(br.name ?? '').trim();
      const mName = String(br.managerName ?? '').trim();
      const mEmail = String(br.managerEmail ?? '').trim().toLowerCase();
      const mPass = String(br.managerPassword ?? '');
      if (bName.length < 2) return json({ error: `Branch #${i + 1}: name must be at least 2 characters.` }, 400);
      if (mEmail || mName) {
        if (mName.length < 2) return json({ error: `Branch "${bName}": manager name is required.` }, 400);
        if (!mEmail || !mEmail.includes('@')) return json({ error: `Branch "${bName}": valid manager email is required.` }, 400);
        if (mPass.length < 8) return json({ error: `Branch "${bName}": manager password must be at least 8 characters.` }, 400);
      }
    }

    // 1. Create Group Owner auth user + profile
    const { data: createdOwner, error: ownerErr } = await admin.auth.admin.createUser({
      email: ownerEmail,
      password: ownerPassword,
      email_confirm: true,
      user_metadata: { full_name: ownerName, phone: ownerPhone },
    });
    if (ownerErr || !createdOwner.user) {
      return json({ error: `Owner account error: ${ownerErr?.message || 'Failed to create owner.'}` }, 400);
    }
    const newOwnerId = createdOwner.user.id;
    await admin.from('profiles').upsert(
      { id: newOwnerId, full_name: ownerName, email: ownerEmail, phone: ownerPhone },
      { onConflict: 'id' },
    );

    // 2. Create isolated Organization
    const { data: newOrg, error: orgErr } = await admin
      .from('organizations')
      .insert({
        name: groupName,
        plan,
        max_branches: Math.max(maxBranches, rawBranches.length),
        max_staff: maxStaff,
        license_status: 'active',
        settings: { reporting_currency: currency, fx_rates: { SLS: 11800, SOS: 26000 } },
      })
      .select('id, name, plan, max_branches')
      .single();
    if (orgErr || !newOrg) {
      return json({ error: `Organization error: ${orgErr?.message || 'Failed to create business group.'}` }, 500);
    }

    const { error: orgMemErr } = await admin.from('organization_members').insert({
      organization_id: newOrg.id,
      user_id: newOwnerId,
      role: 'owner',
      status: 'active',
    });
    if (orgMemErr) {
      return json({ error: `Owner membership error: ${orgMemErr.message}` }, 500);
    }

    // 3. Create each branch + optional dedicated Branch Manager
    const createdBranches: Array<{
      id: string;
      name: string;
      address: string | null;
      managerName: string | null;
      managerEmail: string | null;
      managerPassword: string | null;
      warning?: string;
    }> = [];

    for (const br of rawBranches) {
      const bName = String(br.name ?? '').trim();
      const bAddress = String(br.address ?? '').trim() || null;
      const bPhone = String(br.phone ?? '').trim() || null;
      const mName = String(br.managerName ?? '').trim();
      const mEmail = String(br.managerEmail ?? '').trim().toLowerCase();
      const mPass = String(br.managerPassword ?? '');

      const { data: rest, error: restErr } = await admin
        .from('restaurants')
        .insert({
          name: bName,
          address: bAddress,
          phone: bPhone,
          email: mEmail || ownerEmail,
          currency,
          timezone,
          tax_rate: 0,
          organization_id: newOrg.id,
        })
        .select('id, name')
        .single();

      if (restErr || !rest) {
        createdBranches.push({
          id: '',
          name: bName,
          address: bAddress,
          managerName: null,
          managerEmail: null,
          managerPassword: null,
          warning: restErr?.message || 'Failed to create branch',
        });
        continue;
      }

      if (mEmail) {
        const { data: mgrUser, error: mgrErr } = await admin.auth.admin.createUser({
          email: mEmail,
          password: mPass,
          email_confirm: true,
          user_metadata: { full_name: mName, phone: bPhone },
        });
        if (mgrErr || !mgrUser.user) {
          createdBranches.push({
            id: rest.id,
            name: rest.name,
            address: bAddress,
            managerName: mName,
            managerEmail: mEmail,
            managerPassword: null,
            warning: `Branch created, but manager failed: ${mgrErr?.message || 'unknown error'}`,
          });
          continue;
        }
        await admin.from('profiles').upsert(
          { id: mgrUser.user.id, full_name: mName, email: mEmail, phone: bPhone },
          { onConflict: 'id' },
        );
        await admin.from('restaurant_members').insert({
          restaurant_id: rest.id,
          user_id: mgrUser.user.id,
          role: 'manager',
          status: 'active',
        });
        createdBranches.push({
          id: rest.id,
          name: rest.name,
          address: bAddress,
          managerName: mName,
          managerEmail: mEmail,
          managerPassword: mPass,
        });
      } else {
        createdBranches.push({
          id: rest.id,
          name: rest.name,
          address: bAddress,
          managerName: null,
          managerEmail: null,
          managerPassword: null,
        });
      }
    }

    return json({
      ok: true,
      organization: newOrg,
      owner: { fullName: ownerName, email: ownerEmail, password: ownerPassword },
      branches: createdBranches,
    });
  }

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
