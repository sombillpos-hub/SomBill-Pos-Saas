-- Deep RLS & Trigger Guards:
-- 1. Prevent branch managers from changing a restaurant's organization_id (cross-tenant hijacking guard).
-- 2. Freeze notification content/target fields on UPDATE so authenticated users can only update read_at.

CREATE OR REPLACE FUNCTION public.restaurants_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF new.organization_id IS DISTINCT FROM old.organization_id THEN
    IF auth.role() IS DISTINCT FROM 'service_role'
       AND NOT public.is_org_owner(old.organization_id) THEN
      RAISE EXCEPTION 'Only the organization owner can reassign a branch organization' USING errcode = '42501';
    END IF;
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_restaurants_guard ON public.restaurants;
CREATE TRIGGER trg_restaurants_guard
BEFORE UPDATE ON public.restaurants
FOR EACH ROW
EXECUTE FUNCTION public.restaurants_guard();

REVOKE EXECUTE ON FUNCTION public.restaurants_guard() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.notifications_update_guard()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN
    new.restaurant_id := old.restaurant_id;
    new.user_id       := old.user_id;
    new.type          := old.type;
    new.title         := old.title;
    new.body          := old.body;
    new.order_id      := old.order_id;
    new.table_id      := old.table_id;
    new.created_at    := old.created_at;
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_notifications_update_guard ON public.notifications;
CREATE TRIGGER trg_notifications_update_guard
BEFORE UPDATE ON public.notifications
FOR EACH ROW
EXECUTE FUNCTION public.notifications_update_guard();

REVOKE EXECUTE ON FUNCTION public.notifications_update_guard() FROM PUBLIC, anon, authenticated;
