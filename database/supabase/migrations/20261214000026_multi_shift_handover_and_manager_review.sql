-- Multi-cashier daily shift sessions (Morning / Evening / Night),
-- branch-wide handover visibility, and manager shift verification sign-off.

alter table public.cashier_shifts
  add column if not exists shift_label text,
  add column if not exists manager_verified_at timestamptz,
  add column if not exists manager_verified_by uuid references auth.users(id) on delete set null,
  add column if not exists manager_note text;

-- Update open_cashier_shift with optional p_shift_label (backwards-compatible with 3 args)
create or replace function public.open_cashier_shift(
  p_restaurant uuid,
  p_opening_cash numeric,
  p_notes text default null,
  p_shift_label text default null
)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v uuid;
  v_label text := nullif(trim(coalesce(p_shift_label, '')), '');
begin
  if not public.has_role(p_restaurant, array['cashier', 'manager']::public.app_role[]) then
    raise exception 'Only cashiers or managers can open a cash shift' using errcode = '42501';
  end if;
  if public.open_cashier_shift_id(p_restaurant, auth.uid()) is not null then
    raise exception 'You already have an open shift' using errcode = '23505';
  end if;
  if p_opening_cash is null or p_opening_cash < 0 or p_opening_cash <> round(p_opening_cash, 2) then
    raise exception 'Enter a valid opening cash amount' using errcode = '23514';
  end if;

  insert into public.cashier_shifts (restaurant_id, cashier_id, opening_cash, opening_notes, shift_label)
  values (
    p_restaurant,
    auth.uid(),
    p_opening_cash,
    nullif(trim(coalesce(p_notes, '')), ''),
    v_label
  )
  returning id into v;

  perform public.write_audit(
    p_restaurant,
    'shift_open',
    'cashier_shifts',
    v,
    null,
    jsonb_build_object('opening_cash', p_opening_cash, 'shift_label', v_label),
    p_notes
  );
  return v;
end $$;

-- Manager sign-off / verification on a closed cashier shift
create or replace function public.verify_cashier_shift(p_shift uuid, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.cashier_shifts;
  v_prev text := coalesce(current_setting('sombill.internal', true), '');
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  select * into s from public.cashier_shifts where id = p_shift for update;
  if not found then raise exception 'Shift not found' using errcode = 'P0002'; end if;
  if not public.is_manager(s.restaurant_id) then
    raise exception 'Only managers can verify cashier shifts' using errcode = '42501';
  end if;
  if s.status <> 'closed' then
    raise exception 'Close the shift before verifying it' using errcode = '23514';
  end if;

  perform set_config('sombill.internal', 'on', true);
  update public.cashier_shifts
     set manager_verified_at = now(),
         manager_verified_by = auth.uid(),
         manager_note = coalesce(v_note, manager_note)
   where id = p_shift;
  perform set_config('sombill.internal', v_prev, true);

  perform public.write_audit(
    s.restaurant_id,
    'shift_verify',
    'cashier_shifts',
    s.id,
    null,
    jsonb_build_object(
      'cashier_id', s.cashier_id,
      'expected_cash', s.expected_cash,
      'counted_cash', s.counted_cash,
      'difference', s.cash_difference
    ),
    v_note
  );

  return jsonb_build_object('ok', true, 'verified_at', now());
end $$;

revoke execute on function public.open_cashier_shift(uuid, numeric, text, text) from public, anon;
grant execute on function public.open_cashier_shift(uuid, numeric, text, text) to authenticated;

revoke execute on function public.verify_cashier_shift(uuid, text) from public, anon;
grant execute on function public.verify_cashier_shift(uuid, text) to authenticated;
