import { friendlyError, supabase } from '@sombill/api-client/supabase';
import type { OrderType, PaymentMethod, PreparationStation, TableShape, TaxCategory } from '@sombill/shared-types/types';

export type ImportEntity =
  | 'categories'
  | 'suppliers'
  | 'tables'
  | 'customers'
  | 'products'
  | 'inventory'
  | 'recipes'
  | 'expenses'
  | 'orders';

export type SourcePreset = 'odoo' | 'excel' | 'access' | 'pos' | 'paper';

export interface TargetFieldSpec {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
  aliases: string[];
}

export interface EntitySpec {
  id: ImportEntity;
  wave: 1 | 2 | 3 | 4;
  label: string;
  soLabel: string;
  description: string;
  fields: TargetFieldSpec[];
  sampleRow: Record<string, string | number>;
}

export const ENTITY_SPECS: EntitySpec[] = [
  {
    id: 'categories',
    wave: 1,
    label: 'Menu Categories',
    soLabel: 'Qaybaha Cuntada',
    description: 'Breakfast, Grills, Drinks, Desserts — import first so menu items auto-link.',
    fields: [
      { key: 'name', label: 'Category Name', required: true, aliases: ['name', 'category', 'categ_id', 'magaca', 'qaybta', 'title'] },
      { key: 'description', label: 'Description', aliases: ['description', 'desc', 'faahfaahin', 'notes'] },
      { key: 'display_order', label: 'Sort Order', aliases: ['display_order', 'sequence', 'order', 'sort', 'sida'] },
    ],
    sampleRow: { name: 'Somali Grills', description: 'Charcoal grilled meats & fish', display_order: 1 },
  },
  {
    id: 'suppliers',
    wave: 1,
    label: 'Suppliers & Vendors',
    soLabel: 'Alaab-qeybiyayaasha',
    description: 'Wholesale food, beverage & packaging vendors.',
    fields: [
      { key: 'name', label: 'Supplier Name', required: true, aliases: ['name', 'supplier', 'vendor', 'partner', 'display_name', 'magaca', 'shirkadda'] },
      { key: 'contact_person', label: 'Contact Person', aliases: ['contact_person', 'contact', 'child_ids/name', 'qofka'] },
      { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'tel', 'telephone', 'taleefan', 'number'] },
      { key: 'email', label: 'Email', aliases: ['email', 'mail', 'e-mail', 'iimayl'] },
      { key: 'address', label: 'Address', aliases: ['address', 'street', 'city', 'location', 'cinwaan', 'goobta'] },
      { key: 'notes', label: 'Notes / Opening Balance', aliases: ['notes', 'comment', 'balance', 'credit', 'deyn', 'xasuus'] },
    ],
    sampleRow: {
      name: 'Berbera Fresh Foods',
      contact_person: 'Abdirahman Ali',
      phone: '+252634401122',
      email: 'orders@berberafresh.so',
      address: 'Hargeisa Central Market',
      notes: 'Opening balance: $0.00',
    },
  },
  {
    id: 'tables',
    wave: 1,
    label: 'Tables & Floor Plan',
    soLabel: 'Miisaska Hoolka',
    description: 'Table numbers, seating capacity, section & floor.',
    fields: [
      { key: 'table_number', label: 'Table Number', required: true, aliases: ['table_number', 'table_no', 'number', 'no', 'tiro', 'miiska'] },
      { key: 'name', label: 'Table Label', aliases: ['name', 'label', 'title', 'magaca'] },
      { key: 'capacity', label: 'Seats / Capacity', aliases: ['capacity', 'seats', 'kuraasta', 'max_guests'] },
      { key: 'section', label: 'Section / Zone', aliases: ['section', 'zone', 'area', 'qaybta'] },
      { key: 'floor', label: 'Floor', aliases: ['floor', 'level', 'dabaqa'] },
      { key: 'shape', label: 'Shape (square/round/rect)', aliases: ['shape', 'qaabka'] },
    ],
    sampleRow: { table_number: 1, name: 'VIP-01', capacity: 6, section: 'Main Hall', floor: 'Ground', shape: 'square' },
  },
  {
    id: 'customers',
    wave: 1,
    label: 'Customers & Balances',
    soLabel: 'Macaamiisha & Deymaha',
    description: 'Regular diners, VIP accounts & historical credit notes.',
    fields: [
      { key: 'name', label: 'Customer Name', required: true, aliases: ['name', 'customer', 'partner', 'display_name', 'full_name', 'magaca'] },
      { key: 'phone', label: 'Phone', aliases: ['phone', 'mobile', 'tel', 'taleefan', 'whatsapp'] },
      { key: 'email', label: 'Email', aliases: ['email', 'e-mail', 'iimayl'] },
      { key: 'address', label: 'Address', aliases: ['address', 'street', 'city', 'cinwaan'] },
      { key: 'notes', label: 'Notes / Historical Credit', aliases: ['notes', 'comment', 'credit', 'debit', 'balance', 'deyn', 'xasuus'] },
    ],
    sampleRow: {
      name: 'Hodan Mohamed',
      phone: '+252634998877',
      email: 'hodan@example.com',
      address: 'Shaab Area, Hargeisa',
      notes: 'Legacy VIP balance: $45.00',
    },
  },
  {
    id: 'products',
    wave: 2,
    label: 'Menu Products & Prices',
    soLabel: 'Liiska Cuntada & Qiimaha',
    description: 'Dishes, drinks, prices, SKUs & kitchen stations (auto-creates missing categories).',
    fields: [
      { key: 'name', label: 'Product Name', required: true, aliases: ['name', 'product', 'item', 'item_name', 'dish', 'magaca', 'cuntada'] },
      { key: 'price', label: 'Selling Price', required: true, aliases: ['price', 'list_price', 'selling_price', 'unit_price', 'rate', 'qiimaha'] },
      { key: 'cost_price', label: 'Cost Price', aliases: ['cost_price', 'standard_price', 'cost', 'kharashka'] },
      { key: 'category', label: 'Category Name', aliases: ['category', 'categ_id', 'categ_id/name', 'group', 'qaybta'] },
      { key: 'sku', label: 'SKU / Code', aliases: ['sku', 'default_code', 'code', 'item_code', 'koodh'] },
      { key: 'barcode', label: 'Barcode', aliases: ['barcode', 'ean', 'upc'] },
      { key: 'preparation_station', label: 'Station (kitchen/bar/grill/bakery)', aliases: ['preparation_station', 'station', 'printer', 'jikada'] },
      { key: 'tax_category', label: 'Tax (standard/exempt)', aliases: ['tax_category', 'tax', 'vat', 'canshuur'] },
      { key: 'description', label: 'Description', aliases: ['description', 'description_sale', 'desc', 'faahfaahin'] },
    ],
    sampleRow: {
      name: 'Grilled Lamb Platter',
      price: 12.5,
      cost_price: 6.2,
      category: 'Somali Grills',
      sku: 'GRL-001',
      barcode: '6291000000012',
      preparation_station: 'grill',
      tax_category: 'standard',
      description: 'Served with spiced rice & salad',
    },
  },
  {
    id: 'inventory',
    wave: 2,
    label: 'Inventory & Opening Stock',
    soLabel: 'Bakhaarka & Kaydka',
    description: 'Raw ingredients & stock levels (records opening stock movements automatically).',
    fields: [
      { key: 'name', label: 'Ingredient / Stock Name', required: true, aliases: ['name', 'item', 'product', 'ingredient', 'magaca', 'alaabta'] },
      { key: 'quantity', label: 'Opening Quantity', aliases: ['quantity', 'qty', 'qty_available', 'on_hand', 'stock', 'tirada'] },
      { key: 'unit', label: 'Unit (kg, pcs, L)', aliases: ['unit', 'uom', 'uom_id/name', 'cutubka'] },
      { key: 'unit_cost', label: 'Unit Cost', aliases: ['unit_cost', 'standard_price', 'cost', 'qiimaha'] },
      { key: 'min_stock', label: 'Minimum Reorder Level', aliases: ['min_stock', 'reorder', 'min_qty', 'ugu_yaraan'] },
      { key: 'sku', label: 'SKU / Code', aliases: ['sku', 'default_code', 'code'] },
      { key: 'category', label: 'Stock Category', aliases: ['category', 'categ_id/name', 'qaybta'] },
      { key: 'supplier', label: 'Supplier Name', aliases: ['supplier', 'vendor', 'seller_ids/name', 'qeybiye'] },
      { key: 'location', label: 'Storage Location', aliases: ['location', 'warehouse', 'shelf', 'goobta'] },
    ],
    sampleRow: {
      name: 'Basmati Rice (25kg Sack)',
      quantity: 14,
      unit: 'sack',
      unit_cost: 28.0,
      min_stock: 4,
      sku: 'INV-RICE-25',
      category: 'Dry Goods',
      supplier: 'Berbera Fresh Foods',
      location: 'Dry Store A',
    },
  },
  {
    id: 'recipes',
    wave: 3,
    label: 'Recipes & BOM Links',
    soLabel: 'Isku-xidhka Cuntada & Bakhaarka',
    description: 'Link menu dishes to raw inventory ingredients so stock auto-deducts per sale.',
    fields: [
      { key: 'product', label: 'Menu Product Name / SKU', required: true, aliases: ['product', 'product_id', 'dish', 'menu_item', 'cuntada'] },
      { key: 'ingredient', label: 'Ingredient Name / SKU', required: true, aliases: ['ingredient', 'inventory_item', 'component', 'product_id/name', 'alaabta'] },
      { key: 'quantity', label: 'Qty Per Unit Sold', required: true, aliases: ['quantity', 'qty', 'product_qty', 'tirada'] },
    ],
    sampleRow: {
      product: 'Grilled Lamb Platter',
      ingredient: 'Basmati Rice (25kg Sack)',
      quantity: 0.25,
    },
  },
  {
    id: 'expenses',
    wave: 4,
    label: 'Historical Expenses',
    soLabel: 'Kharashaadkii Hore',
    description: 'Past utility, rent, salary & supplier payments.',
    fields: [
      { key: 'description', label: 'Description', required: true, aliases: ['description', 'name', 'title', 'memo', 'faahfaahin'] },
      { key: 'category', label: 'Expense Category', aliases: ['category', 'account', 'type', 'qaybta'] },
      { key: 'amount', label: 'Amount', required: true, aliases: ['amount', 'total', 'cost', 'debit', 'lacagta'] },
      { key: 'expense_date', label: 'Date (YYYY-MM-DD)', aliases: ['expense_date', 'date', 'created_at', 'taariikh'] },
      { key: 'payment_method', label: 'Payment Method', aliases: ['payment_method', 'method', 'journal', 'qaabka'] },
      { key: 'reference_number', label: 'Reference #', aliases: ['reference_number', 'ref', 'voucher', 'invoice', 'tixraac'] },
    ],
    sampleRow: {
      description: 'Monthly Electricity Bill',
      category: 'Utilities',
      amount: 240,
      expense_date: '2026-11-30',
      payment_method: 'cash',
      reference_number: 'UTIL-2026-11',
    },
  },
  {
    id: 'orders',
    wave: 4,
    label: 'Historical Sales Orders',
    soLabel: 'Iibkii Hore (Archive)',
    description: 'Past POS/Odoo/Excel sales totals & dates for historical reporting.',
    fields: [
      { key: 'reference', label: 'Legacy Order # / Ref', aliases: ['reference', 'order_number', 'name', 'pos_reference', 'ref', 'tiro'] },
      { key: 'created_at', label: 'Order Date (YYYY-MM-DD)', required: true, aliases: ['created_at', 'date_order', 'date', 'order_date', 'taariikh'] },
      { key: 'total', label: 'Total Amount', required: true, aliases: ['total', 'amount_total', 'grand_total', 'amount', 'wadarta'] },
      { key: 'tax_amount', label: 'Tax / VAT', aliases: ['tax_amount', 'amount_tax', 'tax', 'vat', 'canshuur'] },
      { key: 'discount_amount', label: 'Discount', aliases: ['discount_amount', 'discount', 'qiimo_dhimis'] },
      { key: 'order_type', label: 'Order Type (dine_in/takeaway/delivery)', aliases: ['order_type', 'type', 'channel', 'nooca'] },
      { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'memo', 'xasuus'] },
    ],
    sampleRow: {
      reference: 'ODOO-POS-1042',
      created_at: '2026-11-28',
      total: 42.5,
      tax_amount: 2.02,
      discount_amount: 0,
      order_type: 'dine_in',
      notes: 'Imported historical summary',
    },
  },
];

export const SOURCE_PRESETS: Array<{
  id: SourcePreset;
  name: string;
  badge: string;
  description: string;
}> = [
  {
    id: 'odoo',
    name: 'Odoo ERP Export',
    badge: 'Odoo v14–v17',
    description: 'Auto-maps default_code, list_price, standard_price, categ_id/name & qty_available.',
  },
  {
    id: 'excel',
    name: 'Excel / Google Sheets',
    badge: '.xlsx / .csv',
    description: 'Imports multi-column spreadsheets with smart English & Somali header detection.',
  },
  {
    id: 'access',
    name: 'Microsoft Access',
    badge: '.accdb -> Excel',
    description: 'Imports exported Access tables and preserves legacy IDs without broken links.',
  },
  {
    id: 'pos',
    name: 'Other POS System',
    badge: 'CSV / Export',
    description: 'Normalizes legacy POS menus, customer lists, tables, and stock balances.',
  },
  {
    id: 'paper',
    name: 'Paper Books & Manual Grid',
    badge: 'No File Needed',
    description: 'Type or paste directly from paper ledgers into an interactive spreadsheet grid.',
  },
];

export type RawRow = Record<string, string>;
export type ColumnMapping = Record<string, string>; // targetFieldKey -> sourceHeaderName

export interface ValidatedRow {
  rowIndex: number;
  raw: RawRow;
  normalized: Record<string, unknown>;
  status: 'ready' | 'update' | 'duplicate' | 'error';
  message?: string;
  financialValue: number;
}

export interface ValidationReport {
  totalRows: number;
  readyCount: number;
  updateCount: number;
  duplicateCount: number;
  errorCount: number;
  estimatedValue: number;
  rows: ValidatedRow[];
}

export interface MigrationBatchRecord {
  id: string;
  entity: ImportEntity;
  source: SourcePreset;
  fileName: string;
  createdAt: string;
  totalRows: number;
  insertedCount: number;
  updatedCount: number;
  skippedCount: number;
  failedCount: number;
  totalValue: number;
  insertedIds: string[];
  createdCategoryIds: string[];
  rolledBackAt?: string;
}

const HISTORY_KEY = (restaurantId: string) => `sombill.import.history.${restaurantId}`;

export function loadMigrationHistory(restaurantId: string): MigrationBatchRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY(restaurantId));
    return raw ? (JSON.parse(raw) as MigrationBatchRecord[]) : [];
  } catch {
    return [];
  }
}

function saveMigrationHistory(restaurantId: string, list: MigrationBatchRecord[]) {
  try {
    localStorage.setItem(HISTORY_KEY(restaurantId), JSON.stringify(list.slice(0, 30)));
  } catch {
    /* quota/storage unavailable */
  }
}

export function getEntitySpec(entity: ImportEntity): EntitySpec {
  return ENTITY_SPECS.find((e) => e.id === entity) ?? ENTITY_SPECS[0]!;
}

/** Parse .xlsx, .xls, .ods, or .csv into headers + normalized string rows. */
export async function parseSpreadsheetFile(file: File): Promise<{ headers: string[]; rows: RawRow[] }> {
  const XLSX = await import('xlsx');
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: true, sheetRows: 5001 });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) throw new Error('The uploaded file contains no sheets.');
  const ws = wb.Sheets[firstSheet];
  if (!ws) throw new Error('Unable to read worksheet data.');
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }) as unknown[][];
  if (!matrix.length) throw new Error('The worksheet is empty.');

  const rawHeaders = (matrix[0] ?? [])
    .slice(0, 60)
    .map((h: unknown, idx: number) => String(h ?? '').trim() || `Column_${idx + 1}`);
  const headers = rawHeaders.filter((h: string) => h.length > 0);
  const rows: RawRow[] = [];

  for (let i = 1; i < matrix.length; i++) {
    const line = matrix[i] ?? [];
    const obj: RawRow = {};
    let hasValue = false;
    headers.forEach((h: string, colIdx: number) => {
      const cell = line[colIdx];
      let val = '';
      if (cell instanceof Date && !Number.isNaN(cell.getTime())) {
        val = cell.toISOString().slice(0, 10);
      } else {
        val = String(cell ?? '').trim();
      }
      if (val) hasValue = true;
      obj[h] = val;
    });
    if (hasValue) rows.push(obj);
  }

  return { headers, rows };
}

/** Smart fuzzy auto-mapper across Odoo, Excel, Access, and Somali headers. */
export function autoMapColumns(entity: ImportEntity, sourceHeaders: string[]): ColumnMapping {
  const spec = getEntitySpec(entity);
  const mapping: ColumnMapping = {};
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

  const normalizedSources = sourceHeaders.map((h) => ({ raw: h, norm: normalize(h) }));

  for (const field of spec.fields) {
    const aliasNorms = [normalize(field.key), normalize(field.label), ...field.aliases.map(normalize)];
    // Exact normalized match first
    const exact = normalizedSources.find((src) => aliasNorms.includes(src.norm));
    if (exact) {
      mapping[field.key] = exact.raw;
      continue;
    }
    // Partial contains match second
    const partial = normalizedSources.find((src) =>
      aliasNorms.some((a) => a.length >= 3 && (src.norm.includes(a) || a.includes(src.norm))),
    );
    if (partial) {
      mapping[field.key] = partial.raw;
    }
  }
  return mapping;
}

function parseMoneyNumber(raw: string | undefined, fallback: number | null = null): number | null {
  if (raw === undefined || raw === null) return fallback;
  const trimmed = String(raw).trim();
  if (!trimmed) return fallback;
  const cleaned = trimmed.replace(/[$,\s]/g, '').replace(/^(USD|SLSH|SOS)/i, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeStation(raw: string | undefined): PreparationStation {
  const v = (raw ?? '').toLowerCase().trim();
  if (v === 'bar' || v === 'drinks' || v === 'juice' || v === 'cafe') return 'bar';
  if (v === 'grill' || v === 'bbq') return 'grill';
  if (v === 'bakery' || v === 'pastry') return 'bakery';
  if (v === 'none') return 'none';
  return 'kitchen';
}

function normalizeTax(raw: string | undefined): TaxCategory {
  const v = (raw ?? '').toLowerCase().trim();
  if (v === 'exempt' || v === '0' || v === 'no' || v === 'none') return 'exempt';
  return 'standard';
}

function normalizeShape(raw: string | undefined): TableShape {
  const v = (raw ?? '').toLowerCase().trim();
  if (v === 'round' || v === 'circle') return 'round';
  if (v === 'rect' || v === 'rectangle') return 'rect';
  return 'square';
}

function normalizePaymentMethod(raw: string | undefined): PaymentMethod {
  const v = (raw ?? '').toLowerCase().replace(/[^a-z_]/g, '');
  if (v.includes('zaad')) return 'zaad';
  if (v.includes('dahab') || v.includes('somtel')) return 'somtel_money';
  if (v.includes('evc')) return 'evc_plus';
  if (v.includes('sahal') || v.includes('mobile')) return 'mobile_money';
  if (v.includes('card') || v.includes('visa')) return 'card';
  if (v.includes('bank') || v.includes('transfer')) return 'bank_transfer';
  if (v.includes('credit')) return 'credit';
  return 'cash';
}

function normalizeIsoDate(raw: string | undefined): string {
  const today = new Date().toISOString().slice(0, 10);
  if (!raw?.trim()) return today;
  const parsed = new Date(raw.trim());
  return Number.isNaN(parsed.getTime()) ? today : parsed.toISOString().slice(0, 10);
}

export async function validateImportRows(
  entity: ImportEntity,
  rows: RawRow[],
  mapping: ColumnMapping,
  restaurantId: string,
  fxDivisor = 1,
): Promise<ValidationReport> {
  const safeDivisor = fxDivisor > 0 ? fxDivisor : 1;
  const getVal = (row: RawRow, key: string) => {
    const col = mapping[key];
    return col ? (row[col] ?? '').trim() : '';
  };

  // Load existing keys for deduplication / upsert detection
  const existingKeys = new Set<string>();
  const existingSkus = new Set<string>();
  if (entity === 'categories') {
    const { data } = await supabase.from('categories').select('name').eq('restaurant_id', restaurantId);
    (data ?? []).forEach((r) => existingKeys.add(r.name.toLowerCase().trim()));
  } else if (entity === 'suppliers') {
    const { data } = await supabase.from('suppliers').select('name').eq('restaurant_id', restaurantId);
    (data ?? []).forEach((r) => existingKeys.add(r.name.toLowerCase().trim()));
  } else if (entity === 'tables') {
    const { data } = await supabase.from('restaurant_tables').select('table_number').eq('restaurant_id', restaurantId);
    (data ?? []).forEach((r) => existingKeys.add(String(r.table_number)));
  } else if (entity === 'customers') {
    const { data } = await supabase.from('customers').select('name, phone').eq('restaurant_id', restaurantId);
    (data ?? []).forEach((r) => {
      if (r.phone) existingKeys.add(`phone:${r.phone.replace(/\s+/g, '')}`);
      existingKeys.add(`name:${r.name.toLowerCase().trim()}`);
    });
  } else if (entity === 'products') {
    const { data } = await supabase.from('products').select('name, sku').eq('restaurant_id', restaurantId);
    (data ?? []).forEach((r) => {
      if (r.sku) existingSkus.add(r.sku.toLowerCase().trim());
      existingKeys.add(r.name.toLowerCase().trim());
    });
  } else if (entity === 'inventory') {
    const { data } = await supabase.from('inventory_items').select('name, sku').eq('restaurant_id', restaurantId);
    (data ?? []).forEach((r) => {
      if (r.sku) existingSkus.add(r.sku.toLowerCase().trim());
      existingKeys.add(r.name.toLowerCase().trim());
    });
  } else if (entity === 'recipes') {
    const [{ data: prods }, { data: invs }] = await Promise.all([
      supabase.from('products').select('name, sku').eq('restaurant_id', restaurantId),
      supabase.from('inventory_items').select('name, sku').eq('restaurant_id', restaurantId),
    ]);
    (prods ?? []).forEach((p) => {
      existingKeys.add(`prod:${p.name.toLowerCase().trim()}`);
      if (p.sku) existingKeys.add(`prod:${p.sku.toLowerCase().trim()}`);
    });
    (invs ?? []).forEach((i) => {
      existingKeys.add(`inv:${i.name.toLowerCase().trim()}`);
      if (i.sku) existingKeys.add(`inv:${i.sku.toLowerCase().trim()}`);
    });
  }

  const seenInFile = new Set<string>();
  const validated: ValidatedRow[] = [];
  let readyCount = 0;
  let updateCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;
  let estimatedValue = 0;

  rows.forEach((raw, idx) => {
    const rowIndex = idx + 1;
    let status: ValidatedRow['status'] = 'ready';
    let message: string | undefined;
    let normalized: Record<string, unknown> = {};
    let financialValue = 0;

    if (entity === 'categories') {
      const name = getVal(raw, 'name');
      const description = getVal(raw, 'description') || null;
      const orderNum = parseMoneyNumber(getVal(raw, 'display_order'), rowIndex) ?? rowIndex;
      if (!name) {
        status = 'error';
        message = 'Category Name is required.';
      } else {
        const key = name.toLowerCase();
        if (seenInFile.has(key)) {
          status = 'duplicate';
          message = 'Duplicate category in file.';
        } else if (existingKeys.has(key)) {
          status = 'duplicate';
          message = 'Already exists in SomBill (will skip safely).';
        }
        seenInFile.add(key);
        normalized = { name, description, display_order: Math.max(0, Math.round(orderNum)), is_active: true };
      }
    } else if (entity === 'suppliers') {
      const name = getVal(raw, 'name');
      if (!name) {
        status = 'error';
        message = 'Supplier Name is required.';
      } else {
        const key = name.toLowerCase();
        if (seenInFile.has(key) || existingKeys.has(key)) {
          status = 'duplicate';
          message = seenInFile.has(key) ? 'Duplicate supplier in file.' : 'Already exists in SomBill (skipped).';
        }
        seenInFile.add(key);
        normalized = {
          name,
          contact_person: getVal(raw, 'contact_person') || null,
          phone: getVal(raw, 'phone') || null,
          email: getVal(raw, 'email') || null,
          address: getVal(raw, 'address') || null,
          notes: getVal(raw, 'notes') || null,
          is_active: true,
        };
      }
    } else if (entity === 'tables') {
      const num = parseMoneyNumber(getVal(raw, 'table_number'));
      if (num === null || num <= 0) {
        status = 'error';
        message = 'Valid positive Table Number is required.';
      } else {
        const tableNumber = Math.round(num);
        const key = String(tableNumber);
        if (seenInFile.has(key) || existingKeys.has(key)) {
          status = 'duplicate';
          message = seenInFile.has(key) ? 'Duplicate table number in file.' : 'Table number already exists.';
        }
        seenInFile.add(key);
        const cap = parseMoneyNumber(getVal(raw, 'capacity'), 4) ?? 4;
        normalized = {
          table_number: tableNumber,
          name: getVal(raw, 'name') || `Table ${tableNumber}`,
          capacity: Math.max(1, Math.round(cap)),
          section: getVal(raw, 'section') || 'Main Hall',
          floor: getVal(raw, 'floor') || 'Ground',
          shape: normalizeShape(getVal(raw, 'shape')),
        };
      }
    } else if (entity === 'customers') {
      const name = getVal(raw, 'name');
      const phone = getVal(raw, 'phone').replace(/\s+/g, '') || null;
      if (!name) {
        status = 'error';
        message = 'Customer Name is required.';
      } else {
        const dedupeKey = phone ? `phone:${phone}` : `name:${name.toLowerCase()}`;
        if (seenInFile.has(dedupeKey) || existingKeys.has(dedupeKey)) {
          status = 'duplicate';
          message = seenInFile.has(dedupeKey) ? 'Duplicate customer in file.' : 'Customer already exists.';
        }
        seenInFile.add(dedupeKey);
        normalized = {
          name,
          phone,
          email: getVal(raw, 'email') || null,
          address: getVal(raw, 'address') || null,
          notes: getVal(raw, 'notes') || null,
        };
      }
    } else if (entity === 'products') {
      const name = getVal(raw, 'name');
      const rawPrice = parseMoneyNumber(getVal(raw, 'price'));
      const rawCost = parseMoneyNumber(getVal(raw, 'cost_price'), null);
      if (!name) {
        status = 'error';
        message = 'Product Name is required.';
      } else if (rawPrice === null || rawPrice < 0) {
        status = 'error';
        message = 'Valid non-negative Selling Price is required.';
      } else {
        const price = Number((rawPrice / safeDivisor).toFixed(2));
        const costPrice = rawCost !== null && rawCost >= 0 ? Number((rawCost / safeDivisor).toFixed(2)) : null;
        const sku = getVal(raw, 'sku') || null;
        const fileKey = sku ? `sku:${sku.toLowerCase()}` : `name:${name.toLowerCase()}`;
        if (seenInFile.has(fileKey)) {
          status = 'duplicate';
          message = 'Duplicate product/SKU in file.';
        } else if ((sku && existingSkus.has(sku.toLowerCase())) || existingKeys.has(name.toLowerCase())) {
          status = 'update';
          message = 'Matches existing product (will update price/details).';
        }
        seenInFile.add(fileKey);
        financialValue = price;
        normalized = {
          name,
          price,
          cost_price: costPrice,
          categoryName: getVal(raw, 'category') || '',
          sku,
          barcode: getVal(raw, 'barcode') || null,
          preparation_station: normalizeStation(getVal(raw, 'preparation_station')),
          tax_category: normalizeTax(getVal(raw, 'tax_category')),
          description: getVal(raw, 'description') || null,
          is_available: true,
        };
      }
    } else if (entity === 'inventory') {
      const name = getVal(raw, 'name');
      const qty = parseMoneyNumber(getVal(raw, 'quantity'), 0);
      const rawCost = parseMoneyNumber(getVal(raw, 'unit_cost'), 0);
      const minStock = parseMoneyNumber(getVal(raw, 'min_stock'), 0);
      if (!name) {
        status = 'error';
        message = 'Ingredient / Stock Name is required.';
      } else if (qty === null || qty < 0) {
        status = 'error';
        message = 'Invalid Quantity.';
      } else if (rawCost === null || rawCost < 0) {
        status = 'error';
        message = 'Invalid Unit Cost.';
      } else {
        const unitCost = Number((rawCost / safeDivisor).toFixed(2));
        const sku = getVal(raw, 'sku') || null;
        const fileKey = sku ? `sku:${sku.toLowerCase()}` : `name:${name.toLowerCase()}`;
        if (seenInFile.has(fileKey)) {
          status = 'duplicate';
          message = 'Duplicate stock item/SKU in file.';
        } else if ((sku && existingSkus.has(sku.toLowerCase())) || existingKeys.has(name.toLowerCase())) {
          status = 'duplicate';
          message = 'Stock item already exists in SomBill (skipped safely).';
        }
        seenInFile.add(fileKey);
        financialValue = Number((qty * unitCost).toFixed(2));
        normalized = {
          name,
          quantity: qty,
          unit: getVal(raw, 'unit') || 'pcs',
          unit_cost: unitCost,
          min_stock: minStock ?? 0,
          sku,
          category: getVal(raw, 'category') || null,
          supplierName: getVal(raw, 'supplier') || '',
          location: getVal(raw, 'location') || null,
        };
      }
    } else if (entity === 'recipes') {
      const productRef = getVal(raw, 'product');
      const ingredientRef = getVal(raw, 'ingredient');
      const qty = parseMoneyNumber(getVal(raw, 'quantity'));
      if (!productRef || !ingredientRef) {
        status = 'error';
        message = 'Both Menu Product and Ingredient are required.';
      } else if (qty === null || qty <= 0) {
        status = 'error';
        message = 'Quantity per unit sold must be greater than zero.';
      } else if (!existingKeys.has(`prod:${productRef.toLowerCase()}`)) {
        status = 'error';
        message = `Menu product "${productRef}" not found in SomBill (import Wave 2 Products first).`;
      } else if (!existingKeys.has(`inv:${ingredientRef.toLowerCase()}`)) {
        status = 'error';
        message = `Ingredient "${ingredientRef}" not found in Inventory (import Wave 2 Inventory first).`;
      } else {
        const pairKey = `${productRef.toLowerCase()}::${ingredientRef.toLowerCase()}`;
        if (seenInFile.has(pairKey)) {
          status = 'duplicate';
          message = 'Duplicate recipe line in file.';
        }
        seenInFile.add(pairKey);
        normalized = { productRef, ingredientRef, quantity: qty };
      }
    } else if (entity === 'expenses') {
      const description = getVal(raw, 'description');
      const rawAmount = parseMoneyNumber(getVal(raw, 'amount'));
      if (!description) {
        status = 'error';
        message = 'Expense Description is required.';
      } else if (rawAmount === null || rawAmount <= 0) {
        status = 'error';
        message = 'Valid positive Amount is required.';
      } else {
        const amount = Number((rawAmount / safeDivisor).toFixed(2));
        financialValue = amount;
        normalized = {
          description,
          category: getVal(raw, 'category') || 'General',
          amount,
          expense_date: normalizeIsoDate(getVal(raw, 'expense_date')),
          payment_method: normalizePaymentMethod(getVal(raw, 'payment_method')),
          reference_number: getVal(raw, 'reference_number') || null,
          status: 'approved',
        };
      }
    } else if (entity === 'orders') {
      const rawTotal = parseMoneyNumber(getVal(raw, 'total'));
      const rawTax = parseMoneyNumber(getVal(raw, 'tax_amount'), 0) ?? 0;
      const rawDisc = parseMoneyNumber(getVal(raw, 'discount_amount'), 0) ?? 0;
      if (rawTotal === null || rawTotal < 0) {
        status = 'error';
        message = 'Valid non-negative Total Amount is required.';
      } else {
        const total = Number((rawTotal / safeDivisor).toFixed(2));
        const tax = Number((Math.max(0, rawTax) / safeDivisor).toFixed(2));
        const discount = Number((Math.max(0, rawDisc) / safeDivisor).toFixed(2));
        const subtotal = Number(Math.max(0, total - tax + discount).toFixed(2));
        const rawType = getVal(raw, 'order_type').toLowerCase();
        const order_type: OrderType = rawType.includes('take')
          ? 'takeaway'
          : rawType.includes('deliv')
            ? 'delivery'
            : 'dine_in';
        const ref = getVal(raw, 'reference');
        const notes = [ref ? `Ref: ${ref}` : '', getVal(raw, 'notes')].filter(Boolean).join(' · ') || null;
        financialValue = total;
        normalized = {
          created_at: `${normalizeIsoDate(getVal(raw, 'created_at'))}T12:00:00Z`,
          subtotal,
          tax_amount: tax,
          discount_amount: discount,
          total,
          order_type,
          notes,
        };
      }
    }

    if (status === 'ready') readyCount++;
    else if (status === 'update') updateCount++;
    else if (status === 'duplicate') duplicateCount++;
    else errorCount++;

    if (status === 'ready' || status === 'update') {
      estimatedValue += financialValue;
    }

    validated.push({ rowIndex, raw, normalized, status, message, financialValue });
  });

  return {
    totalRows: rows.length,
    readyCount,
    updateCount,
    duplicateCount,
    errorCount,
    estimatedValue: Number(estimatedValue.toFixed(2)),
    rows: validated,
  };
}

export async function executeMigrationBatch(params: {
  entity: ImportEntity;
  source: SourcePreset;
  fileName: string;
  report: ValidationReport;
  restaurantId: string;
  userId?: string | null;
  onProgress?: (pct: number) => void;
}): Promise<MigrationBatchRecord> {
  const { entity, source, fileName, report, restaurantId, userId, onProgress } = params;
  const actionable = report.rows.filter((r) => r.status === 'ready' || r.status === 'update');
  const insertedIds: string[] = [];
  const createdCategoryIds: string[] = [];
  let insertedCount = 0;
  let updatedCount = 0;
  let totalValue = 0;
  const CHUNK_SIZE = 25;

  try {
    // Auto-resolve / create categories when importing products
    const categoryMap = new Map<string, string>();
    if (entity === 'products') {
      const { data: existingCats } = await supabase
        .from('categories')
        .select('id, name')
        .eq('restaurant_id', restaurantId);
      (existingCats ?? []).forEach((c) => categoryMap.set(c.name.toLowerCase().trim(), c.id));

      const neededNames = Array.from(
        new Set(
          actionable
            .map((r) => String(r.normalized.categoryName ?? '').trim())
            .filter((n) => n.length > 0 && !categoryMap.has(n.toLowerCase())),
        ),
      );
      if (neededNames.length) {
        const { data: createdCats, error: catErr } = await supabase
          .from('categories')
          .insert(
            neededNames.map((name, idx) => ({
              restaurant_id: restaurantId,
              name,
              display_order: categoryMap.size + idx + 1,
              is_active: true,
            })),
          )
          .select('id, name');
        if (catErr) throw new Error(friendlyError(catErr));
        (createdCats ?? []).forEach((c) => {
          categoryMap.set(c.name.toLowerCase().trim(), c.id);
          createdCategoryIds.push(c.id);
        });
      }
    }

    // Auto-resolve suppliers when importing inventory
    const supplierMap = new Map<string, string>();
    if (entity === 'inventory') {
      const { data: existingSups } = await supabase
        .from('suppliers')
        .select('id, name')
        .eq('restaurant_id', restaurantId);
      (existingSups ?? []).forEach((s) => supplierMap.set(s.name.toLowerCase().trim(), s.id));
    }

    // Resolve product & inventory maps when importing recipes
    const prodLookup = new Map<string, string>();
    const invLookup = new Map<string, string>();
    if (entity === 'recipes') {
      const [{ data: prods }, { data: invs }] = await Promise.all([
        supabase.from('products').select('id, name, sku').eq('restaurant_id', restaurantId),
        supabase.from('inventory_items').select('id, name, sku').eq('restaurant_id', restaurantId),
      ]);
      (prods ?? []).forEach((p) => {
        prodLookup.set(p.name.toLowerCase().trim(), p.id);
        if (p.sku) prodLookup.set(p.sku.toLowerCase().trim(), p.id);
      });
      (invs ?? []).forEach((i) => {
        invLookup.set(i.name.toLowerCase().trim(), i.id);
        if (i.sku) invLookup.set(i.sku.toLowerCase().trim(), i.id);
      });
    }

    // Load existing products for update matching
    const existingProductsBySku = new Map<string, string>();
    const existingProductsByName = new Map<string, string>();
    if (entity === 'products') {
      const { data: exProds } = await supabase
        .from('products')
        .select('id, name, sku')
        .eq('restaurant_id', restaurantId);
      (exProds ?? []).forEach((p) => {
        if (p.sku) existingProductsBySku.set(p.sku.toLowerCase().trim(), p.id);
        existingProductsByName.set(p.name.toLowerCase().trim(), p.id);
      });
    }

    const total = Math.max(1, actionable.length);
    for (let i = 0; i < actionable.length; i += CHUNK_SIZE) {
      const chunk = actionable.slice(i, i + CHUNK_SIZE);

      if (entity === 'categories') {
        const { data, error } = await supabase
          .from('categories')
          .insert(
            chunk.map((r) => ({
              restaurant_id: restaurantId,
              name: String(r.normalized.name),
              description: (r.normalized.description as string | null) ?? null,
              display_order: Number(r.normalized.display_order ?? 0),
              is_active: true,
            })),
          )
          .select('id');
        if (error) throw new Error(friendlyError(error));
        (data ?? []).forEach((d) => insertedIds.push(d.id));
        insertedCount += chunk.length;
      } else if (entity === 'suppliers') {
        const { data, error } = await supabase
          .from('suppliers')
          .insert(
            chunk.map((r) => ({
              restaurant_id: restaurantId,
              name: String(r.normalized.name),
              contact_person: (r.normalized.contact_person as string | null) ?? null,
              phone: (r.normalized.phone as string | null) ?? null,
              email: (r.normalized.email as string | null) ?? null,
              address: (r.normalized.address as string | null) ?? null,
              notes: (r.normalized.notes as string | null) ?? null,
              is_active: true,
            })),
          )
          .select('id');
        if (error) throw new Error(friendlyError(error));
        (data ?? []).forEach((d) => insertedIds.push(d.id));
        insertedCount += chunk.length;
      } else if (entity === 'tables') {
        const { data, error } = await supabase
          .from('restaurant_tables')
          .insert(
            chunk.map((r) => ({
              restaurant_id: restaurantId,
              table_number: Number(r.normalized.table_number),
              name: (r.normalized.name as string | null) ?? null,
              capacity: Number(r.normalized.capacity ?? 4),
              section: String(r.normalized.section ?? 'Main Hall'),
              floor: String(r.normalized.floor ?? 'Ground'),
              shape: String(r.normalized.shape ?? 'square'),
            })),
          )
          .select('id');
        if (error) throw new Error(friendlyError(error));
        (data ?? []).forEach((d) => insertedIds.push(d.id));
        insertedCount += chunk.length;
      } else if (entity === 'customers') {
        const { data, error } = await supabase
          .from('customers')
          .insert(
            chunk.map((r) => ({
              restaurant_id: restaurantId,
              name: String(r.normalized.name),
              phone: (r.normalized.phone as string | null) ?? null,
              email: (r.normalized.email as string | null) ?? null,
              address: (r.normalized.address as string | null) ?? null,
              notes: (r.normalized.notes as string | null) ?? null,
            })),
          )
          .select('id');
        if (error) throw new Error(friendlyError(error));
        (data ?? []).forEach((d) => insertedIds.push(d.id));
        insertedCount += chunk.length;
      } else if (entity === 'products') {
        const toInsert = chunk.filter((r) => r.status === 'ready');
        const toUpdate = chunk.filter((r) => r.status === 'update');

        if (toInsert.length) {
          const { data, error } = await supabase
            .from('products')
            .insert(
              toInsert.map((r) => {
                const catName = String(r.normalized.categoryName ?? '').toLowerCase().trim();
                return {
                  restaurant_id: restaurantId,
                  name: String(r.normalized.name),
                  price: Number(r.normalized.price),
                  cost_price: (r.normalized.cost_price as number | null) ?? null,
                  category_id: catName ? (categoryMap.get(catName) ?? null) : null,
                  sku: (r.normalized.sku as string | null) ?? null,
                  barcode: (r.normalized.barcode as string | null) ?? null,
                  preparation_station: String(r.normalized.preparation_station ?? 'kitchen'),
                  tax_category: String(r.normalized.tax_category ?? 'standard'),
                  description: (r.normalized.description as string | null) ?? null,
                  is_available: true,
                };
              }),
            )
            .select('id');
          if (error) throw new Error(friendlyError(error));
          (data ?? []).forEach((d) => insertedIds.push(d.id));
          insertedCount += toInsert.length;
        }

        for (const r of toUpdate) {
          const sku = r.normalized.sku ? String(r.normalized.sku).toLowerCase().trim() : '';
          const matchId =
            (sku && existingProductsBySku.get(sku)) ||
            existingProductsByName.get(String(r.normalized.name).toLowerCase().trim());
          if (!matchId) continue;
          const catName = String(r.normalized.categoryName ?? '').toLowerCase().trim();
          const { error } = await supabase
            .from('products')
            .update({
              price: Number(r.normalized.price),
              cost_price: (r.normalized.cost_price as number | null) ?? null,
              category_id: catName ? (categoryMap.get(catName) ?? undefined) : undefined,
              description: (r.normalized.description as string | null) ?? undefined,
            })
            .eq('id', matchId);
          if (error) throw new Error(friendlyError(error));
          updatedCount++;
        }
      } else if (entity === 'inventory') {
        const { data, error } = await supabase
          .from('inventory_items')
          .insert(
            chunk.map((r) => {
              const supName = String(r.normalized.supplierName ?? '').toLowerCase().trim();
              return {
                restaurant_id: restaurantId,
                name: String(r.normalized.name),
                quantity: Number(r.normalized.quantity ?? 0),
                unit: String(r.normalized.unit ?? 'pcs'),
                unit_cost: Number(r.normalized.unit_cost ?? 0),
                min_stock: Number(r.normalized.min_stock ?? 0),
                sku: (r.normalized.sku as string | null) ?? null,
                category: (r.normalized.category as string | null) ?? null,
                supplier_id: supName ? (supplierMap.get(supName) ?? null) : null,
                location: (r.normalized.location as string | null) ?? null,
              };
            }),
          )
          .select('id, quantity, unit_cost');
        if (error) throw new Error(friendlyError(error));
        const created = data ?? [];
        created.forEach((d) => insertedIds.push(d.id));
        const movements = created
          .filter((d) => Number(d.quantity) > 0)
          .map((d) => ({
            restaurant_id: restaurantId,
            inventory_item_id: d.id,
            movement_type: 'adjustment' as const,
            quantity_change: Number(d.quantity),
            quantity_after: Number(d.quantity),
            unit_cost: Number(d.unit_cost ?? 0),
            reason: `Opening stock migrated from ${source.toUpperCase()} (${fileName})`,
            reference_type: 'migration_import',
            created_by: userId ?? null,
          }));
        if (movements.length) {
          await supabase.from('stock_movements').insert(movements);
        }
        insertedCount += chunk.length;
      } else if (entity === 'recipes') {
        const payload = chunk
          .map((r) => {
            const product_id = prodLookup.get(String(r.normalized.productRef).toLowerCase().trim());
            const inventory_item_id = invLookup.get(String(r.normalized.ingredientRef).toLowerCase().trim());
            if (!product_id || !inventory_item_id) return null;
            return {
              restaurant_id: restaurantId,
              product_id,
              inventory_item_id,
              quantity: Number(r.normalized.quantity),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        if (payload.length) {
          const { data, error } = await supabase
            .from('product_recipe_items')
            .upsert(payload, { onConflict: 'product_id,inventory_item_id' })
            .select('id');
          if (error) throw new Error(friendlyError(error));
          (data ?? []).forEach((d) => insertedIds.push(d.id));
          const uniqueProdIds = Array.from(new Set(payload.map((p) => p.product_id)));
          await supabase.from('products').update({ track_stock: true }).in('id', uniqueProdIds);
          insertedCount += payload.length;
        }
      } else if (entity === 'expenses') {
        const { data, error } = await supabase
          .from('expenses')
          .insert(
            chunk.map((r) => ({
              restaurant_id: restaurantId,
              description: String(r.normalized.description),
              category: String(r.normalized.category ?? 'General'),
              amount: Number(r.normalized.amount),
              expense_date: String(r.normalized.expense_date),
              payment_method: (r.normalized.payment_method as PaymentMethod) ?? 'cash',
              reference_number: (r.normalized.reference_number as string | null) ?? null,
              status: 'approved' as const,
              created_by: userId ?? null,
              approved_by: userId ?? null,
              approved_at: new Date().toISOString(),
            })),
          )
          .select('id');
        if (error) throw new Error(friendlyError(error));
        (data ?? []).forEach((d) => insertedIds.push(d.id));
        insertedCount += chunk.length;
      } else if (entity === 'orders') {
        const { data, error } = await supabase
          .from('orders')
          .insert(
            chunk.map((r) => ({
              restaurant_id: restaurantId,
              created_at: String(r.normalized.created_at),
              order_type: (r.normalized.order_type as OrderType) ?? 'dine_in',
              status: 'completed' as const,
              payment_status: 'paid' as const,
              subtotal: Number(r.normalized.subtotal ?? 0),
              tax_amount: Number(r.normalized.tax_amount ?? 0),
              discount_amount: Number(r.normalized.discount_amount ?? 0),
              total: Number(r.normalized.total ?? 0),
              amount_paid: Number(r.normalized.total ?? 0),
              cashier_id: userId ?? null,
              notes: `[Migrated ${source.toUpperCase()}] ${String(r.normalized.notes ?? '').trim()}`.trim(),
            })),
          )
          .select('id');
        if (error) throw new Error(friendlyError(error));
        (data ?? []).forEach((d) => insertedIds.push(d.id));
        insertedCount += chunk.length;
      }

      chunk.forEach((r) => {
        totalValue += r.financialValue;
      });
      onProgress?.(Math.min(100, Math.round(((i + chunk.length) / total) * 100)));
    }
  } catch (err) {
    // Best-effort cleanup if a partial chunk failed midway
    if (insertedIds.length) {
      await deleteIdsForEntity(entity, insertedIds);
    }
    if (createdCategoryIds.length) {
      await supabase.from('categories').delete().in('id', createdCategoryIds);
    }
    throw err;
  }

  const batch: MigrationBatchRecord = {
    id: crypto.randomUUID ? crypto.randomUUID() : `mig-${Date.now()}`,
    entity,
    source,
    fileName,
    createdAt: new Date().toISOString(),
    totalRows: report.totalRows,
    insertedCount,
    updatedCount,
    skippedCount: report.duplicateCount,
    failedCount: report.errorCount,
    totalValue: Number(totalValue.toFixed(2)),
    insertedIds,
    createdCategoryIds,
  };

  const prev = loadMigrationHistory(restaurantId);
  saveMigrationHistory(restaurantId, [batch, ...prev]);

  // Write audit log record (best-effort)
  await supabase
    .from('audit_logs')
    .insert({
      restaurant_id: restaurantId,
      actor_id: userId ?? null,
      action: 'create',
      entity_type: entity,
      reason: `Migrated ${insertedCount} inserted, ${updatedCount} updated from ${source.toUpperCase()} (${fileName})`,
      new_data: {
        batch_id: batch.id,
        inserted: insertedCount,
        updated: updatedCount,
        skipped: report.duplicateCount,
      },
    })
    .then(
      () => undefined,
      () => undefined,
    );

  return batch;
}

async function deleteIdsForEntity(entity: ImportEntity, ids: string[]) {
  if (!ids.length) return;
  if (entity === 'inventory') {
    await supabase.from('stock_movements').delete().in('inventory_item_id', ids);
    await supabase.from('inventory_items').delete().in('id', ids);
  } else if (entity === 'tables') {
    await supabase.from('restaurant_tables').delete().in('id', ids);
  } else if (entity === 'categories') {
    await supabase.from('categories').delete().in('id', ids);
  } else if (entity === 'suppliers') {
    await supabase.from('suppliers').delete().in('id', ids);
  } else if (entity === 'customers') {
    await supabase.from('customers').delete().in('id', ids);
  } else if (entity === 'products') {
    await supabase.from('products').delete().in('id', ids);
  } else if (entity === 'recipes') {
    await supabase.from('product_recipe_items').delete().in('id', ids);
  } else if (entity === 'expenses') {
    await supabase.from('expenses').delete().in('id', ids);
  } else if (entity === 'orders') {
    await supabase.from('orders').delete().in('id', ids);
  }
}

export async function rollbackMigrationBatch(restaurantId: string, batchId: string): Promise<MigrationBatchRecord[]> {
  const history = loadMigrationHistory(restaurantId);
  const target = history.find((b) => b.id === batchId);
  if (!target || target.rolledBackAt) return history;

  await deleteIdsForEntity(target.entity, target.insertedIds);
  if (target.createdCategoryIds.length) {
    await supabase.from('categories').delete().in('id', target.createdCategoryIds);
  }

  const next = history.map((b) => (b.id === batchId ? { ...b, rolledBackAt: new Date().toISOString() } : b));
  saveMigrationHistory(restaurantId, next);
  return next;
}

export async function downloadEntityTemplate(entity: ImportEntity, format: 'xlsx' | 'csv' = 'xlsx') {
  const spec = getEntitySpec(entity);
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.json_to_sheet([spec.sampleRow]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, spec.id);
  XLSX.writeFile(wb, `SomBill_${spec.id}_Template.${format}`, { bookType: format });
}

export async function downloadFailedRows(entity: ImportEntity, report: ValidationReport) {
  const failed = report.rows.filter((r) => r.status === 'error');
  if (!failed.length) return;
  const XLSX = await import('xlsx');
  const rows = failed.map((r) => ({
    RowNumber: r.rowIndex,
    ValidationError: r.message ?? 'Invalid row',
    ...r.raw,
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'FailedRows');
  XLSX.writeFile(wb, `SomBill_${entity}_Failed_Rows.xlsx`, { bookType: 'xlsx' });
}
