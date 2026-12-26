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
    isRtl: lang === 'ar',
  };
}

const DICT: Record<string, { so: string; ar: string }> = {
  // Navigation Groups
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

  // Navigation Items & Page Titles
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

  // Topbar, Shell & Common Actions
  Logout: { so: 'Ka Bax', ar: 'تسجيل الخروج' },
  'Sign out': { so: 'Ka Bax', ar: 'تسجيل الخروج' },
  'Sign out?': { so: 'Ma ka baxaysaa?', ar: 'هل تريد تسجيل الخروج؟' },
  'Search…': { so: 'Raadi…', ar: 'بحث…' },
  Alerts: { so: 'Ogeysiis', ar: 'التنبيهات' },
  'Live sync': { so: 'Toos u xidhan', ar: 'مزامنة مباشرة' },
  'Connecting…': { so: 'Xidhmayaa…', ar: 'جارٍ الاتصال…' },
  Offline: { so: 'Internet la’aan', ar: 'غير متصل' },
  'Ping Team': { so: 'Fariin Kooxda', ar: 'تنبيه الفريق' },
  Refresh: { so: 'Cusboonaysii', ar: 'تحديث' },
  Export: { so: 'Soo Deji', ar: 'تصدير' },
  Save: { so: 'Kaydi', ar: 'حفظ' },
  'Save changes': { so: 'Kaydi isbeddelada', ar: 'حفظ التغييرات' },
  Cancel: { so: 'Jooji', ar: 'إلغاء' },
  Delete: { so: 'Tirtir', ar: 'حذف' },
  Restore: { so: 'Soo Celi', ar: 'استعادة' },
  Edit: { so: 'Wax ka beddel', ar: 'تعديل' },
  Add: { so: 'Ku dar', ar: 'إضافة' },
  Create: { so: 'Abuur', ar: 'إنشاء' },
  Confirm: { so: 'Xaqiiji', ar: 'تأكيد' },
  Close: { so: 'Xidh', ar: 'إغلاق' },
  Print: { so: 'Daabac', ar: 'طباعة' },
  'Try again': { so: 'Isku day mar kale', ar: 'حاول مرة أخرى' },
  'Could not load data': { so: 'Xogta lama soo gelin karin', ar: 'تعذر تحميل البيانات' },
  Loading: { so: 'Soo gelinayaa', ar: 'جارٍ التحميل' },
  'Synced live': { so: 'Toos u xidhan', ar: 'متزامن مباشرة' },
  'Live Metric': { so: 'Xog Toos ah', ar: 'مؤشر مباشر' },
  'Alert / Flow': { so: 'Digniin / Socod', ar: 'تنبيه / تدفق' },
  Verified: { so: 'La xaqiijiyay', ar: 'تم التحقق' },
  Telemetry: { so: 'Xogta Nidaamka', ar: 'بيانات النظام' },
  All: { so: 'Dhammaan', ar: 'الكل' },
  Active: { so: 'Shaqaynaya', ar: 'نشط' },
  Suspended: { so: 'La hakiyay', ar: 'موقوف' },
  Pending: { so: 'Sugaya', ar: 'قيد الانتظار' },
  Completed: { so: 'Dhammaaday', ar: 'مكتمل' },
  Cancelled: { so: 'La joojiyay', ar: 'ملغي' },
  Available: { so: 'Diyaar ah', ar: 'متاح' },
  Unavailable: { so: 'Ma yaallo', ar: 'غير متاح' },
  Occupied: { so: 'La fadhiyaa', ar: 'مشغول' },

  // Shared POS Pages: ProfilePage, RecycleBinPage, PosTerminalSettingsPage, OwnerPulsePage, PromotionsPage, ReservationsPage
  'Employee Pass & Security': { so: 'Aqoonsiga Shaqaalaha & Amniga', ar: 'بطاقة الموظف والأمان' },
  'Manage your personal identity, photo, password, and two-factor security.': {
    so: 'Maamul xogtaada shakhsiga ah, sawirka, password-ka, iyo amniga 2FA.',
    ar: 'إدارة هويتك الشخصية وصورتك وكلمة المرور والمصادقة الثنائية.',
  },
  'Upload photo': { so: 'Geli sawir', ar: 'رفع صورة' },
  'Change photo': { so: 'Beddel sawirka', ar: 'تغيير الصورة' },
  'Remove photo': { so: 'Ka saar sawirka', ar: 'إزالة الصورة' },
  'Personal Details': { so: 'Xogta Shakhsiga ah', ar: 'البيانات الشخصية' },
  'Change Password': { so: 'Beddel Password-ka', ar: 'تغيير كلمة المرور' },
  'Two-Factor Authentication (2FA)': { so: 'Xaqiijinta Laba-Tallaabo (2FA)', ar: 'المصادقة الثنائية (2FA)' },
  'Active Session & Preferences': { so: 'Fadhiga Hadda & Dooqyada', ar: 'الجلسة الحالية والتفضيلات' },
  'Recently Deleted & Recovery': { so: 'Wixii la Tirtiray & Soo Celinta', ar: 'المحذوفات الأخيرة والاستعادة' },
  'Restore accidentally deleted orders, menu items, categories, tables, customers, inventory, suppliers, expenses, and staff — or permanently purge them.': {
    so: 'Soo celi dalabaadka, cuntada, qaybaha, miisaska, macaamiisha, bakhaarka, kharashaadka, iyo shaqaalaha la tirtiray.',
    ar: 'استعد الطلبات والأصناف والتصنيفات والطاولات والعملاء والمخزون والموردين والمصروفات والموظفين المحذوفين، أو احذفهم نهائياً.',
  },
  'Empty Bin': { so: 'Faaruqi Qashin-qubka', ar: 'إفراغ السلة' },
  'Restore selected': { so: 'Soo celi kuwa la doortay', ar: 'استعادة المحدد' },
  'Recycle Bin is empty': { so: 'Qashin-qubku wuu madhan yahay', ar: 'سلة المحذوفات فارغة' },
  'Terminal & Shift Preferences': { so: 'Dejinta POS & Shift-ka', ar: 'إعدادات نقطة البيع والوردية' },
  'Cashier Terminal Settings': { so: 'Dejinta Qalabka Cashier-ka', ar: 'إعدادات نقطة بيع الكاشير' },
  'Waiter Terminal Settings': { so: 'Dejinta Qalabka Waiter-ka', ar: 'إعدادات جهاز النادل' },
  'Kitchen Display Settings': { so: 'Dejinta Shaashadda Jikada', ar: 'إعدادات شاشة المطبخ' },
  'Active Theme': { so: 'Muuqaalka Hadda', ar: 'المظهر النشط' },
  'Audio Alerts': { so: 'Codka Ogeysiiska', ar: 'التنبيهات الصوتية' },
  'Receipt Paper': { so: 'Cabirka Rasiidhka', ar: 'ورق الإيصالات' },
  'Default Tender': { so: 'Habka Lacagta', ar: 'طريقة الدفع الافتراضية' },
  'Default Order': { so: 'Nooca Dalabka', ar: 'نوع الطلب الافتراضي' },
  'Floor Refresh': { so: 'Cusboonaysiinta Miisaska', ar: 'تحديث الصالة' },
  'Reset defaults': { so: 'Ku celi sidii hore', ar: 'استعادة الافتراضي' },
  'Real-time USD & SLSH revenue, active floor orders, open cashier shifts, and instant anti-fraud alerts designed for phone & desktop.': {
    so: 'Dakhliga tooska ah (USD & SLSH), dalabaadka furan, shifts-ka, iyo digniinaha amniga.',
    ar: 'الإيرادات المباشرة والطلبات النشطة وورديات الكاشير وتنبيهات مكافحة الاحتيال لحظة بلحظة.',
  },
  "Today's Gross Sales": { so: 'Iibka Guud ee Maanta', ar: 'إجمالي مبيعات اليوم' },
  "Today's Net Sales": { so: 'Iibka Saafiga ah ee Maanta', ar: 'صافي مبيعات اليوم' },
  'Cash Collected': { so: 'Kaashka la Qabtay', ar: 'النقد المحصل' },
  'Collected Payments': { so: 'Lacagta la Qabtay', ar: 'المدفوعات المحصلة' },
  'ZAAD / eDahab': { so: 'ZAAD / eDahab', ar: 'الدفع الإلكتروني' },
  'Active Floor Orders': { so: 'Dalabaadka Miisaska', ar: 'طلبات الصالة النشطة' },
  'Active Floor & Shifts': { so: 'Miisaska & Shifts-ka Furan', ar: 'الصالة والورديات النشطة' },
  'Shift & Cash Snapshot': { so: 'Xaaladda Shift-ka & Kaashka', ar: 'ملخص الوردية والنقد' },
  'Zero refunds, voids, or cancellations today': {
    so: 'Maanta ma jiraan wax lacag celin ah ama dalab la joojiyay',
    ar: 'لا توجد مرتجعات أو إلغاءات اليوم',
  },
  'SomBill AI · Anti-Fraud & Daily Brief': {
    so: 'SomBill AI · Warbixinta Amniga & Maalinta',
    ar: 'SomBill AI · تقرير الأمان والملخص اليومي',
  },
  'Promotions & Happy Hour': { so: 'Qiimo-dhimista & Promos', ar: 'العروض والساعات السعيدة' },
  'Create discount codes, happy hour pricing, and automatic combos.': {
    so: 'Abuur koodhadhka qiimo-dhimista, saacadaha farxadda, iyo dalabyada gaarka ah.',
    ar: 'إنشاء أكواد الخصم وأسعار الساعات السعيدة والعروض التلقائية.',
  },
  'New Promotion': { so: 'Promo Cusub', ar: 'عرض جديد' },
  'Table Reservations': { so: 'Ballansashada Miisaska', ar: 'حجوزات الطاولات' },
  'Book tables in advance, manage guest arrivals, and seat reservations.': {
    so: 'Horay u qabso miisaska, maamul imaatinka martida, una fariisi.',
    ar: 'حجز الطاولات مسبقاً وإدارة وصول الضيوف وتسكينهم.',
  },
  'New Reservation': { so: 'Ballan Cusub', ar: 'حجز جديد' },
  'New customer': { so: 'Macmiil cusub', ar: 'عميل جديد' },
  Name: { so: 'Magaca', ar: 'الاسم' },
  Phone: { so: 'Telefoonka', ar: 'الهاتف' },

  // Kitchen & Stations
  Kitchen_Station: { so: 'Jikada', ar: 'المطبخ' },
  Grill: { so: 'Solay / Grill', ar: 'الشواية' },
  Bar: { so: 'Cabitaanka / Bar', ar: 'المشروبات' },
  Bakery: { so: 'Rootiga / Bakery', ar: 'المخبز' },
  'All Stations': { so: 'Dhammaan Qaybaha', ar: 'جميع الأقسام' },
  'Dine-in': { so: 'Gudaha', ar: 'محلي' },
  Takeaway: { so: 'Qaadasho', ar: 'سفري' },
  'Sound on': { so: 'Codku wuu shidan yahay', ar: 'الصوت مفعل' },
  Muted: { so: 'Codku wuu xidhan yahay', ar: 'صامت' },
  'New / Queued': { so: 'Cusub / Sugaya', ar: 'جديد / بالانتظار' },
  Preparing: { so: 'Karinaya', ar: 'قيد التحضير' },
  'Ready for pickup': { so: 'Diyaar u ah qaadis', ar: 'جاهز للتسليم' },
  Served: { so: 'La geeyay', ar: 'تم التقديم' },
  NEW: { so: 'CUSUB', ar: 'جديد' },
  ACCEPTED: { so: 'LA AQBALAY', ar: 'مقبول' },
  PREPARING: { so: 'KARINAYA', ar: 'قيد التحضير' },
  READY: { so: 'DIYAAR', ar: 'جاهز' },
  Accept: { so: 'Aqbal', ar: 'قبول' },
  'Start Cooking': { so: 'Bilow Karinta', ar: 'بدء التحضير' },
  'Mark Ready': { so: 'Diyaar Ka Dhig', ar: 'تحديد كجاهز' },
  'Print KOT': { so: 'Daabac KOT', ar: 'طباعة تذكرة المطبخ' },
  'No new tickets': { so: 'Dalab cusub ma jiro', ar: 'لا توجد طلبات جديدة' },
  'Accepted tickets appear here': { so: 'Dalabaadka la aqbalay halkan ayay soo galaan', ar: 'تظهر الطلبات المقبولة هنا' },
  'Nothing on the stove': { so: 'Waxba dabka kuma saarna', ar: 'لا يوجد شيء قيد الطهي' },
  'Nothing ready for pickup': { so: 'Wax diyaar ah ma jiraan', ar: 'لا يوجد شيء جاهز للاستلام' },
  'Served today': { so: 'La geeyay maanta', ar: 'تم تقديمه اليوم' },
  'Ready (not picked up)': { so: 'Diyaar (aan la qaadin)', ar: 'جاهز (لم يُستلم)' },
  'Still in queue': { so: 'Weli sugaya', ar: 'لا يزال في الانتظار' },
  'In stock': { so: 'Yaalla', ar: 'متوفر' },
  'Sold out today': { so: 'Dhammaaday maanta', ar: 'نفد اليوم' },
  Prices: { so: 'Qiimaha', ar: 'الأسعار' },
  'Set by manager': { so: 'Maamulaha ayaa dejiya', ar: 'يحددها المدير' },
  'Oldest Ticket': { so: 'Dalabkii ugu horreeyay', ar: 'أقدم طلب' },
  'Every new ticket appears here instantly. Accept, cook and mark ready — waiters see each step live.': {
    so: 'Dalab kasta oo cusub isla markiiba halkan ayuu ka soo muuqdaa. Aqbal, kari, oo diyaar ka dhig.',
    ar: 'يظهر كل طلب جديد هنا فوراً. اقبله وابدأ التحضير وحدده كجاهز ليراه النادل مباشرة.',
  },
  'Accept new tickets, track cooking, and tell waiters the moment food is ready for pickup.': {
    so: 'Aqbal dalabaadka cusub, la soco karinta, una sheeg kabalyeeriga marka cuntadu diyaar tahay.',
    ar: 'اقبل الطلبات الجديدة، وتابع التحضير، وأبلغ النادل فور جاهزية الطعام.',
  },
  'Tickets the kitchen finished or cancelled. The history is kept for every shift.': {
    so: 'Dalabaadka jikadu dhammaysay ama la joojiyay. Taariikhda shift kasta waa la kaydiyaa.',
    ar: 'الطلبات التي أنهى المطبخ تحضيرها أو ألغيت. يتم حفظ السجل لكل وردية.',
  },
  'Switch an item off when it runs out. Waiters and QR guests stop seeing it right away.': {
    so: 'Dami cuntada marka ay dhammaato. Kabalyeeriga iyo macaamiishu isla markiiba ma arkayaan.',
    ar: 'أوقف الصنف عند نفاده. سيتوقف النادل وعملاء QR عن رؤيته فوراً.',
  },
  'Next up': { so: 'Kuwa xiga', ar: 'الطلبات القادمة' },
  'No new tickets waiting': { so: 'Dalab cusub ma sugayo', ar: 'لا توجد طلبات جديدة بالانتظار' },
  'New orders from Waiter POS, Cashier, and QR tables appear here instantly.': {
    so: 'Dalabaadka cusub ee Waiter-ka, Cashier-ka, iyo QR halkan ayay toos uga soo muuqdaan.',
    ar: 'تظهر الطلبات الجديدة من النادل والكاشير وطاولات QR هنا فوراً.',
  },
  'Nothing waiting for pickup': { so: 'Wax sugaya qaadis ma jiraan', ar: 'لا يوجد شيء بانتظار التسليم' },
  'Mark a ticket Ready and the waiter is notified.': {
    so: 'Markaad Diyaar ka dhigto dalabka, kabalyeeriga waa la ogeysiiyaa.',
    ar: 'حدد الطلب كجاهز وسيتم إشعار النادل فوراً.',
  },
  'Sold out': { so: 'Dhammaaday', ar: 'نفد' },
  'All items': { so: 'Dhammaan alaabta', ar: 'جميع الأصناف' },
  'No menu items found': { so: 'Cunto lama helin', ar: 'لم يتم العثور على أصناف' },
  'Try clearing your search or category filter.': {
    so: 'Isku day inaad nadiifiso raadinta ama qaybta.',
    ar: 'حاول مسح البحث أو تغيير التصنيف.',
  },
  New: { so: 'Cusub', ar: 'جديد' },
  Cooking: { so: 'Karinaya', ar: 'قيد الطهي' },
  Ready: { so: 'Diyaar', ar: 'جاهز' },

  // Cashier Dashboard & POS
  'Live sales, drawer collections, mobile money verification, and active counter orders.': {
    so: 'Iibka tooska ah, lacagta sanduuqa, xaqiijinta ZAAD/eDahab, iyo dalabaadka furan.',
    ar: 'المبيعات المباشرة وتحصيل الصندوق وتأكيد الدفع الإلكتروني والطلبات النشطة.',
  },
  '1. Select Table & Add Items → 2. Preview & Print Receipt → 3. Choose Zaad, e-Dahab or Cash & Confirm.': {
    so: '1. Dooro Miis & Cunto → 2. Eeg / Daabac Rasiidhka → 3. Dooro Zaad, e-Dahab ama Kaash & Xaqiiji.',
    ar: '1. اختر الطاولة والأصناف ← 2. معاينة وطباعة الإيصال ← 3. اختر طريقة الدفع وأكّد.',
  },
  'All open orders from waiters and the counter, updated live.': {
    so: 'Dhammaan dalabaadka furan ee kabalyeeriga iyo counter-ka oo toos u cusboonaada.',
    ar: 'جميع الطلبات المفتوحة من النادل والكاونتر محدثة لحظياً.',
  },
  'Balances are calculated from recorded payments.': {
    so: 'Haraaga waxaa laga xisaabiyaa lacagaha la diiwaangeliyay.',
    ar: 'يتم احتساب الأرصدة من المدفوعات المسجلة.',
  },
  'Take full, partial and split payments. Every payment is recorded once, even if the button is pressed twice.': {
    so: 'Qaado lacag dhammaystiran, qayb ah, ama la qaybiyay.',
    ar: 'استلم دفعات كاملة أو جزئية أو مقسمة بأمان.',
  },
  'Every payment and refund. The history is permanent — nothing can be deleted.': {
    so: 'Lacag-bixin kasta iyo celin kasta. Taariikhdu waa mid joogto ah.',
    ar: 'كل عملية دفع واسترداد. السجل دائم ولا يمكن حذفه.',
  },
  'Direct hardware thermal printing (USB, Serial, Bluetooth, LAN) and system driver receipts. Reprints are counted and marked.': {
    so: 'Daabacaadda tooska ah ee rasiidhada 80mm/58mm.',
    ar: 'طباعة حرارية مباشرة للإيصالات عبر USB وBluetooth والشبكة.',
  },
  'Refunds never delete the original payment: each is a separate, audited record.': {
    so: 'Celinta lacagtu ma tirtirto lacagtii hore: mid walba waa diiwaan gaar ah.',
    ar: 'المرتجعات لا تحذف الدفعة الأصلية: كل عملية مسجلة ومُدققة.',
  },
  'Your cash drawer session: opening float, cash in and out, and reconciliation at close.': {
    so: 'Fadhiga sanduuqa lacagta: furitaanka, gelinta/bixinta kaashka, iyo xidhitaanka.',
    ar: 'جلسة الصندوق: الرصيد الافتتاحي والإيداع والسحب والمطابقة عند الإغلاق.',
  },
  'Gross sales': { so: 'Iibka Guud', ar: 'إجمالي المبيعات' },
  Collected: { so: 'La Qabtay', ar: 'المحصل' },
  Cash: { so: 'Kaash', ar: 'نقدي' },
  Card: { so: 'Kaar', ar: 'بطاقة' },
  'Mobile money': { so: 'Lacagta Mobaylka', ar: 'الدفع الإلكتروني' },
  'Mobile money (verified)': { so: 'ZAAD / eDahab (la xaqiijiyay)', ar: 'الدفع الإلكتروني (مؤكد)' },
  'Awaiting verification': { so: 'Sugaya xaqiijin', ar: 'بانتظار التأكيد' },
  'Average transaction': { so: 'Celceliska Iibka', ar: 'متوسط المعاملة' },
  'Paid orders': { so: 'Dalabaadka la bixiyay', ar: 'الطلبات المدفوعة' },
  'Partially paid': { so: 'Qayb la bixiyay', ar: 'مدفوعة جزئياً' },
  'Unpaid orders': { so: 'Aan la bixin', ar: 'غير مدفوعة' },
  'Open orders': { so: 'Dalabaadka furan', ar: 'الطلبات المفتوحة' },
  'Unpaid / partial': { so: 'Aan la bixin / qayb', ar: 'غير مدفوع / جزئي' },
  'Ready to serve': { so: 'Diyaar u ah keenis', ar: 'جاهز للتقديم' },
  'Open queue value': { so: 'Qiimaha dalabaadka furan', ar: 'قيمة الطلبات المفتوحة' },
  'Recent transactions': { so: 'Dhaqdhaqaaqyadii u dambeeyay', ar: 'أحدث المعاملات' },
  'Recent orders': { so: 'Dalabaadkii u dambeeyay', ar: 'أحدث الطلبات' },
  'No transactions yet': { so: 'Weli dhaqdhaqaaq ma jiro', ar: 'لا توجد معاملات بعد' },
  'No orders': { so: 'Dalab ma jiro', ar: 'لا توجد طلبات' },
  'No active orders': { so: 'Dalab furan ma jiro', ar: 'لا توجد طلبات نشطة' },
  'No products found': { so: 'Alaab lama helin', ar: 'لم يتم العثور على أصناف' },
  'Payment pending': { so: 'Lacag sugaysa', ar: 'دفع معلق' },
  Unpaid: { so: 'Aan la bixin', ar: 'غير مدفوع' },
  Paid: { so: 'La bixiyay', ar: 'مدفوع' },
  'No bills here': { so: 'Biil kama jiro', ar: 'لا توجد فواتير هنا' },
  'Select a bill': { so: 'Dooro biil', ar: 'اختر فاتورة' },
  'Total Tables': { so: 'Wadarta Miisaska', ar: 'إجمالي الطاولات' },
  'Occupied / Active': { so: 'La fadhiyaa / Furan', ar: 'مشغولة / نشطة' },
  'Bill Requested': { so: 'Biil la codsaday', ar: 'تم طلب الفاتورة' },
  'Open Floor Balance': { so: 'Haraaga Miisaska', ar: 'رصيد الصالة المفتوح' },
  'Receipts issued': { so: 'Rasiidhada la jaray', ar: 'الإيصالات الصادرة' },
  'Total prints': { so: 'Wadarta Daabacaadda', ar: 'إجمالي الطباعة' },
  'Settled total': { so: 'Wadarta la xidhay', ar: 'الإجمالي المسوى' },
  'Total refunded': { so: 'Wadarta la celiyay', ar: 'إجمالي المرتجعات' },
  'Awaiting approval': { so: 'Sugaya oggolaansho', ar: 'بانتظار الموافقة' },
  'Pending value': { so: 'Qiimaha sugaya', ar: 'القيمة المعلقة' },
  'Audited records': { so: 'Diiwaanada la hubiyay', ar: 'السجلات المدققة' },
  'Open shift': { so: 'Fur Shift-ka', ar: 'فتح الوردية' },
  'Close shift': { so: 'Xidh Shift-ka', ar: 'إغلاق الوردية' },
  'Shift history': { so: 'Taariikhda Shift-ka', ar: 'سجل الورديات' },
  'No closed shifts yet': { so: 'Weli shift xidhan ma jiro', ar: 'لا توجد ورديات مغلقة بعد' },
  'WhatsApp Z-Report': { so: 'Z-Report WhatsApp', ar: 'تقرير Z عبر واتساب' },
  'Export X-Report': { so: 'Soo Deji X-Report', ar: 'تصدير تقرير X' },
  'Z-Report': { so: 'Z-Report', ar: 'تقرير Z' },
  WhatsApp: { so: 'WhatsApp', ar: 'واتساب' },
  'New sale': { so: 'Iib Cusub', ar: 'بيع جديد' },
  Payments: { so: 'Lacag-bixinta', ar: 'المدفوعات' },

  // Waiter Dashboard & Floor Service
  'Take table orders, monitor kitchen readiness, and request bills in real time across the dining floor.': {
    so: 'Qaado dalabaadka miisaska, la soco diyaarinta jikada, oo codso biilasha si toos ah.',
    ar: 'استلم طلبات الطاولات وتابع جاهزية المطبخ واطلب الفواتير لحظياً في الصالة.',
  },
  'Live floor plan. Status comes from open orders and payments.': {
    so: 'Khariidadda miisaska oo toos ah. Xaaladdu waxay ka timaaddaa dalabaadka furan.',
    ar: 'مخطط الصالة المباشر. تتحدث الحالة تلقائياً من الطلبات والمدفوعات.',
  },
  'Orders you opened. Updates arrive live from the kitchen and cashier.': {
    so: 'Dalabaadka aad furtay. Cusboonaysiintu toos ayay uga timaaddaa jikada iyo cashier-ka.',
    ar: 'الطلبات التي أنشأتها. تصلك التحديثات مباشرة من المطبخ والكاشير.',
  },
  'Live preparation progress. Only kitchen staff change preparation status.': {
    so: 'Horumarka karinta oo toos ah. Shaqaalaha jikada uun baa beddeli kara xaaladda.',
    ar: 'تقدم التحضير المباشر. طاقم المطبخ فقط يحدّث حالة التحضير.',
  },
  'Request bills and follow the cashier’s progress. Payments are recorded only by the cashier.': {
    so: 'Codso biilasha oo la soco lacag-bixinta cashier-ka.',
    ar: 'اطلب الفواتير وتابع التحصيل. يتم تسجيل المدفوعات بواسطة الكاشير فقط.',
  },
  'Live menu set by your manager. Prices and availability update automatically.': {
    so: 'Liiska cuntada oo maamuluhu dejiyay. Qiimaha iyo helitaanku toos ayay u cusboonaadaan.',
    ar: 'القائمة المباشرة المحددة من المدير. الأسعار والتوافر يتحدثان تلقائياً.',
  },
  'Real-time kitchen ready pings, table calls, QR orders, and payment confirmations.': {
    so: 'Ogeysiisyada tooska ah ee jikada, miisaska, dalabaadka QR, iyo lacag-bixinta.',
    ar: 'تنبيهات جاهزية المطبخ وطلبات الطاولات وQR وتأكيدات الدفع لحظياً.',
  },
  'View Tables': { so: 'Eeg Miisaska', ar: 'عرض الطاولات' },
  'View My Orders': { so: 'Eeg Dalabaadkayga', ar: 'عرض طلباتي' },
  'Request Bill': { so: 'Codso Biilka', ar: 'طلب الفاتورة' },
  'Start shift': { so: 'Bilow Shift-ka', ar: 'بدء الوردية' },
  'End shift': { so: 'Dhamee Shift-ka', ar: 'إنهاء الوردية' },
  'Needs cleaning': { so: 'Nadiifin u baahan', ar: 'تحتاج تنظيف' },
  'Total seats': { so: 'Wadarta Kuraasta', ar: 'إجمالي المقاعد' },
  'Select a table': { so: 'Dooro miis', ar: 'اختر طاولة' },
  'No tables configured': { so: 'Miis laguma darin', ar: 'لا توجد طاولات مضافة' },
  'Queued / accepted': { so: 'Sugaya / La aqbalay', ar: 'بالانتظار / مقبول' },
  'Order value': { so: 'Qiimaha Dalabka', ar: 'قيمة الطلبات' },
  'No orders here': { so: 'Dalab kama jiro', ar: 'لا توجد طلبات هنا' },
  'Open unpaid bills': { so: 'Biilasha furan', ar: 'الفواتير المفتوحة' },
  'Bill requested': { so: 'Biil la codsaday', ar: 'تم طلب الفاتورة' },
  'Total due on floor': { so: 'Lacagta miisaska ku maqan', ar: 'المستحق في الصالة' },
  'Open bills': { so: 'Biilasha furan', ar: 'الفواتير المفتوحة' },
  'No open orders': { so: 'Dalab furan ma jiro', ar: 'لا توجد طلبات مفتوحة' },
  'Unread alerts': { so: 'Ogeysiisyada cusub', ar: 'تنبيهات غير مقروءة' },
  'Total feed': { so: 'Wadarta Ogeysiisyada', ar: 'إجمالي التنبيهات' },
  'Kitchen & orders': { so: 'Jikada & Dalabaadka', ar: 'المطبخ والطلبات' },
  'Payments & floor': { so: 'Lacagaha & Miisaska', ar: 'المدفوعات والصالة' },
  'No products': { so: 'Alaab ma jirto', ar: 'لا توجد أصناف' },

  // Manager Dashboard & Operations
  'Business Control Center': { so: 'Xarunta Maamulka Ganacsiga', ar: 'مركز إدارة الأعمال' },
  'Real-time revenue, floor occupancy, stock health, and staff activity directly from recorded orders and payments.': {
    so: 'Dakhliga tooska ah, miisaska, xaaladda bakhaarka, iyo dhaqdhaqaaqa shaqaalaha.',
    ar: 'الإيرادات المباشرة وإشغال الطاولات وحالة المخزون ونشاط الموظفين لحظة بلحظة.',
  },
  'Payments collected': { so: 'Lacagaha la qabtay', ar: 'المدفوعات المحصلة' },
  'Outstanding balances': { so: 'Deynta / Haraaga maqan', ar: 'الأرصدة المستحقة' },
  'Total orders': { so: 'Wadarta Dalabaadka', ar: 'إجمالي الطلبات' },
  'Avg order value': { so: 'Celceliska Dalabka', ar: 'متوسط قيمة الطلب' },
  'Tables in use': { so: 'Miisaska la fadhiyo', ar: 'الطاولات المشغولة' },
  'Tables in use — Live floor': { so: 'Miisaska shaqaynaya — Toos', ar: 'الطاولات المشغولة — مباشر' },
  'Sales trend': { so: 'Isbeddelka Iibka', ar: 'اتجاه المبيعات' },
  'Sales by payment method': { so: 'Iibka habka lacag-bixinta', ar: 'المبيعات حسب طريقة الدفع' },
  'Products here appear instantly on Waiter and Cashier POS when available.': {
    so: 'Cuntadan isla markiiba waxay ka soo muuqataa Waiter iyo Cashier POS.',
    ar: 'تظهر الأصناف هنا فوراً على أجهزة النادل والكاشير عند توفرها.',
  },
  'Organise the menu. Display order controls how categories appear on POS.': {
    so: 'Habee qaybaha cuntada ee ka muuqda POS-ka.',
    ar: 'نظم القائمة. ترتيب العرض يحدد ظهور التصنيفات في نقطة البيع.',
  },
  'Customer profiles, purchase history and unpaid balances.': {
    so: 'Xogta macaamiisha, taariikhda iibka, iyo deynta (credit).',
    ar: 'ملفات العملاء وسجل المشتريات والأرصدة غير المدفوعة.',
  },
  'Branch audit log': { so: 'Diiwaanka Hanti-dhawrka (Audit)', ar: 'سجل التدقيق والرقابة' },
  'Audit events': { so: 'Dhaqdhaqaaqyada la diiwaangeliyay', ar: 'أحداث التدقيق' },
  'Edits & updates': { so: 'Wax-ka-beddelka', ar: 'التعديلات والتحديثات' },
  'Voids, refunds & deletes': { so: 'Tirtirista & Celinta', ar: 'الإلغاءات والمرتجعات والحذف' },
  'Daily sales': { so: 'Iibka Maalinlaha ah', ar: 'المبيعات اليومية' },
  'Weekly sales': { so: 'Iibka Toddobaadlaha ah', ar: 'المبيعات الأسبوعية' },
  'Monthly sales': { so: 'Iibka Bishii', ar: 'المبيعات الشهرية' },
  'Custom date range': { so: 'Xilli gaar ah', ar: 'فترة مخصصة' },
  'Product performance': { so: 'Waxqabadka Cuntada', ar: 'أداء الأصناف' },
  'Category performance': { so: 'Waxqabadka Qaybaha', ar: 'أداء التصنيفات' },
  'Cashier performance': { so: 'Waxqabadka Cashier-ka', ar: 'أداء الكاشير' },
  'Waiter performance': { so: 'Waxqabadka Kabalyeeriga', ar: 'أداء النادل' },
  'Table performance': { so: 'Waxqabadka Miisaska', ar: 'أداء الطاولات' },
  'Payment methods': { so: 'Hababka Lacag-bixinta', ar: 'طرق الدفع' },
  'Profit estimate': { so: 'Qiyaasta Faa’iidada', ar: 'تقدير الأرباح' },
  'Stock movements': { so: 'Dhaqdhaqaaqa Bakhaarka', ar: 'حركة المخزون' },
  'Cashier shifts & variance': { so: 'Shifts-ka & Kala duwanaanshaha', ar: 'ورديات الكاشير والفروقات' },
  'Starter Templates': { so: 'Liiska Diyaarka ah', ar: 'قوالب قائمة جاهزة' },
  'SomBill AI · Scan Menu': { so: 'SomBill AI · Sawirka Liiska', ar: 'SomBill AI · مسح القائمة' },
  'New product': { so: 'Cunto Cusub', ar: 'صنف جديد' },
  'Total categories': { so: 'Wadarta Qaybaha', ar: 'إجمالي التصنيفات' },
  'Active on POS': { so: 'Ka muuqda POS', ar: 'نشط في نقطة البيع' },
  'Linked menu items': { so: 'Cuntooyinka ku xidhan', ar: 'الأصناف المرتبطة' },
  Archived: { so: 'La kaydiyay', ar: 'مؤرشف' },
  'Active customers': { so: 'Macaamiisha firfircoon', ar: 'العملاء النشطون' },
  'VIP & regulars': { so: 'Macaamiisha VIP', ar: 'كبار العملاء VIP' },
  'Total purchases': { so: 'Wadarta Iibka', ar: 'إجمالي المشتريات' },
  'Outstanding balance': { so: 'Deynta taagan', ar: 'الرصيد المستحق' },
  'Reports & Analytics': { so: 'Warbixinaha & Falanqaynta', ar: 'التقارير والتحليلات' },
  'All figures are calculated from recorded orders, payments, expenses and stock movements.': {
    so: 'Dhammaan tirooyinka waxaa laga xisaabiyaa dalabaadka, lacagaha, kharashaadka, iyo bakhaarka.',
    ar: 'يتم احتساب جميع الأرقام من الطلبات والمدفوعات والمصروفات وحركة المخزون المسجلة.',
  },
  'Executive Z-Report': { so: 'Z-Report Guud', ar: 'تقرير Z التنفيذي' },
  'Export (PDF / Excel)': { so: 'Soo Deji (PDF / Excel)', ar: 'تصدير (PDF / Excel)' },
  'Sales & Revenue': { so: 'Iibka & Dakhliga', ar: 'المبيعات والإيرادات' },
  'Menu & Team': { so: 'Liiska & Shaqaalaha', ar: 'القائمة والفريق' },
  'Finance & Audit': { so: 'Maaliyadda & Hanti-dhawrka', ar: 'المالية والتدقيق' },
  'Operations & Stock': { so: 'Hawlaha & Bakhaarka', ar: 'العمليات والمخزون' },

  // Super Admin / Group HQ
  'Total multi-branch revenue': { so: 'Wadarta Dakhliga Laamaha', ar: 'إجمالي إيرادات الفروع' },
  'Total guest footfall': { so: 'Wadarta Macaamiisha', ar: 'إجمالي عدد الضيوف' },
  'Open registers · staff on duty': { so: 'Khasnadaha furan · Shaqaalaha shaqada', ar: 'الصناديق المفتوحة · الموظفون' },
  'Tax collected': { so: 'Canshuurta la ururiyay', ar: 'الضرائب المحصلة' },
  'Payment mix': { so: 'Hababka Lacag-bixinta', ar: 'توزيع طرق الدفع' },
  'Live fraud / void alerts': { so: 'Digniinaha Amniga & Tirtirista', ar: 'تنبيهات الأمان والإلغاءات' },
  'Security audit & anti-fraud stream': { so: 'Dhaqdhaqaaqa Amniga & Hanti-dhawrka', ar: 'سجل التدقيق ومكافحة الاحتيال' },
  'Central menu & price sync hub': { so: 'Xarunta Midowga Liiska & Qiimaha', ar: 'مركز توحيد القائمة والأسعار' },
  'No branches yet': { so: 'Weli laam laguma darin', ar: 'لا توجد فروع بعد' },
  'Add branch': { so: 'Ku dar Laan', ar: 'إضافة فرع' },
  'Multi-Branch Business': { so: 'Ganacsi Laamo Badan', ar: 'نشاط متعدد الفروع' },
  Open: { so: 'Fur', ar: 'فتح' },
  'Demo & Business Requests': { so: 'Codsiyada Ganacsiyada Cusub', ar: 'طلبات التجربة والعملاء' },
  'Every business request submitted on sombill.com lands here live. Verify leads, send real emails, and provision official login accounts (email & password).': {
    so: 'Codsi kasta oo laga soo buuxiyo sombill.com halkan ayuu toos ugu soo dhacaa.',
    ar: 'كل طلب عمل يُرسل عبر sombill.com يصل هنا مباشرة للتحقق وإنشاء الحسابات.',
  },
  'Total Requests': { so: 'Wadarta Codsiyada', ar: 'إجمالي الطلبات' },
  'New / Pending': { so: 'Cusub / Sugaya', ar: 'جديد / قيد الانتظار' },
  Contacted: { so: 'La xidhiidhay', ar: 'تم التواصل' },
  'Approved & Active': { so: 'La oggolaaday', ar: 'معتمد ونشط' },
  'Cancellations, refunds, large discounts, deletions and cash-drawer differences from every branch, with your review of each.': {
    so: 'Joojinta, celinta lacagta, qiimo-dhimista weyn, iyo farqiga khasnadaha ee laamaha oo dhan.',
    ar: 'الإلغاءات والمرتجعات والخصومات الكبيرة وفروقات الصندوق من جميع الفروع.',
  },
  'How events are flagged': { so: 'Sida digniinaha loo calaamadeeyo', ar: 'آلية رصد التنبيهات' },
  'Consolidated sales of the selected branches. Cancelled orders are excluded; amounts are in each branch\'s currency, with a group total in the reporting currency.': {
    so: 'Iibka guud ee laamaha la doortay oo laga reebay dalabaadka la joojiyay.',
    ar: 'المبيعات الموحدة للفروع المحددة باستثناء الطلبات الملغاة.',
  },
  'By branch': { so: 'Laan kasta', ar: 'حسب الفرع' },
  'Trend by branch': { so: 'Isbeddelka Laamaha', ar: 'الاتجاه حسب الفرع' },
  'Manage your SomBill plan, per-branch expiry dates, automatic lockouts, and SomBill AI feature access.': {
    so: 'Maamul qorshaha SomBill, taariikhda dhicitaanka laan kasta, iyo rukhsadda SomBill AI.',
    ar: 'إدارة خطة SomBill وتواريخ انتهاء الفروع والإغلاق التلقائي وصلاحية SomBill AI.',
  },
  'Platform Plan': { so: 'Qorshaha Nidaamka', ar: 'خطة المنصة' },
  Usage: { so: 'Isticmaalka', ar: 'الاستخدام' },
  'Branch Subscriptions & Feature Access': {
    so: 'Rukhsadaha Laamaha & Furaasha AI',
    ar: 'اشتراكات الفروع وصلاحيات الميزات',
  },
  'Set one price (or availability) for a dish across several branches at once. Dishes are matched by name; each change is written to the branch audit log.': {
    so: 'Hal qiimo u deji cuntooyinka dhammaan laamaha mar keliya.',
    ar: 'توحيد سعر أو توافر أي صنف عبر عدة فروع دفعة واحدة مع تسجيله في التدقيق.',
  },
  'Push a change': { so: 'Dir Isbeddelka', ar: 'تطبيق التغيير' },
  'Master dish list': { so: 'Liiska Guud ee Cuntooyinka', ar: 'القائمة الرئيسية للأصناف' },
  'Recent pushes': { so: 'Isbeddeladii u dambeeyay', ar: 'التحديثات الأخيرة' },
  'Roles are per branch: a person can be a cashier in one branch and a manager in another.': {
    so: 'Doorka shaqaaluhu waa laan gaar ah: qofku wuxuu laan ka noqon karaa cashier, laan kalena manager.',
    ar: 'الأدوار خاصة بكل فرع: يمكن للموظف أن يكون كاشير في فرع ومديراً في فرع آخر.',
  },
  'Tax collected per branch from its orders, and a register of which periods you have filed. SomBill records your filings; it does not submit them to the tax authority.': {
    so: 'Canshuurta laga ururiyay laan kasta iyo diiwaanka xilliyada la xareeyay.',
    ar: 'الضرائب المحصلة لكل فرع وسجل الإقرارات الضريبية.',
  },
  'Filing register': { so: 'Diiwaanka Canshuuraha', ar: 'سجل الإقرارات' },
  'Nothing to verify': { so: 'Wax la xaqiijiyo ma jiraan', ar: 'لا يوجد ما يحتاج للتأكيد' },
};

export function translateDashboardLabel(label: string, lang: DashboardLang): string {
  if (lang === 'en' || !label) return label;
  return DICT[label]?.[lang] ?? label;
}
