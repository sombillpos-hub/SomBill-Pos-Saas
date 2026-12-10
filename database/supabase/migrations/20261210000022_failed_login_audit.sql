-- =============================================================================
-- Migration 022: Server-side Failed Login Audit Trail
-- =============================================================================
-- Records failed login attempts into `public.audit_logs` without ever leaking
-- whether an email address exists, and rate-limits inserts per email so an
-- unauthenticated caller cannot flood the audit table.

CREATE OR REPLACE FUNCTION public.record_failed_login(
  p_email text,
  p_reason text DEFAULT 'invalid_credentials'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_uid uuid;
  v_rid uuid;
  v_recent int;
BEGIN
  IF v_email = '' OR position('@' IN v_email) = 0 THEN
    RETURN;
  END IF;

  -- Anti-flood guard: at most 8 failed-login audit rows per email per 10 minutes
  SELECT count(*) INTO v_recent
  FROM public.audit_logs
  WHERE action = 'failed_login'
    AND entity_type = 'auth'
    AND (new_data ->> 'email') = v_email
    AND created_at > now() - interval '10 minutes';

  IF v_recent >= 8 THEN
    RETURN;
  END IF;

  SELECT id INTO v_uid
  FROM auth.users
  WHERE lower(email) = v_email
  LIMIT 1;

  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  -- Prefer active restaurant membership; fall back to first branch owned via organization
  SELECT restaurant_id INTO v_rid
  FROM public.restaurant_members
  WHERE user_id = v_uid AND status = 'active'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_rid IS NULL THEN
    SELECT r.id INTO v_rid
    FROM public.organization_members om
    JOIN public.restaurants r ON r.organization_id = om.organization_id
    WHERE om.user_id = v_uid AND om.status = 'active'
    ORDER BY r.created_at ASC
    LIMIT 1;
  END IF;

  IF v_rid IS NULL THEN
    RETURN;
  END IF;

  INSERT INTO public.audit_logs (
    restaurant_id,
    actor_id,
    action,
    entity_type,
    entity_id,
    new_data,
    reason
  ) VALUES (
    v_rid,
    v_uid,
    'failed_login',
    'auth',
    v_uid,
    jsonb_build_object('email', v_email, 'at', now()),
    left(coalesce(nullif(trim(p_reason), ''), 'invalid_credentials'), 160)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.record_failed_login(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_failed_login(text, text) TO anon, authenticated;
