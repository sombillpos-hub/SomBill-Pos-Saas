-- Security Advisor Hardening:
-- 1. Pin immutable search_path on all trigger/helper functions flagged by Supabase linter (0011).
-- 2. Revoke anonymous execution on staff/POS SECURITY DEFINER functions (keep only QR guest functions for anon).

ALTER FUNCTION public.block_stock_movement_mutation() SET search_path = public;
ALTER FUNCTION public.block_order_item_delete() SET search_path = public;
ALTER FUNCTION public.set_updated_at() SET search_path = public;
ALTER FUNCTION public.block_order_delete() SET search_path = public;
ALTER FUNCTION public.order_status_rank(public.order_status) SET search_path = public;
ALTER FUNCTION public.orders_discount_guard() SET search_path = public;
ALTER FUNCTION public.cashier_shifts_guard() SET search_path = public;
ALTER FUNCTION public.immutable_row() SET search_path = public;
ALTER FUNCTION public.refunds_guard() SET search_path = public;
ALTER FUNCTION public.is_mobile_money(public.payment_method) SET search_path = public;
ALTER FUNCTION public.inventory_guard() SET search_path = public;
ALTER FUNCTION public.block_payment_mutation() SET search_path = public;
ALTER FUNCTION public.storage_restaurant_id(text) SET search_path = public;

-- Restrict staff/POS SECURITY DEFINER RPCs so anonymous callers cannot invoke them.
DO $$
DECLARE
  fn text;
  fns text[] := ARRAY[
    'acknowledge_bill_request(uuid)',
    'add_cash_movement(uuid,text,numeric,text)',
    'add_order_items(uuid,jsonb,uuid)',
    'apply_discount(uuid,numeric,text)',
    'cancel_bill_request(uuid)',
    'cashier_shift_summary(uuid)',
    'close_cashier_shift(uuid,numeric,text)',
    'close_paid_order(uuid)',
    'decide_refund(uuid,boolean,text)',
    'end_shift(uuid)',
    'issue_receipt(uuid)',
    'mark_receipt_printed(uuid)',
    'merge_table_orders(uuid,uuid[])',
    'open_cashier_shift(uuid,numeric,text)',
    'process_refund(uuid,numeric,public.payment_method,text,text,jsonb,boolean,uuid)',
    'record_payments(uuid,jsonb,uuid,boolean)',
    'request_bill(uuid)',
    'split_order_by_items(uuid,jsonb,text)',
    'start_shift(uuid)',
    'submit_pos_order(uuid,public.order_type,uuid,jsonb,text,uuid,integer,numeric,text,uuid)',
    'submit_waiter_order(uuid,uuid,jsonb,text,uuid,integer,uuid)',
    'transfer_table_order(uuid,uuid)',
    'unmerge_table_orders(uuid)',
    'verify_payment(uuid,boolean,text,boolean)',
    'void_order_item(uuid,text)'
  ];
BEGIN
  FOREACH fn IN ARRAY fns LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM anon', fn);
  END LOOP;
END $$;
