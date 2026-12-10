-- =============================================================================
-- Migration 024: Immutable Audit/Financial History & QR Table Token Guard
-- =============================================================================

-- 1. Prevent UPDATE or DELETE on audit_logs, and prevent DELETE on payments/refunds
CREATE OR REPLACE FUNCTION public.prevent_audit_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Audit trail records are immutable and cannot be modified or deleted'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_tampering();

CREATE OR REPLACE FUNCTION public.prevent_financial_delete()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'Financial records (payments/refunds) cannot be deleted'
    USING ERRCODE = '42501';
END;
$$;

DROP TRIGGER IF EXISTS trg_payments_no_delete ON public.payments;
CREATE TRIGGER trg_payments_no_delete
  BEFORE DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

DROP TRIGGER IF EXISTS trg_refunds_no_delete ON public.refunds;
CREATE TRIGGER trg_refunds_no_delete
  BEFORE DELETE ON public.refunds
  FOR EACH ROW EXECUTE FUNCTION public.prevent_financial_delete();

-- 2. Add rotating QR verification token to restaurant_tables for anti-spam QR orders
ALTER TABLE public.restaurant_tables
  ADD COLUMN IF NOT EXISTS qr_token text NOT NULL DEFAULT encode(gen_random_bytes(8), 'hex');
