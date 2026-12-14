-- Audit logging for cash_movements + rounded variance in close_cashier_shift

create or replace function public.add_cash_movement(p_shift uuid, p_type text, p_amount numeric, p_reason text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s public.cashier_shifts;
  v uuid;
  v_expected numeric;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  select * into s from public.cashier_shifts where id = p_shift for update;
  if not found then raise exception 'Shift not found' using errcode = 'P0002'; end if;
  if s.cashier_id <> auth.uid() and not public.is_manager(s.restaurant_id) then
    raise exception 'Not your shift' using errcode = '42501';
  end if;
  if s.status <> 'open' then raise exception 'This shift is closed' using errcode = '23514'; end if;
  if p_type not in ('pay_in', 'pay_out', 'drop') then raise exception 'Invalid movement type' using errcode = '22023'; end if;
  if p_amount is null or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Invalid amount' using errcode = '23514';
  end if;
  if length(v_reason) < 3 then
    raise exception 'Give a reason for the cash movement' using errcode = '23514';
  end if;
  if p_type <> 'pay_in' then
    v_expected := (public.cashier_shift_summary(p_shift) ->> 'expected_cash')::numeric;
    if p_amount > v_expected + 0.001 then
      raise exception 'Only % cash is expected in the drawer', v_expected using errcode = '23514';
    end if;
  end if;
  insert into public.cash_movements (restaurant_id, shift_id, movement_type, amount, reason)
  values (s.restaurant_id, p_shift, p_type, p_amount, v_reason)
  returning id into v;

  perform public.write_audit(
    s.restaurant_id,
    'cash_movement',
    'cash_movements',
    v,
    null,
    jsonb_build_object('shift_id', p_shift, 'movement_type', p_type, 'amount', p_amount),
    v_reason
  );

  return v;
end $$;

create or replace function public.close_cashier_shift(p_shift uuid, p_counted_cash numeric, p_notes text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  s public.cashier_shifts;
  v_sum jsonb;
  v_expected numeric;
  v_diff numeric;
  v_prev text := coalesce(current_setting('sombill.internal', true), '');
begin
  select * into s from public.cashier_shifts where id = p_shift for update;
  if not found then raise exception 'Shift not found' using errcode = 'P0002'; end if;
  if s.cashier_id <> auth.uid() and not public.is_manager(s.restaurant_id) then
    raise exception 'Not your shift' using errcode = '42501';
  end if;
  if s.status <> 'open' then raise exception 'This shift is already closed' using errcode = '23514'; end if;
  if p_counted_cash is null or p_counted_cash < 0 or p_counted_cash <> round(p_counted_cash, 2) then
    raise exception 'Enter the counted cash' using errcode = '23514';
  end if;
  v_sum := public.cashier_shift_summary(p_shift);
  v_expected := round((v_sum ->> 'expected_cash')::numeric, 2);
  v_diff := round(p_counted_cash - v_expected, 2);
  if v_diff <> 0 and (p_notes is null or length(trim(p_notes)) < 3) then
    raise exception 'Explain the cash difference of % in the closing notes', v_diff using errcode = '23514';
  end if;
  perform set_config('sombill.internal', 'on', true);
  update public.cashier_shifts
     set status = 'closed',
         closed_at = now(),
         closed_by = auth.uid(),
         expected_cash = v_expected,
         counted_cash = p_counted_cash,
         cash_difference = v_diff,
         closing_notes = nullif(trim(coalesce(p_notes, '')), ''),
         summary = v_sum
   where id = p_shift;
  perform set_config('sombill.internal', v_prev, true);
  perform public.write_audit(
    s.restaurant_id,
    'shift_close',
    'cashier_shifts',
    s.id,
    null,
    jsonb_build_object('expected_cash', v_expected, 'counted_cash', p_counted_cash, 'difference', v_diff),
    p_notes
  );
  return v_sum || jsonb_build_object('counted_cash', p_counted_cash, 'difference', v_diff);
end $$;
