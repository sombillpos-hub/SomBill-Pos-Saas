import { supabase, unwrap } from '@sombill/api-client/supabase';
import type {
  CashierShift,
  Customer,
  Order,
  OrderItem,
  Payment,
  Profile,
  ReceiptRecord,
  Refund,
  RestaurantTable,
} from '@sombill/shared-types/types';

export interface OrderBundle {
  order: Order;
  items: OrderItem[];
  payments: Payment[];
  refunds: Refund[];
  table: RestaurantTable | null;
  customer: Customer | null;
  receipt: ReceiptRecord | null;
}

export async function fetchOrderBundle(orderId: string): Promise<OrderBundle | null> {
  const order = unwrap(await supabase.from('orders').select('*').eq('id', orderId).maybeSingle()) as Order | null;
  if (!order) return null;
  const [items, payments, refunds, table, customer, receipt] = await Promise.all([
    supabase
      .from('order_items')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at')
      .then((x) => unwrap(x) as OrderItem[]),
    supabase
      .from('payments')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at')
      .then((x) => unwrap(x) as Payment[]),
    supabase
      .from('refunds')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at')
      .then((x) => unwrap(x) as Refund[]),
    order.table_id
      ? supabase
          .from('restaurant_tables')
          .select('*')
          .eq('id', order.table_id)
          .maybeSingle()
          .then((x) => unwrap(x) as RestaurantTable | null)
      : Promise.resolve(null),
    order.customer_id
      ? supabase
          .from('customers')
          .select('*')
          .eq('id', order.customer_id)
          .maybeSingle()
          .then((x) => unwrap(x) as Customer | null)
      : Promise.resolve(null),
    supabase
      .from('receipts')
      .select('*')
      .eq('order_id', orderId)
      .maybeSingle()
      .then((x) => unwrap(x) as ReceiptRecord | null),
  ]);
  return { order, items, payments, refunds, table, customer, receipt };
}

export const fetchOpenCashierShift = async (rid: string, uid: string) =>
  unwrap(
    await supabase
      .from('cashier_shifts')
      .select('*')
      .eq('restaurant_id', rid)
      .eq('cashier_id', uid)
      .eq('status', 'open')
      .maybeSingle(),
  ) as CashierShift | null;

export async function profileName(uid: string | null | undefined): Promise<string> {
  if (!uid) return '—';
  const p = unwrap(await supabase.from('profiles').select('full_name,email').eq('id', uid).maybeSingle()) as Pick<
    Profile,
    'full_name' | 'email'
  > | null;
  return p?.full_name || p?.email || '—';
}

export { printDocument } from '@sombill/shared-utils/print';
