import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, resetDb } from '@sombill/shared-utils/testing/mockSupabase';
import { restaurant } from '@sombill/shared-utils/testing/fixtures';

vi.mock('@sombill/api-client/supabase', async (orig) => ({
  ...(await orig<typeof import('@sombill/api-client/supabase')>()),
  supabase: (await import('@sombill/shared-utils/testing/mockSupabase')).supabaseMock,
}));

const {
  autoMapColumns,
  validateImportRows,
  executeMigrationBatch,
  rollbackMigrationBatch,
  loadMigrationHistory,
} = await import('../migrationEngine');

describe('zero-loss migrationEngine', () => {
  beforeEach(() => {
    resetDb();
    localStorage.clear();
  });

  it('auto-maps Odoo ERP & Somali Excel headers accurately', () => {
    const odooMap = autoMapColumns('products', [
      'name',
      'list_price',
      'standard_price',
      'categ_id/name',
      'default_code',
    ]);
    expect(odooMap.name).toBe('name');
    expect(odooMap.price).toBe('list_price');
    expect(odooMap.cost_price).toBe('standard_price');
    expect(odooMap.category).toBe('categ_id/name');
    expect(odooMap.sku).toBe('default_code');

    const somaliMap = autoMapColumns('customers', ['Magaca', 'Taleefan', 'Deyn']);
    expect(somaliMap.name).toBe('Magaca');
    expect(somaliMap.phone).toBe('Taleefan');
    expect(somaliMap.notes).toBe('Deyn');
  });

  it('detects validation errors, in-file duplicates, and existing DB updates during dry-run', async () => {
    db.tables.products = [{ id: 'p-1', restaurant_id: restaurant.id, name: 'Camel Steak', sku: 'CS-01' }];
    const rows = [
      { name: 'Grilled Fish', list_price: '$14.00', categ_id: 'Grills', default_code: 'GF-01' },
      { name: 'Camel Steak', list_price: '18.50', categ_id: 'Grills', default_code: 'CS-01' },
      { name: 'Grilled Fish', list_price: '14.00', categ_id: 'Grills', default_code: 'GF-01' }, // duplicate
      { name: '', list_price: '-5', categ_id: 'Grills', default_code: 'BAD' }, // error
    ];
    const mapping = autoMapColumns('products', ['name', 'list_price', 'categ_id', 'default_code']);
    const report = await validateImportRows('products', rows, mapping, restaurant.id);

    expect(report.totalRows).toBe(4);
    expect(report.readyCount).toBe(1);
    expect(report.updateCount).toBe(1);
    expect(report.duplicateCount).toBe(1);
    expect(report.errorCount).toBe(1);
    expect(report.estimatedValue).toBe(32.5);
  });

  it('executes chunked inventory import with opening stock movements and supports 1-click rollback', async () => {
    const rows = [
      { name: 'Sugar 50kg', qty_available: '10', uom: 'sack', standard_price: '35' },
      { name: 'Cooking Oil 20L', qty_available: '5', uom: 'tin', standard_price: '24' },
    ];
    const mapping = autoMapColumns('inventory', ['name', 'qty_available', 'uom', 'standard_price']);
    const report = await validateImportRows('inventory', rows, mapping, restaurant.id);
    const batch = await executeMigrationBatch({
      entity: 'inventory',
      source: 'odoo',
      fileName: 'odoo_stock.xlsx',
      report,
      restaurantId: restaurant.id,
      userId: 'user-1',
    });

    expect(batch.insertedCount).toBe(2);
    expect(batch.totalValue).toBe(470);
    expect(loadMigrationHistory(restaurant.id)).toHaveLength(1);

    const updatedHistory = await rollbackMigrationBatch(restaurant.id, batch.id);
    expect(updatedHistory[0]?.rolledBackAt).toBeTruthy();
  });
});
