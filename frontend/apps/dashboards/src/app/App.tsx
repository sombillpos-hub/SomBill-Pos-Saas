import { Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { registerRoutePrefetchMap, scheduleIdlePrefetch } from '@sombill/shared-utils/routePrefetch';
import { AuthProvider } from '@sombill/shared-hooks/AuthContext';
import { ToastProvider } from '@sombill/shared-ui/ui/Toast';
import { ErrorBoundary } from '@sombill/shared-ui/ui/ErrorBoundary';
import { AppLayout } from '@sombill/manager/layouts/AppLayout';
import {
  CashierRoute,
  FullPageLoader,
  KitchenRoute,
  ManagerRoute,
  OwnerRoute,
  RoleHome,
  WaiterRoute,
} from '@/app/router/ProtectedRoute';
import { lazyWithRetry, triggerGuardedChunkReload } from '@/app/router/lazyWithRetry';
import { SuperAdminLayout } from '@sombill/super-admin/layouts/SuperAdminLayout';
import { WaiterLayout } from '@sombill/waiter/layouts/WaiterLayout';
import { CashierLayout } from '@sombill/cashier/layouts/CashierLayout';
import { KitchenLayout } from '@/features/kitchen/KitchenLayout';
import { LoginPage } from '@/features/auth/pages/LoginPage';
import { IdleLockGuard } from '@/features/auth/components/IdleLockGuard';
import { ResetPasswordPage } from '@/features/auth/pages/ResetPasswordPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

// Manager Dashboard
const DashboardPage = lazyWithRetry(() => import('@sombill/manager/pages/dashboard/DashboardPage'), 'DashboardPage');
const OrdersPage = lazyWithRetry(() => import('@sombill/manager/pages/orders/OrdersPage'), 'OrdersPage');
const OrderDetailPage = lazyWithRetry(() => import('@sombill/manager/pages/orders/OrderDetailPage'), 'OrderDetailPage');
const ProductsPage = lazyWithRetry(() => import('@sombill/manager/pages/menu/ProductsPage'), 'ProductsPage');
const CategoriesPage = lazyWithRetry(() => import('@sombill/manager/pages/categories/CategoriesPage'), 'CategoriesPage');
const TablesPage = lazyWithRetry(() => import('@sombill/manager/pages/tables/TablesPage'), 'TablesPage');
const StaffPage = lazyWithRetry(() => import('@sombill/manager/pages/staff/StaffPage'), 'StaffPage');
const CustomersPage = lazyWithRetry(() => import('@sombill/manager/pages/customers/CustomersPage'), 'CustomersPage');
const CustomerDetailPage = lazyWithRetry(() => import('@sombill/manager/pages/customers/CustomerDetailPage'), 'CustomerDetailPage');
const InventoryPage = lazyWithRetry(() => import('@sombill/manager/pages/inventory/InventoryPage'), 'InventoryPage');
const SuppliersPage = lazyWithRetry(() => import('@sombill/manager/pages/suppliers/SuppliersPage'), 'SuppliersPage');
const SupplierDetailPage = lazyWithRetry(() => import('@sombill/manager/pages/suppliers/SupplierDetailPage'), 'SupplierDetailPage');
const PurchaseOrdersPage = lazyWithRetry(() => import('@sombill/manager/pages/purchase-orders/PurchaseOrdersPage'), 'PurchaseOrdersPage');
const PurchaseOrderDetailPage = lazyWithRetry(() => import('@sombill/manager/pages/purchase-orders/PurchaseOrderDetailPage'), 'PurchaseOrderDetailPage');
const ExpensesPage = lazyWithRetry(() => import('@sombill/manager/pages/expenses/ExpensesPage'), 'ExpensesPage');
const ReportsPage = lazyWithRetry(() => import('@sombill/manager/pages/reports/ReportsPage'), 'ReportsPage');
const DataImportPage = lazyWithRetry(() => import('@sombill/manager/pages/import/DataImportPage'), 'DataImportPage');
const SettingsPage = lazyWithRetry(() => import('@sombill/manager/pages/settings/SettingsPage'), 'SettingsPage');

// Waiter POS
const WaiterDashboardPage = lazyWithRetry(() => import('@sombill/waiter/pages/WaiterDashboardPage'), 'WaiterDashboardPage');
const WaiterTablesPage = lazyWithRetry(() => import('@sombill/waiter/pages/WaiterTablesPage'), 'WaiterTablesPage');
const NewOrderPage = lazyWithRetry(() => import('@sombill/waiter/pages/NewOrderPage'), 'NewOrderPage');
const MyOrdersPage = lazyWithRetry(() => import('@sombill/waiter/pages/MyOrdersPage'), 'MyOrdersPage');
const WaiterOrderDetailPage = lazyWithRetry(() => import('@sombill/waiter/pages/WaiterOrderDetailPage'), 'WaiterOrderDetailPage');
const WaiterMenuPage = lazyWithRetry(() => import('@sombill/waiter/pages/WaiterMenuPage'), 'WaiterMenuPage');
const KitchenStatusPage = lazyWithRetry(() => import('@sombill/waiter/pages/KitchenStatusPage'), 'KitchenStatusPage');
const BillsPage = lazyWithRetry(() => import('@sombill/waiter/pages/BillsPage'), 'BillsPage');
const NotificationsPage = lazyWithRetry(() => import('@sombill/waiter/pages/NotificationsPage'), 'NotificationsPage');
const ProfilePage = lazyWithRetry(() => import('@sombill/shared-ui/pos/ProfilePage'), 'ProfilePage');
const RecycleBinPage = lazyWithRetry(() => import('@sombill/shared-ui/pos/RecycleBinPage'), 'RecycleBinPage');
const PosTerminalSettingsPage = lazyWithRetry(() => import('@sombill/shared-ui/pos/PosTerminalSettingsPage'), 'PosTerminalSettingsPage');
const OwnerPulsePage = lazyWithRetry(() => import('@sombill/shared-ui/pos/OwnerPulsePage'), 'OwnerPulsePage');
const PromotionsPage = lazyWithRetry(() => import('@sombill/shared-ui/pos/PromotionsPage'), 'PromotionsPage');
const ReservationsPage = lazyWithRetry(() => import('@sombill/shared-ui/pos/ReservationsPage'), 'ReservationsPage');

// Cashier POS
const CashierDashboardPage = lazyWithRetry(() => import('@sombill/cashier/pages/CashierDashboardPage'), 'CashierDashboardPage');
const CashierTablesPage = lazyWithRetry(() => import('@sombill/cashier/pages/CashierTablesPage'), 'CashierTablesPage');
const NewSalePage = lazyWithRetry(() => import('@sombill/cashier/pages/NewSalePage'), 'NewSalePage');
const ActiveOrdersPage = lazyWithRetry(() => import('@sombill/cashier/pages/ActiveOrdersPage'), 'ActiveOrdersPage');
const CashierBillsPage = lazyWithRetry(() => import('@sombill/cashier/pages/CashierBillsPage'), 'CashierBillsPage');
const PaymentProcessingPage = lazyWithRetry(() => import('@sombill/cashier/pages/PaymentProcessingPage'), 'PaymentProcessingPage');
const TransactionsPage = lazyWithRetry(() => import('@sombill/cashier/pages/TransactionsPage'), 'TransactionsPage');
const ReceiptsPage = lazyWithRetry(() => import('@sombill/cashier/pages/ReceiptsPage'), 'ReceiptsPage');
const RefundsPage = lazyWithRetry(() => import('@sombill/cashier/pages/RefundsPage'), 'RefundsPage');
const ShiftPage = lazyWithRetry(() => import('@sombill/cashier/pages/ShiftPage'), 'ShiftPage');
const PrintPage = lazyWithRetry(() => import('@sombill/cashier/pages/PrintPage'), 'PrintPage');
const KitchenDashboardPage = lazyWithRetry(() => import('@/features/kitchen/KitchenDashboardPage'), 'KitchenDashboardPage');
const KitchenLiveOrdersPage = lazyWithRetry(() => import('@/features/kitchen/KitchenLiveOrdersPage'), 'KitchenLiveOrdersPage');
const KitchenOrderHistoryPage = lazyWithRetry(() => import('@/features/kitchen/KitchenOrderHistoryPage'), 'KitchenOrderHistoryPage');
const KitchenMenuAvailabilityPage = lazyWithRetry(() => import('@/features/kitchen/KitchenMenuAvailabilityPage'), 'KitchenMenuAvailabilityPage');
const CustomerMenuPage = lazyWithRetry(() => import('@/pages/CustomerMenuPage'), 'CustomerMenuPage');

// Super Admin / Group HQ
const HqOverviewPage = lazyWithRetry(() => import('@sombill/super-admin/pages/OverviewPage'), 'HqOverviewPage');
const HqBranchesPage = lazyWithRetry(() => import('@sombill/super-admin/pages/BranchesPage'), 'HqBranchesPage');
const HqTerminalsPage = lazyWithRetry(() => import('@sombill/super-admin/pages/TerminalsPage'), 'HqTerminalsPage');
const HqRevenuePage = lazyWithRetry(() => import('@sombill/super-admin/pages/RevenuePage'), 'HqRevenuePage');
const HqTaxPage = lazyWithRetry(() => import('@sombill/super-admin/pages/TaxPage'), 'HqTaxPage');
const HqMobileMoneyPage = lazyWithRetry(() => import('@sombill/super-admin/pages/MobileMoneyPage'), 'HqMobileMoneyPage');
const HqLicensesPage = lazyWithRetry(() => import('@sombill/super-admin/pages/LicensesPage'), 'HqLicensesPage');
const HqMenuPushPage = lazyWithRetry(() => import('@sombill/super-admin/pages/MenuPushPage'), 'HqMenuPushPage');
const HqUsersPage = lazyWithRetry(() => import('@sombill/super-admin/pages/UsersPage'), 'HqUsersPage');
const HqInventoryPage = lazyWithRetry(() => import('@sombill/super-admin/pages/InventoryPage'), 'HqInventoryPage');
const HqAuditPage = lazyWithRetry(() => import('@sombill/super-admin/pages/AuditPage'), 'HqAuditPage');
const HqRecycleBinPage = lazyWithRetry(() => import('@sombill/super-admin/pages/RecycleBinPage'), 'HqRecycleBinPage');
const HqOwnerPulsePage = lazyWithRetry(() => import('@sombill/super-admin/pages/OwnerPulsePage'), 'HqOwnerPulsePage');
const HqDemoRequestsPage = lazyWithRetry(() => import('@sombill/super-admin/pages/DemoRequestsPage'), 'HqDemoRequestsPage');
const HqSystemPage = lazyWithRetry(() => import('@sombill/super-admin/pages/SystemPage'), 'HqSystemPage');
const HqSettingsPage = lazyWithRetry(() => import('@sombill/super-admin/pages/SettingsPage'), 'HqSettingsPage');

registerRoutePrefetchMap({
  // Waiter
  '/waiter': WaiterDashboardPage.preload,
  '/waiter/tables': WaiterTablesPage.preload,
  '/waiter/reservations': ReservationsPage.preload,
  '/waiter/new-order': NewOrderPage.preload,
  '/waiter/orders': MyOrdersPage.preload,
  '/waiter/menu': WaiterMenuPage.preload,
  '/waiter/kitchen': KitchenStatusPage.preload,
  '/waiter/bills': BillsPage.preload,
  '/waiter/recycle-bin': RecycleBinPage.preload,
  '/waiter/notifications': NotificationsPage.preload,
  '/waiter/settings': PosTerminalSettingsPage.preload,
  '/waiter/profile': ProfilePage.preload,
  // Kitchen
  '/kitchen': KitchenDashboardPage.preload,
  '/kitchen/live': KitchenLiveOrdersPage.preload,
  '/kitchen/history': KitchenOrderHistoryPage.preload,
  '/kitchen/menu': KitchenMenuAvailabilityPage.preload,
  '/kitchen/recycle-bin': RecycleBinPage.preload,
  '/kitchen/notifications': NotificationsPage.preload,
  '/kitchen/settings': PosTerminalSettingsPage.preload,
  '/kitchen/profile': ProfilePage.preload,
  // Cashier
  '/cashier': CashierDashboardPage.preload,
  '/cashier/tables': CashierTablesPage.preload,
  '/cashier/new-sale': NewSalePage.preload,
  '/cashier/active-orders': ActiveOrdersPage.preload,
  '/cashier/bills': CashierBillsPage.preload,
  '/cashier/payments': PaymentProcessingPage.preload,
  '/cashier/transactions': TransactionsPage.preload,
  '/cashier/receipts': ReceiptsPage.preload,
  '/cashier/refunds': RefundsPage.preload,
  '/cashier/shift': ShiftPage.preload,
  '/cashier/recycle-bin': RecycleBinPage.preload,
  '/cashier/notifications': NotificationsPage.preload,
  '/cashier/settings': PosTerminalSettingsPage.preload,
  '/cashier/profile': ProfilePage.preload,
  // Manager
  '/manager': DashboardPage.preload,
  '/manager/dashboard': DashboardPage.preload,
  '/manager/live-pulse': OwnerPulsePage.preload,
  '/manager/orders': OrdersPage.preload,
  '/manager/menu': ProductsPage.preload,
  '/manager/categories': CategoriesPage.preload,
  '/manager/tables': TablesPage.preload,
  '/manager/reservations': ReservationsPage.preload,
  '/manager/promotions': PromotionsPage.preload,
  '/manager/staff': StaffPage.preload,
  '/manager/customers': CustomersPage.preload,
  '/manager/inventory': InventoryPage.preload,
  '/manager/suppliers': SuppliersPage.preload,
  '/manager/purchase-orders': PurchaseOrdersPage.preload,
  '/manager/expenses': ExpensesPage.preload,
  '/manager/reports': ReportsPage.preload,
  '/manager/import': DataImportPage.preload,
  '/manager/recycle-bin': RecycleBinPage.preload,
  '/manager/settings': SettingsPage.preload,
  '/manager/notifications': NotificationsPage.preload,
  '/manager/profile': ProfilePage.preload,
  // Super Admin
  '/super-admin': HqOverviewPage.preload,
  '/super-admin/live-pulse': HqOwnerPulsePage.preload,
  '/super-admin/demo-requests': HqDemoRequestsPage.preload,
  '/super-admin/branches': HqBranchesPage.preload,
  '/super-admin/terminals': HqTerminalsPage.preload,
  '/super-admin/revenue': HqRevenuePage.preload,
  '/super-admin/tax': HqTaxPage.preload,
  '/super-admin/mobile-money': HqMobileMoneyPage.preload,
  '/super-admin/licenses': HqLicensesPage.preload,
  '/super-admin/menu-push': HqMenuPushPage.preload,
  '/super-admin/users': HqUsersPage.preload,
  '/super-admin/inventory': HqInventoryPage.preload,
  '/super-admin/audit': HqAuditPage.preload,
  '/super-admin/recycle-bin': HqRecycleBinPage.preload,
  '/super-admin/system': HqSystemPage.preload,
  '/super-admin/settings': HqSettingsPage.preload,
});

export function AppRoutes() {
  const location = useLocation();
  useEffect(() => {
    const p = location.pathname;
    if (p.startsWith('/waiter')) scheduleIdlePrefetch('/waiter');
    else if (p.startsWith('/kitchen')) scheduleIdlePrefetch('/kitchen');
    else if (p.startsWith('/cashier')) scheduleIdlePrefetch('/cashier');
    else if (p.startsWith('/super-admin')) scheduleIdlePrefetch('/super-admin');
    else if (p.startsWith('/manager') || p === '/dashboard') scheduleIdlePrefetch('/manager');
  }, [location.pathname]);
  return (
    <ErrorBoundary resetKey={location.pathname}>
      <IdleLockGuard />
      <Suspense fallback={<FullPageLoader />}>
        <Routes>
        {/* Auth & public customer QR menu routes */}
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<Navigate to="/login" replace />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/forgot-password" element={<ResetPasswordPage />} />
        <Route path="/table-menu" element={<CustomerMenuPage />} />
        <Route path="/table-menu/:tableId" element={<CustomerMenuPage />} />
        <Route path="/" element={<RoleHome />} />

        {/* Waiter POS */}
        <Route element={<WaiterRoute />}>
          <Route path="/waiter-print/:kind/:id" element={<PrintPage />} />
          <Route path="/waiter" element={<WaiterLayout />}>
            <Route index element={<WaiterDashboardPage />} />
            <Route path="tables" element={<WaiterTablesPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="new-order" element={<NewOrderPage />} />
            <Route path="orders" element={<MyOrdersPage />} />
            <Route path="orders/:id" element={<WaiterOrderDetailPage />} />
            <Route path="menu" element={<WaiterMenuPage />} />
            <Route path="kitchen" element={<KitchenStatusPage />} />
            <Route path="bills" element={<BillsPage />} />
            <Route path="recycle-bin" element={<RecycleBinPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<PosTerminalSettingsPage role="waiter" />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>

        {/* Kitchen Display System (KDS — 6-Page Redesign App) */}
        <Route element={<KitchenRoute />}>
          <Route path="/kitchen" element={<KitchenLayout />}>
            <Route index element={<KitchenDashboardPage />} />
            <Route path="live" element={<KitchenLiveOrdersPage />} />
            <Route path="history" element={<KitchenOrderHistoryPage />} />
            <Route path="menu" element={<KitchenMenuAvailabilityPage />} />
            <Route path="recycle-bin" element={<RecycleBinPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<PosTerminalSettingsPage role="kitchen" />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>

        {/* Cashier POS */}
        <Route element={<CashierRoute />}>
          <Route path="/cashier-print/:kind/:id" element={<PrintPage />} />
          <Route path="/cashier" element={<CashierLayout />}>
            <Route index element={<CashierDashboardPage />} />
            <Route path="tables" element={<CashierTablesPage />} />
            <Route path="new-sale" element={<NewSalePage />} />
            <Route path="active-orders" element={<ActiveOrdersPage />} />
            <Route path="bills" element={<CashierBillsPage />} />
            <Route path="payments" element={<PaymentProcessingPage />} />
            <Route path="transactions" element={<TransactionsPage />} />
            <Route path="receipts" element={<ReceiptsPage />} />
            <Route path="refunds" element={<RefundsPage />} />
            <Route path="shift" element={<ShiftPage />} />
            <Route path="recycle-bin" element={<RecycleBinPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="settings" element={<PosTerminalSettingsPage role="cashier" />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>

        {/* Super Admin / Group HQ: accessible at both /super-admin and /dashboard/super-admin */}
        <Route element={<OwnerRoute />}>
          <Route path="/super-admin" element={<SuperAdminLayout />}>
            <Route index element={<HqOverviewPage />} />
            <Route path="live-pulse" element={<HqOwnerPulsePage />} />
            <Route path="demo-requests" element={<HqDemoRequestsPage />} />
            <Route path="branches" element={<HqBranchesPage />} />
            <Route path="terminals" element={<HqTerminalsPage />} />
            <Route path="revenue" element={<HqRevenuePage />} />
            <Route path="tax" element={<HqTaxPage />} />
            <Route path="mobile-money" element={<HqMobileMoneyPage />} />
            <Route path="licenses" element={<HqLicensesPage />} />
            <Route path="menu-push" element={<HqMenuPushPage />} />
            <Route path="users" element={<HqUsersPage />} />
            <Route path="inventory" element={<HqInventoryPage />} />
            <Route path="audit" element={<HqAuditPage />} />
            <Route path="recycle-bin" element={<HqRecycleBinPage />} />
            <Route path="system" element={<HqSystemPage />} />
            <Route path="settings" element={<HqSettingsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
          <Route path="/dashboard/super-admin" element={<SuperAdminLayout />}>
            <Route index element={<HqOverviewPage />} />
            <Route path="live-pulse" element={<HqOwnerPulsePage />} />
            <Route path="demo-requests" element={<HqDemoRequestsPage />} />
            <Route path="branches" element={<HqBranchesPage />} />
            <Route path="terminals" element={<HqTerminalsPage />} />
            <Route path="revenue" element={<HqRevenuePage />} />
            <Route path="tax" element={<HqTaxPage />} />
            <Route path="mobile-money" element={<HqMobileMoneyPage />} />
            <Route path="licenses" element={<HqLicensesPage />} />
            <Route path="menu-push" element={<HqMenuPushPage />} />
            <Route path="users" element={<HqUsersPage />} />
            <Route path="inventory" element={<HqInventoryPage />} />
            <Route path="audit" element={<HqAuditPage />} />
            <Route path="recycle-bin" element={<HqRecycleBinPage />} />
            <Route path="system" element={<HqSystemPage />} />
            <Route path="settings" element={<HqSettingsPage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>

        {/* Manager Dashboard: accessible at both /manager and /dashboard */}
        <Route element={<ManagerRoute />}>
          <Route path="/manager-print/:kind/:id" element={<PrintPage />} />
          <Route element={<AppLayout />}>
            <Route path="/manager" element={<DashboardPage />} />
            <Route path="/manager/dashboard" element={<DashboardPage />} />
            <Route path="/manager/live-pulse" element={<OwnerPulsePage />} />
            <Route path="/manager/orders" element={<OrdersPage />} />
            <Route path="/manager/orders/:id" element={<OrderDetailPage />} />
            <Route path="/manager/menu" element={<ProductsPage />} />
            <Route path="/manager/categories" element={<CategoriesPage />} />
            <Route path="/manager/tables" element={<TablesPage />} />
            <Route path="/manager/reservations" element={<ReservationsPage />} />
            <Route path="/manager/promotions" element={<PromotionsPage />} />
            <Route path="/manager/staff" element={<StaffPage />} />
            <Route path="/manager/customers" element={<CustomersPage />} />
            <Route path="/manager/customers/:id" element={<CustomerDetailPage />} />
            <Route path="/manager/inventory" element={<InventoryPage />} />
            <Route path="/manager/suppliers" element={<SuppliersPage />} />
            <Route path="/manager/suppliers/:id" element={<SupplierDetailPage />} />
            <Route path="/manager/purchase-orders" element={<PurchaseOrdersPage />} />
            <Route path="/manager/purchase-orders/:id" element={<PurchaseOrderDetailPage />} />
            <Route path="/manager/expenses" element={<ExpensesPage />} />
            <Route path="/manager/reports" element={<ReportsPage />} />
            <Route path="/manager/import" element={<DataImportPage />} />
            <Route path="/manager/recycle-bin" element={<RecycleBinPage />} />
            <Route path="/manager/settings" element={<SettingsPage />} />
            <Route path="/manager/notifications" element={<NotificationsPage />} />
            <Route path="/manager/profile" element={<ProfilePage />} />

            <Route path="/dashboard" element={<Navigate to="/manager" replace />} />
            <Route path="/live-pulse" element={<OwnerPulsePage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/orders/:id" element={<OrderDetailPage />} />
            <Route path="/menu" element={<ProductsPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/tables" element={<TablesPage />} />
            <Route path="/reservations" element={<ReservationsPage />} />
            <Route path="/promotions" element={<PromotionsPage />} />
            <Route path="/staff" element={<StaffPage />} />
            <Route path="/customers" element={<CustomersPage />} />
            <Route path="/customers/:id" element={<CustomerDetailPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/suppliers/:id" element={<SupplierDetailPage />} />
            <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
            <Route path="/purchase-orders/:id" element={<PurchaseOrderDetailPage />} />
            <Route path="/expenses" element={<ExpensesPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/import" element={<DataImportPage />} />
            <Route path="/recycle-bin" element={<RecycleBinPage />} />
            <Route path="/settings" element={<SettingsPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <AppRoutes />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

// Auto-recover seamlessly if a user's open tab requests a deleted JS chunk right after a new deployment.
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    triggerGuardedChunkReload('vite:preloadError');
  });
}
