import { useEffect, useState } from 'react';

export type DashboardLang = 'en' | 'so' | 'ar';

const STORAGE_KEY = 'sombill.lang';
const listeners = new Set<(lang: DashboardLang) => void>();

function readInitialLang(): DashboardLang {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === 'so' || raw === 'ar' || raw === 'en') return raw;
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

let currentLang: DashboardLang = readInitialLang();

function applyDocLang(lang: DashboardLang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
}

export function setDashboardLang(lang: DashboardLang): void {
  currentLang = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
  applyDocLang(lang);
  listeners.forEach((fn) => fn(lang));
}

export function useDashboardLang() {
  const [lang, setLangState] = useState<DashboardLang>(() => currentLang);

  useEffect(() => {
    applyDocLang(currentLang);
    const onChange = (next: DashboardLang) => setLangState(next);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  return {
    lang,
    setLang: setDashboardLang,
    t: (label: string) => translateDashboardLabel(label, lang),
  };
}

const DICT: Record<string, { so: string; ar: string }> = {
  // Groups
  Overview: { so: 'Guudmar', ar: 'نظرة عامة' },
  Operations: { so: 'Hawlaha', ar: 'العمليات' },
  People: { so: 'Dadka', ar: 'الأشخاص' },
  'Supply chain': { so: 'Bakhaarka', ar: 'سلسلة التوريد' },
  'Finance & insights': { so: 'Maaliyadda', ar: 'المالية والتقارير' },
  System: { so: 'Nidaamka', ar: 'النظام' },
  'Point of Sale': { so: 'Iibka (POS)', ar: 'نقطة البيع' },
  'Ledger & Cash': { so: 'Sanduuqa & Xisaabta', ar: 'الخزينة والحسابات' },
  'Floor & Orders': { so: 'Miisaska & Dalabaadka', ar: 'الطاولات والطلبات' },
  Service: { so: 'Adeegga', ar: 'الخدمة' },
  Kitchen: { so: 'Jikada', ar: 'المطبخ' },
  Menu: { so: 'Liiska Cuntada', ar: 'القائمة' },
  Account: { so: 'Akoonka', ar: 'الحساب' },
  'Global command': { so: 'Xarunta Guud', ar: 'القيادة العامة' },
  'Consolidated finance': { so: 'Maaliyadda Guud', ar: 'المالية الموحدة' },
  'Central operations': { so: 'Hawlaha Dhexe', ar: 'العمليات المركزية' },
  'Security & infra': { so: 'Amniga & Nidaamka', ar: 'الأمن والبنية' },

  // Navigation items
  Dashboard: { so: 'Bogga Hore', ar: 'لوحة التحكم' },
  'Owner Live Pulse': { so: 'Xogta Tooska ah', ar: 'نبض المالك المباشر' },
  'Demo Requests': { so: 'Codsiyada Macaamiisha', ar: 'طلبات التجربة والعملاء' },
  Orders: { so: 'Dalabaadka', ar: 'الطلبات' },
  'Menu Management': { so: 'Liiska Cuntada', ar: 'إدارة القائمة' },
  Categories: { so: 'Qaybaha', ar: 'التصنيفات' },
  'Tables & Floor Plans': { so: 'Miisaska', ar: 'الطاولات' },
  Reservations: { so: 'Ballansashada Miisaska', ar: 'الحجوزات' },
  Promotions: { so: 'Qiimo-dhimista & Promos', ar: 'العروض والخصومات' },
  'Staff Management': { so: 'Shaqaalaha', ar: 'الموظفون' },
  Customers: { so: 'Macaamiisha', ar: 'العملاء' },
  Inventory: { so: 'Bakhaarka', ar: 'المخزون' },
  Suppliers: { so: 'Alaab-qeybiyeyaasha', ar: 'الموردون' },
  'Purchase Orders': { so: 'Dalabaadka Iibka', ar: 'أوامر الشراء' },
  Expenses: { so: 'Kharashaadka', ar: 'المصروفات' },
  Reports: { so: 'Warbixinaha', ar: 'التقارير' },
  'Data Import': { so: 'Soo Gelinta Xogta', ar: 'استيراد البيانات' },
  'Recycle Bin': { so: 'Qashin-qubka (Restore)', ar: 'سلة المحذوفات' },
  Settings: { so: 'Dejinta', ar: 'الإعدادات' },
  Notifications: { so: 'Ogeysiisyada', ar: 'الإشعارات' },
  'My Profile': { so: 'Xogtayda', ar: 'ملفي الشخصي' },
  Tables: { so: 'Miisaska', ar: 'الطاولات' },
  'New Sale': { so: 'Iib Cusub', ar: 'بيع جديد' },
  'Active Orders': { so: 'Dalabaadka Furan', ar: 'الطلبات النشطة' },
  Bills: { so: 'Biilasha', ar: 'الفواتير' },
  'Payment Processing': { so: 'Lacag-bixinta', ar: 'معالجة الدفع' },
  Transactions: { so: 'Dhaqdhaqaaqa Lacagta', ar: 'المعاملات' },
  Receipts: { so: 'Rasiidhada', ar: 'الإيصالات' },
  Refunds: { so: 'Celinta Lacagta', ar: 'المرتجعات' },
  'Shift Management': { so: 'Maamulka Shift-ka', ar: 'إدارة الوردية' },
  'New Order': { so: 'Dalab Cusub', ar: 'طلب جديد' },
  'My Orders': { so: 'Dalabaadkayga', ar: 'طلباتي' },
  'Kitchen Status': { so: 'Xaaladda Jikada', ar: 'حالة المطبخ' },
  'Live Orders': { so: 'Dalabaadka Nool', ar: 'الطلبات المباشرة' },
  'Order History': { so: 'Taariikhda Dalabaadka', ar: 'سجل الطلبات' },
  'Menu Availability': { so: 'Helitaanka Cuntada', ar: 'توافر القائمة' },
  'HQ Fleet Overview': { so: 'Guudmarka Laamaha', ar: 'نظرة عامة للمجموعة' },
  'Multi-Branch Fleet': { so: 'Laamaha', ar: 'الفروع' },
  'Active POS Fleet': { so: 'Qalabka POS', ar: 'أجهزة نقاط البيع' },
  'Global Revenues': { so: 'Dakhliga Guud', ar: 'الإيرادات العامة' },
  'Tax Filings': { so: 'Canshuuraha', ar: 'الضرائب' },
  'Mobile Money Portals': { so: 'ZAAD & eDahab', ar: 'الدفع الإلكتروني' },
  'SaaS Subscription': { so: 'Shatiga & Rukhsadda', ar: 'الاشتراك' },
  'Central Menu Push': { so: 'Midowga Qiimaha', ar: 'توحيد القائمة' },
  'Global Staff & RBAC': { so: 'Shaqaalaha Guud', ar: 'الموظفون والصلاحيات' },
  'Master Supply Chain': { so: 'Bakhaarka Guud', ar: 'المخزون الموحد' },
  'Audit & Anti-Fraud': { so: 'Hanti-dhawrka', ar: 'التدقيق ومكافحة الاحتيال' },
  'Cloud Telemetry': { so: 'Xaaladda Server-ka', ar: 'حالة النظام' },
  'Platform Controls': { so: 'Dejinta Guud', ar: 'إعدادات المنصة' },
  Logout: { so: 'Ka Bax', ar: 'تسجيل الخروج' },
  'Search…': { so: 'Raadi…', ar: 'بحث…' },
};

export function translateDashboardLabel(label: string, lang: DashboardLang): string {
  if (lang === 'en') return label;
  return DICT[label]?.[lang] ?? label;
}
