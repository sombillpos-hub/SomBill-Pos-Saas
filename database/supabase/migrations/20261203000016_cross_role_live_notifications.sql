-- Cross-role real-time notifications & automatic triggers across Manager, Cashier, Waiter, Kitchen, and Super Admin HQ.

-- 1. RPC: allow any active branch member (or org owner) to send a live real-time notification to target roles.
CREATE OR REPLACE FUNCTION public.send_team_notification(
  p_restaurant uuid,
  p_roles public.app_role[],
  p_title text,
  p_body text DEFAULT NULL,
  p_type text DEFAULT 'team_alert',
  p_order uuid DEFAULT NULL,
  p_table uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_title text := trim(coalesce(p_title, ''));
  v_body text := nullif(trim(coalesce(p_body, '')), '');
  v_type text := coalesce(nullif(trim(p_type), ''), 'team_alert');
  v_n integer := 0;
  v_owner uuid;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'UNAUTHENTICATED' USING errcode = '42501';
  END IF;
  IF NOT (
    public.is_member(p_restaurant)
    OR EXISTS (
      SELECT 1
      FROM public.restaurants r
      JOIN public.organizations o ON o.id = r.organization_id
      WHERE r.id = p_restaurant AND o.owner_id = auth.uid()
    )
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING errcode = '42501';
  END IF;
  IF length(v_title) < 2 OR length(v_title) > 120 THEN
    RAISE EXCEPTION 'Title must be 2-120 characters' USING errcode = '22023';
  END IF;
  IF p_roles IS NULL OR array_length(p_roles, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one recipient role' USING errcode = '22023';
  END IF;

  INSERT INTO public.notifications (restaurant_id, user_id, type, title, body, order_id, table_id)
  SELECT p_restaurant, m.user_id, v_type, v_title, v_body, p_order, p_table
  FROM public.restaurant_members m
  WHERE m.restaurant_id = p_restaurant
    AND m.status = 'active'
    AND m.role = ANY(p_roles)
    AND m.user_id IS DISTINCT FROM auth.uid();

  GET DIAGNOSTICS v_n = ROW_COUNT;

  -- Also notify the organization owner (Super Admin) when managers are targeted and owner isn't already a branch member.
  IF 'manager'::public.app_role = ANY(p_roles) THEN
    SELECT o.owner_id INTO v_owner
    FROM public.restaurants r
    JOIN public.organizations o ON o.id = r.organization_id
    WHERE r.id = p_restaurant;

    IF v_owner IS NOT NULL
       AND v_owner IS DISTINCT FROM auth.uid()
       AND NOT EXISTS (
         SELECT 1 FROM public.restaurant_members m
         WHERE m.restaurant_id = p_restaurant AND m.user_id = v_owner AND m.status = 'active' AND m.role = ANY(p_roles)
       ) THEN
      INSERT INTO public.notifications (restaurant_id, user_id, type, title, body, order_id, table_id)
      VALUES (p_restaurant, v_owner, v_type, v_title, v_body, p_order, p_table);
      v_n := v_n + 1;
    END IF;
  END IF;

  RETURN v_n;
END;
$$;

GRANT EXECUTE ON FUNCTION public.send_team_notification(uuid, public.app_role[], text, text, text, uuid, uuid) TO authenticated;

-- 2. Enhance order insert trigger: notify kitchen, cashier, manager (and waiters for QR self-orders).
CREATE OR REPLACE FUNCTION public.orders_notify_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_table int;
  v_roles public.app_role[];
BEGIN
  SELECT table_number INTO v_table FROM public.restaurant_tables WHERE id = new.table_id;
  v_roles := ARRAY['kitchen', 'cashier', 'manager']::public.app_role[];
  IF new.waiter_id IS NULL AND new.table_id IS NOT NULL THEN
    v_roles := ARRAY['kitchen', 'cashier', 'manager', 'waiter']::public.app_role[];
  END IF;
  PERFORM public.notify_roles(
    new.restaurant_id,
    v_roles,
    'new_order',
    'New order #' || new.order_number || coalesce(' – Table ' || v_table, ''),
    null,
    new.id,
    new.table_id
  );
  RETURN null;
END;
$$;

-- 3. Enhance order update trigger: notify cashier & manager when bill is requested; notify manager on paid/cancelled.
CREATE OR REPLACE FUNCTION public.orders_notify_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_table int;
  v_label text;
BEGIN
  SELECT table_number INTO v_table FROM public.restaurant_tables WHERE id = new.table_id;
  v_label := 'Order #' || new.order_number || coalesce(' (Table ' || v_table || ')', '');

  IF new.bill_requested_at IS NOT NULL AND old.bill_requested_at IS NULL THEN
    PERFORM public.notify_roles(
      new.restaurant_id,
      ARRAY['cashier', 'manager']::public.app_role[],
      'bill_requested',
      'Bill requested – ' || v_label,
      null,
      new.id,
      new.table_id
    );
  END IF;

  IF new.waiter_id IS NOT NULL THEN
    IF new.status <> old.status AND new.waiter_id IS DISTINCT FROM auth.uid() THEN
      CASE new.status
        WHEN 'accepted'  THEN PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'order_accepted', v_label || ' accepted by kitchen', null, new.id, new.table_id);
        WHEN 'preparing' THEN PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'order_preparing', v_label || ' is being prepared', null, new.id, new.table_id);
        WHEN 'ready'     THEN PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'order_ready', v_label || ' is ready to serve', null, new.id, new.table_id);
        WHEN 'cancelled' THEN PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'order_cancelled', v_label || ' was cancelled', new.cancel_reason, new.id, new.table_id);
        WHEN 'completed' THEN
          IF new.table_id IS NOT NULL THEN
            PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'table_status', 'Table ' || v_table || ' is now available', v_label || ' closed', new.id, new.table_id);
          END IF;
        ELSE NULL;
      END CASE;
    END IF;

    IF new.payment_status = 'paid' AND old.payment_status <> 'paid' THEN
      PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'payment_completed', 'Payment completed – ' || v_label, null, new.id, new.table_id);
    END IF;

    IF new.bill_acknowledged_at IS NOT NULL AND old.bill_acknowledged_at IS NULL THEN
      PERFORM public.notify_user(new.restaurant_id, new.waiter_id, 'bill_acknowledged', 'Cashier is processing the bill – ' || v_label, null, new.id, new.table_id);
    END IF;
  END IF;

  RETURN null;
END;
$$;

-- 4. Notify managers immediately when a cashier submits a refund that requires approval.
CREATE OR REPLACE FUNCTION public.refunds_notify_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_order_no int;
BEGIN
  IF new.status = 'pending_approval' THEN
    SELECT order_number INTO v_order_no FROM public.orders WHERE id = new.order_id;
    PERFORM public.notify_roles(
      new.restaurant_id,
      ARRAY['manager']::public.app_role[],
      'refund_approval',
      'Refund approval needed – Order #' || coalesce(v_order_no::text, '—'),
      new.reason,
      new.order_id,
      null
    );
  END IF;
  RETURN null;
END;
$$;

DROP TRIGGER IF EXISTS trg_refunds_notify_insert ON public.refunds;
CREATE TRIGGER trg_refunds_notify_insert
AFTER INSERT ON public.refunds
FOR EACH ROW
EXECUTE FUNCTION public.refunds_notify_insert();
