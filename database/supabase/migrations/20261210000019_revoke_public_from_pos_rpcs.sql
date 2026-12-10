-- Hardening: Revoke implicit PUBLIC/anon EXECUTE on staff/POS SECURITY DEFINER RPCs and trigger functions.
-- In PostgreSQL, functions default to GRANT EXECUTE TO PUBLIC; revoking only from `anon` leaves `anon`
-- inheriting EXECUTE via `PUBLIC`. Keep ONLY QR guest functions (`call_table_waiter`, `place_qr_table_order`)
-- accessible to `anon`.

DO $$
DECLARE
  fn text;
  pos_rpcs text[] := ARRAY[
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
    'send_team_notification(uuid,public.app_role[],text,text,text,uuid,uuid)',
    'split_order_by_items(uuid,jsonb,text)',
    'start_shift(uuid)',
    'submit_pos_order(uuid,public.order_type,uuid,jsonb,text,uuid,integer,numeric,text,uuid)',
    'submit_waiter_order(uuid,uuid,jsonb,text,uuid,integer,uuid)',
    'transfer_table_order(uuid,uuid)',
    'unmerge_table_orders(uuid)',
    'verify_payment(uuid,boolean,text,boolean)',
    'void_order_item(uuid,text)'
  ];
  trigger_fns text[] := ARRAY[
    'orders_notify_insert()',
    'orders_notify_update()',
    'orders_release_merged_tables()',
    'payments_after_update()',
    'refunds_notify_insert()'
  ];
BEGIN
  FOREACH fn IN ARRAY pos_rpcs LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC, anon', fn);
    EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO authenticated', fn);
  END LOOP;

  FOREACH fn IN ARRAY trigger_fns LOOP
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%s FROM PUBLIC, anon, authenticated', fn);
  END LOOP;
END $$;
