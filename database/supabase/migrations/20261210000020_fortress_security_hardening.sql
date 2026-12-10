-- Fortress Security Hardening:
-- 1. Revoke PUBLIC/anon EXECUTE on remaining internal trigger/helper functions & lock future default privileges.
-- 2. Lock down default table privileges for anon (only explicit QR menu SELECT on categories, products, restaurant_tables).
-- 3. Add DB-level rate-limiting & tighter bounds on public QR RPCs (place_qr_table_order & call_table_waiter)
--    to block automated browser console / script flooding.

-- ---- 1. Lock internal trigger/helper functions & default function privileges -------------------------------
REVOKE EXECUTE ON FUNCTION public.cashier_shifts_guard() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.immutable_row() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.orders_discount_guard() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.refunds_guard() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.storage_restaurant_id(text) FROM PUBLIC, anon;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;

-- ---- 2. Harden public QR ordering RPC (anti-spam rate limit + tighter input bounds) -------------------------
CREATE OR REPLACE FUNCTION public.place_qr_table_order(
  p_table_id uuid,
  p_items jsonb,
  p_guest_name text DEFAULT NULL,
  p_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.restaurant_tables;
  o public.orders;
  e jsonb;
  p public.products;
  v_qty numeric;
  v_note text;
  v_summary text;
  v_item_lines text[] := '{}';
  v_appended boolean := false;
  v_guest text := left(coalesce(nullif(trim(coalesce(p_guest_name, '')), ''), ''), 80);
BEGIN
  IF p_table_id IS NULL THEN
    RAISE EXCEPTION 'Table is required' USING errcode = '22023';
  END IF;

  SELECT * INTO t
    FROM public.restaurant_tables
   WHERE id = p_table_id AND archived_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Table not found or inactive' USING errcode = 'P0002';
  END IF;

  -- Anti-spam rate limit: max 1 QR order submission per table every 10 seconds
  IF EXISTS (
    SELECT 1
      FROM public.notifications n
     WHERE n.table_id = t.id
       AND n.type = 'qr_order'
       AND n.created_at > now() - interval '10 seconds'
  ) THEN
    RAISE EXCEPTION 'RATE_LIMIT: Please wait a few seconds before sending another order.' USING errcode = 'P0001';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Add at least one item' USING errcode = '23514';
  END IF;

  IF jsonb_array_length(p_items) > 40 THEN
    RAISE EXCEPTION 'Too many items in one QR order (max 40)' USING errcode = '23514';
  END IF;

  IF length(coalesce(p_notes, '')) > 500 THEN
    RAISE EXCEPTION 'Order notes are limited to 500 characters' USING errcode = '23514';
  END IF;

  FOR e IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    BEGIN
      v_qty := (e->>'quantity')::numeric;
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'Invalid quantity' USING errcode = '22023';
    END;

    IF v_qty IS NULL OR v_qty <= 0 OR v_qty > 50 OR v_qty <> trunc(v_qty) THEN
      RAISE EXCEPTION 'Quantities must be whole numbers between 1 and 50' USING errcode = '23514';
    END IF;

    SELECT * INTO p
      FROM public.products
     WHERE id = (e->>'product_id')::uuid
       AND restaurant_id = t.restaurant_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found on this menu' USING errcode = '23503';
    END IF;

    IF p.archived_at IS NOT NULL OR NOT p.is_available THEN
      RAISE EXCEPTION 'PRODUCT_UNAVAILABLE: "%" is not available', p.name USING errcode = '23514';
    END IF;

    v_item_lines := array_append(v_item_lines, format('%s× %s', v_qty::int, p.name));
  END LOOP;

  v_note := trim(concat_ws(' · ',
    CASE WHEN v_guest <> '' THEN 'Guest: ' || v_guest END,
    nullif(trim(coalesce(p_notes, '')), '')
  ));
  IF v_note = '' THEN
    v_note := format('QR Self-Order · Table #%s', t.table_number);
  ELSE
    v_note := format('QR Self-Order · %s', v_note);
  END IF;

  IF NOT public.restaurant_flag(t.restaurant_id, 'tables', 'allow_multiple_orders', false) THEN
    SELECT * INTO o
      FROM public.orders
     WHERE table_id = t.id
       AND restaurant_id = t.restaurant_id
       AND status NOT IN ('completed', 'cancelled')
     ORDER BY created_at DESC
     LIMIT 1
     FOR UPDATE;

    IF FOUND THEN
      IF o.bill_requested_at IS NOT NULL OR (o.amount_paid - o.amount_refunded) > 0 THEN
        RAISE EXCEPTION 'This table already has a bill in progress. Please call a waiter to add more items.' USING errcode = '23514';
      END IF;
      v_appended := true;
    END IF;
  END IF;

  IF NOT v_appended THEN
    INSERT INTO public.orders (
      restaurant_id, table_id, waiter_id, order_type, notes, guest_count
    ) VALUES (
      t.restaurant_id, t.id, NULL, 'dine_in', v_note, 1
    )
    RETURNING * INTO o;
  END IF;

  INSERT INTO public.order_items (
    restaurant_id, order_id, product_id, product_name, quantity, unit_price, notes
  )
  SELECT
    t.restaurant_id,
    o.id,
    (el->>'product_id')::uuid,
    '',
    (el->>'quantity')::numeric,
    0,
    left(nullif(trim(coalesce(el->>'notes', '')), ''), 200)
  FROM jsonb_array_elements(p_items) el;

  SELECT * INTO o FROM public.orders WHERE id = o.id;

  v_summary := left(
    concat_ws(' · ',
      CASE WHEN v_guest <> '' THEN 'Guest: ' || v_guest END,
      array_to_string(v_item_lines, ', ')
    ),
    240
  );

  PERFORM public.notify_roles(
    t.restaurant_id,
    ARRAY['waiter', 'manager']::public.app_role[],
    'qr_order',
    CASE WHEN v_appended
      THEN format('Added QR Items · Order #%s · Table #%s', o.order_number, t.table_number)
      ELSE format('New QR Order #%s · Table #%s', o.order_number, t.table_number)
    END,
    v_summary,
    o.id,
    t.id
  );

  RETURN jsonb_build_object(
    'order_id', o.id,
    'order_number', o.order_number,
    'total', o.total,
    'status', o.status,
    'appended', v_appended
  );
END;
$$;

-- ---- 3. Harden public Waiter Call RPC (30-second anti-spam rate limit) --------------------------------------
CREATE OR REPLACE FUNCTION public.call_table_waiter(
  p_table_id uuid,
  p_reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  t public.restaurant_tables;
  v_order_id uuid;
  v_body text;
BEGIN
  IF p_table_id IS NULL THEN
    RAISE EXCEPTION 'Table is required' USING errcode = '22023';
  END IF;

  SELECT * INTO t
    FROM public.restaurant_tables
   WHERE id = p_table_id AND archived_at IS NULL
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Table not found or inactive' USING errcode = 'P0002';
  END IF;

  -- Anti-spam rate limit: max 1 waiter call per table every 30 seconds
  IF EXISTS (
    SELECT 1
      FROM public.notifications n
     WHERE n.table_id = t.id
       AND n.type = 'waiter_call'
       AND n.created_at > now() - interval '30 seconds'
  ) THEN
    RAISE EXCEPTION 'RATE_LIMIT: A waiter was already notified for this table. Please wait a moment.' USING errcode = 'P0001';
  END IF;

  SELECT id INTO v_order_id
    FROM public.orders
   WHERE table_id = t.id
     AND restaurant_id = t.restaurant_id
     AND status NOT IN ('completed', 'cancelled')
   ORDER BY created_at DESC
   LIMIT 1;

  v_body := coalesce(
    nullif(trim(coalesce(p_reason, '')), ''),
    format('Guest at Table #%s (%s) requested a waiter.', t.table_number, coalesce(t.section, 'Dining Floor'))
  );

  PERFORM public.notify_roles(
    t.restaurant_id,
    ARRAY['waiter', 'manager']::public.app_role[],
    'waiter_call',
    format('Table #%s needs a waiter', t.table_number),
    left(v_body, 240),
    v_order_id,
    t.id
  );

  RETURN jsonb_build_object('ok', true, 'table_number', t.table_number);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.place_qr_table_order(uuid, jsonb, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.place_qr_table_order(uuid, jsonb, text, text) TO anon, authenticated;

REVOKE EXECUTE ON FUNCTION public.call_table_waiter(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.call_table_waiter(uuid, text) TO anon, authenticated;
