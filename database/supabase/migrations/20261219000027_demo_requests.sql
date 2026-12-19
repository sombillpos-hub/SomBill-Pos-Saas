create table if not exists public.demo_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null default ('SB-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  full_name text not null,
  email text,
  business_name text not null,
  business_type text not null default 'Restaurant & Dining',
  city text not null default 'Hargeisa',
  phone text not null,
  preferred_plan text not null default 'Professional ($25/mo)',
  branches_scale text not null default '1 Branch · 1–2 Terminals',
  notes text,
  status text not null default 'new' check (status in ('new', 'contacted', 'approved', 'rejected')),
  admin_notes text,
  last_emailed_at timestamptz,
  emailed_count integer not null default 0,
  created_user_id uuid references auth.users(id) on delete set null,
  created_restaurant_id uuid references public.restaurants(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_demo_requests_status_created
  on public.demo_requests (status, created_at desc);

alter table public.demo_requests enable row level security;

grant insert on public.demo_requests to anon, authenticated;
grant select, update, delete on public.demo_requests to authenticated;

drop policy if exists sb_demo_requests_insert on public.demo_requests;
create policy sb_demo_requests_insert on public.demo_requests
  for insert to anon, authenticated
  with check (
    char_length(trim(full_name)) >= 2
    and char_length(trim(business_name)) >= 2
    and char_length(trim(phone)) >= 6
  );

drop policy if exists sb_demo_requests_select_owner on public.demo_requests;
create policy sb_demo_requests_select_owner on public.demo_requests
  for select to authenticated
  using (
    exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid()) and om.role = 'owner'
    )
  );

drop policy if exists sb_demo_requests_update_owner on public.demo_requests;
create policy sb_demo_requests_update_owner on public.demo_requests
  for update to authenticated
  using (
    exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid()) and om.role = 'owner'
    )
  )
  with check (
    exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid()) and om.role = 'owner'
    )
  );

drop policy if exists sb_demo_requests_delete_owner on public.demo_requests;
create policy sb_demo_requests_delete_owner on public.demo_requests
  for delete to authenticated
  using (
    exists (
      select 1 from public.organization_members om
      where om.user_id = (select auth.uid()) and om.role = 'owner'
    )
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'demo_requests'
  ) then
    alter publication supabase_realtime add table public.demo_requests;
  end if;
end $$;
