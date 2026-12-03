-- Database Performance Optimization (Supabase Performance Advisors):
-- 1. Wrap auth.uid() in (select auth.uid()) across 12 RLS policies so Postgres evaluates it once per statement.
-- 2. Add covering B-tree indexes on high-traffic foreign keys for faster POS, KDS, Reports, and HQ queries.

-- ---- 1. Optimize RLS Initplan Policies --------------------------------------------------------------------
DROP POLICY IF EXISTS sb_profiles_select ON public.profiles;
CREATE POLICY sb_profiles_select ON public.profiles FOR SELECT TO authenticated
  USING ((id = (select auth.uid())) OR public.shares_restaurant_with(id));

DROP POLICY IF EXISTS sb_profiles_update ON public.profiles;
CREATE POLICY sb_profiles_update ON public.profiles FOR UPDATE TO authenticated
  USING (id = (select auth.uid()))
  WITH CHECK (id = (select auth.uid()));

DROP POLICY IF EXISTS sb_members_select ON public.restaurant_members;
CREATE POLICY sb_members_select ON public.restaurant_members FOR SELECT TO authenticated
  USING ((user_id = (select auth.uid())) OR public.is_member(restaurant_id));

DROP POLICY IF EXISTS sb_notifications_select ON public.notifications;
CREATE POLICY sb_notifications_select ON public.notifications FOR SELECT TO authenticated
  USING ((user_id = (select auth.uid())) AND public.is_member(restaurant_id));

DROP POLICY IF EXISTS sb_notifications_update ON public.notifications;
CREATE POLICY sb_notifications_update ON public.notifications FOR UPDATE TO authenticated
  USING (user_id = (select auth.uid()))
  WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS sb_notifications_delete ON public.notifications;
CREATE POLICY sb_notifications_delete ON public.notifications FOR DELETE TO authenticated
  USING ((user_id = (select auth.uid())) AND (read_at IS NOT NULL));

DROP POLICY IF EXISTS sb_shifts_select ON public.staff_shifts;
CREATE POLICY sb_shifts_select ON public.staff_shifts FOR SELECT TO authenticated
  USING ((user_id = (select auth.uid())) OR public.is_manager(restaurant_id));

DROP POLICY IF EXISTS sb_cashier_shifts_select ON public.cashier_shifts;
CREATE POLICY sb_cashier_shifts_select ON public.cashier_shifts FOR SELECT TO authenticated
  USING ((cashier_id = (select auth.uid())) OR public.is_manager(restaurant_id));

DROP POLICY IF EXISTS sb_cash_movements_select ON public.cash_movements;
CREATE POLICY sb_cash_movements_select ON public.cash_movements FOR SELECT TO authenticated
  USING (
    public.is_manager(restaurant_id)
    OR EXISTS (
      SELECT 1 FROM public.cashier_shifts s
      WHERE s.id = cash_movements.shift_id AND s.cashier_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS sb_org_members_select ON public.organization_members;
CREATE POLICY sb_org_members_select ON public.organization_members FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));

DROP POLICY IF EXISTS sb_audit_reviews_insert ON public.audit_reviews;
CREATE POLICY sb_audit_reviews_insert ON public.audit_reviews FOR INSERT TO authenticated
  WITH CHECK (public.is_org_owner(organization_id) AND (reviewed_by = (select auth.uid())));

DROP POLICY IF EXISTS sb_audit_reviews_update ON public.audit_reviews;
CREATE POLICY sb_audit_reviews_update ON public.audit_reviews FOR UPDATE TO authenticated
  USING (public.is_org_owner(organization_id))
  WITH CHECK (public.is_org_owner(organization_id) AND (reviewed_by = (select auth.uid())));

-- ---- 2. Covering Foreign Key Indexes for High-Traffic Tables -----------------------------------------------
CREATE INDEX IF NOT EXISTS idx_orders_cashier_id ON public.orders (cashier_id);
CREATE INDEX IF NOT EXISTS idx_orders_created_by ON public.orders (created_by);
CREATE INDEX IF NOT EXISTS idx_orders_cancelled_by ON public.orders (cancelled_by);
CREATE INDEX IF NOT EXISTS idx_orders_parent_order_id ON public.orders (parent_order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_restaurant_id ON public.order_items (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_order_items_source_table_id ON public.order_items (source_table_id);
CREATE INDEX IF NOT EXISTS idx_payments_cashier_id ON public.payments (cashier_id);
CREATE INDEX IF NOT EXISTS idx_payments_verified_by ON public.payments (verified_by);
CREATE INDEX IF NOT EXISTS idx_payments_refund_of ON public.payments (refund_of);
CREATE INDEX IF NOT EXISTS idx_notifications_restaurant_id ON public.notifications (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_notifications_order_id ON public.notifications (order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_table_id ON public.notifications (table_id);
CREATE INDEX IF NOT EXISTS idx_cashier_shifts_cashier_id ON public.cashier_shifts (cashier_id);
CREATE INDEX IF NOT EXISTS idx_cash_movements_restaurant_id ON public.cash_movements (restaurant_id);
CREATE INDEX IF NOT EXISTS idx_expenses_supplier_id ON public.expenses (supplier_id);
CREATE INDEX IF NOT EXISTS idx_expenses_approved_by ON public.expenses (approved_by);
CREATE INDEX IF NOT EXISTS idx_products_category_id ON public.products (category_id);
CREATE INDEX IF NOT EXISTS idx_products_inventory_item_id ON public.products (inventory_item_id);
CREATE INDEX IF NOT EXISTS idx_inventory_items_supplier_id ON public.inventory_items (supplier_id);
CREATE INDEX IF NOT EXISTS idx_refunds_order_id ON public.refunds (order_id);
CREATE INDEX IF NOT EXISTS idx_refunds_shift_id ON public.refunds (shift_id);
CREATE INDEX IF NOT EXISTS idx_restaurant_tables_merged_into_id ON public.restaurant_tables (merged_into_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON public.audit_logs (actor_id);
CREATE INDEX IF NOT EXISTS idx_receipts_issued_by ON public.receipts (issued_by);
