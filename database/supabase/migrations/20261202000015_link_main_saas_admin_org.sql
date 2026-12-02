-- =====================================================================
-- SomBill – Provision Main SaaS Admin Organization & Link Super Admin
-- Migration: 20261202000015_link_main_saas_admin_org.sql
-- Additive & idempotent.
-- Ensures mainadminsaas@gmail.com is an active owner in public.organization_members
-- so logging in routes directly to /dashboard/super-admin (never SetupRestaurantPage).
-- =====================================================================

do $$
declare
  v_admin_id uuid;
  v_org_id uuid;
begin
  -- 1. Find the main SaaS admin user in auth.users
  select id into v_admin_id
    from auth.users
   where lower(email) = 'mainadminsaas@gmail.com'
   limit 1;

  if v_admin_id is null then
    return;
  end if;

  -- 2. Ensure profile row exists for the main SaaS admin
  insert into public.profiles (id, email, full_name)
  values (v_admin_id, 'mainadminsaas@gmail.com', 'SomBill SaaS Admin')
  on conflict (id) do update
    set email = coalesce(public.profiles.email, excluded.email),
        full_name = coalesce(nullif(public.profiles.full_name, ''), excluded.full_name);

  -- 3. Reuse existing organization or create the SomBill SaaS HQ organization
  select id into v_org_id
    from public.organizations
   order by created_at asc
   limit 1;

  if v_org_id is null then
    insert into public.organizations (name, plan, max_branches, max_staff, license_status, settings)
    values (
      'SomBill SaaS HQ',
      'enterprise',
      100,
      1000,
      'active',
      '{"reporting_currency":"USD","fx_rates":{"SLS":11800,"SOS":26000}}'::jsonb
    )
    returning id into v_org_id;
  end if;

  -- 4. Link mainadminsaas@gmail.com as active owner of the SaaS HQ organization
  if not exists (
    select 1 from public.organization_members
     where organization_id = v_org_id
       and user_id = v_admin_id
  ) then
    insert into public.organization_members (organization_id, user_id, role, status)
    values (v_org_id, v_admin_id, 'owner', 'active');
  else
    update public.organization_members
       set role = 'owner',
           status = 'active'
     where organization_id = v_org_id
       and user_id = v_admin_id;
  end if;

  -- 5. Link any unowned restaurants to this SaaS HQ organization so they appear in Fleet
  update public.restaurants
     set organization_id = v_org_id
   where organization_id is null;
end $$;
