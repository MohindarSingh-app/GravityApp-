const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminInventoryWorkflow } = require('./admin-inventory-workflow');

const itemId = 'c3b9c9b8-7704-45f6-8fb3-93ea857e4430';

function createPool(handler) {
  const calls = [];
  const client = {
    async query(sql, values = []) {
      calls.push({ sql, values });
      return handler(sql, values, calls.length);
    },
    release() {},
  };
  return {
    calls,
    connect: async () => client,
    query: client.query.bind(client),
  };
}

function itemRow(overrides = {}) {
  return {
    id: itemId,
    sku_code: 'VFD-10',
    barcode_qr: null,
    item_name: 'Drive module',
    oem_make: 'Siemens',
    category: 'Drives',
    abc_class: 'A',
    hsn_code: null,
    gst_pct: 18,
    qty_available: 10,
    qty_reserved: 1,
    min_reorder_lvl: 2,
    purchase_cost: '1200.00',
    selling_price: '1500.00',
    rack_bin_loc: 'R-2',
    serial_numbers: [],
    warranty_until: null,
    supplier_id: null,
    location_id: null,
    vendor_name: null,
    site_name: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('new item opening stock is saved with an atomic GRN audit movement', async () => {
  const pool = createPool((sql) => {
    if (sql.includes('INSERT INTO superadmin.inventory_items')) return { rows: [{ id: itemId }] };
    if (sql.includes('INSERT INTO superadmin.stock_movements')) {
      return { rows: [{
        txn_id: 'movement-1',
        txn_type: 'GRN_IN',
        sku_id: itemId,
        serial_nos: ['SN-10'],
        qty_delta: 1,
        qty_reserved_delta: 0,
        balance_after: 1,
        reserved_after: 0,
        reason: 'Opening stock',
      }] };
    }
    if (sql.includes('SELECT item.*')) return { rows: [itemRow({ qty_available: 1, qty_reserved: 0 })] };
    return { rows: [] };
  });
  const workflow = createAdminInventoryWorkflow(pool);

  const item = await workflow.createItem({
    skuCode: 'VFD-10',
    itemName: 'Drive module',
    category: 'Drives',
    quantityAvailable: 1,
    serialNumbers: ['SN-10'],
  }, { id: 'admin-1', email: 'admin@example.test' });

  assert.equal(item.quantityAvailable, 1);
  assert.equal(pool.calls.filter((call) => call.sql.includes('INSERT INTO superadmin.stock_movements')).length, 1);
  assert.deepEqual(pool.calls.find((call) => call.sql.includes('INSERT INTO superadmin.stock_movements')).values.slice(0, 7), [
    'GRN_IN', itemId, ['SN-10'], 1, 0, 1, 0,
  ]);
  assert.equal(pool.calls.at(-1).sql, 'COMMIT');
});

test('project holds reserve only free units and write the resulting balances to the ledger', async () => {
  const pool = createPool((sql) => {
    if (sql.includes('SELECT id, qty_available, qty_reserved')) {
      return { rows: [{ id: itemId, qty_available: 10, qty_reserved: 1, serial_numbers: [] }] };
    }
    if (sql.includes('INSERT INTO superadmin.stock_movements')) {
      return { rows: [{
        txn_id: 'movement-2',
        txn_type: 'PRJ_HOLD',
        sku_id: itemId,
        qty_delta: 0,
        qty_reserved_delta: 3,
        balance_after: 10,
        reserved_after: 4,
        ref_module_id: 'PRJ-10',
        module_type: 'PROJECT',
        reason: 'Material hold',
      }] };
    }
    if (sql.includes('SELECT item.*')) return { rows: [itemRow({ qty_reserved: 4 })] };
    return { rows: [] };
  });
  const workflow = createAdminInventoryWorkflow(pool);

  const result = await workflow.recordMovement({
    skuId: itemId,
    transactionType: 'PRJ_HOLD',
    quantity: 3,
    moduleType: 'PROJECT',
    referenceId: 'PRJ-10',
    reason: 'Material hold',
  }, { id: 'admin-1', email: 'admin@example.test' });

  assert.equal(result.item.availableToIssue, 6);
  const update = pool.calls.find((call) => call.sql.includes('UPDATE superadmin.inventory_items'));
  assert.deepEqual(update.values, [itemId, 10, 4, [], [], false]);
  const insert = pool.calls.find((call) => call.sql.includes('INSERT INTO superadmin.stock_movements'));
  assert.equal(insert.values[3], 0);
  assert.equal(insert.values[4], 3);
  assert.equal(insert.values[7], 'PRJ-10');
});

test('project issue consumes only the serial units reserved to that project', async () => {
  const pool = createPool((sql) => {
    if (sql.includes('SELECT id, qty_available, qty_reserved')) {
      return { rows: [{
        id: itemId,
        qty_available: 2,
        qty_reserved: 1,
        serial_numbers: ['SN-1', 'SN-2'],
        reserved_serial_numbers: ['SN-1'],
        is_serial_tracked: true,
      }] };
    }
    if (sql.includes('SELECT txn_type, serial_nos')) {
      return { rows: [{
        txn_type: 'PRJ_HOLD',
        serial_nos: ['SN-1'],
        qty_reserved_delta: 1,
      }] };
    }
    if (sql.includes('INSERT INTO superadmin.stock_movements')) {
      return { rows: [{
        txn_id: 'movement-3',
        txn_type: 'PRJ_OUT',
        sku_id: itemId,
        serial_nos: ['SN-1'],
        qty_delta: -1,
        qty_reserved_delta: -1,
        balance_after: 1,
        reserved_after: 0,
        ref_module_id: 'PRJ-10',
      }] };
    }
    if (sql.includes('SELECT item.*')) {
      return { rows: [itemRow({
        qty_available: 1,
        qty_reserved: 0,
        serial_numbers: ['SN-2'],
        reserved_serial_numbers: [],
        is_serial_tracked: true,
      })] };
    }
    return { rows: [] };
  });
  const workflow = createAdminInventoryWorkflow(pool);

  const result = await workflow.recordMovement({
    skuId: itemId,
    transactionType: 'PRJ_OUT',
    quantity: 1,
    referenceId: 'PRJ-10',
    moduleType: 'PROJECT',
    serialNumbers: ['SN-1'],
    reason: 'Issue held material',
  }, { id: 'admin-1', email: 'admin@example.test' });

  assert.equal(result.item.availableToIssue, 1);
  const update = pool.calls.find((call) => call.sql.includes('UPDATE superadmin.inventory_items'));
  assert.deepEqual(update.values.slice(1, 5), [1, 0, ['SN-2'], []]);
  const movement = pool.calls.find((call) => call.sql.includes('INSERT INTO superadmin.stock_movements'));
  assert.equal(movement.values[3], -1);
  assert.equal(movement.values[4], -1);
});

test('outbound movement cannot consume reserved stock and rolls back without ledger writes', async () => {
  const pool = createPool((sql) => sql.includes('SELECT id, qty_available, qty_reserved')
    ? { rows: [{ id: itemId, qty_available: 10, qty_reserved: 8, serial_numbers: [] }] }
    : { rows: [] });
  const workflow = createAdminInventoryWorkflow(pool);

  await assert.rejects(
    workflow.recordMovement({
      skuId: itemId,
      transactionType: 'JOB_OUT',
      quantity: 3,
      reason: 'Job issue',
    }, { id: 'admin-1', email: 'admin@example.test' }),
    (error) => error.statusCode === 409,
  );
  assert.equal(pool.calls.some((call) => call.sql.includes('UPDATE superadmin.inventory_items')), false);
  assert.equal(pool.calls.some((call) => call.sql.includes('INSERT INTO superadmin.stock_movements')), false);
  assert.equal(pool.calls.at(-1).sql, 'ROLLBACK');
});

test('stock cannot be edited outside the movement ledger and active stock cannot be archived', async () => {
  const pool = createPool((sql) => sql.includes('SELECT id, qty_available, qty_reserved')
    ? { rows: [{ id: itemId, qty_available: 4, qty_reserved: 0 }] }
    : { rows: [] });
  const workflow = createAdminInventoryWorkflow(pool);

  await assert.rejects(
    workflow.updateItem(itemId, { quantityAvailable: 0 }),
    (error) => error.statusCode === 400,
  );
  await assert.rejects(
    workflow.deleteItem(itemId),
    (error) => error.statusCode === 409 && /cleared/i.test(error.message),
  );
  assert.equal(pool.calls.filter((call) => call.sql === 'BEGIN').length, 1);
  assert.equal(pool.calls.some((call) => call.sql.includes('SET is_active = FALSE')), false);
});

test('invalid date and movement type are rejected before database access', async () => {
  const pool = createPool(() => ({ rows: [] }));
  const workflow = createAdminInventoryWorkflow(pool);

  await assert.rejects(
    workflow.createItem({
      skuCode: 'VFD-10',
      itemName: 'Drive module',
      category: 'Drives',
      warrantyUntil: '2026-02-31',
    }),
    (error) => error.statusCode === 400,
  );
  await assert.rejects(
    workflow.recordMovement({
      skuId: itemId,
      transactionType: 'FREEFORM',
      quantity: 2,
      reason: 'Invalid type',
    }, { id: 'admin-1' }),
    (error) => error.statusCode === 400,
  );
  assert.equal(pool.calls.length, 0);
});

test('bulk import rolls back all rows when any SKU violates a database constraint', async () => {
  const duplicate = Object.assign(new Error('duplicate SKU'), { code: '23505' });
  let itemInserts = 0;
  const pool = createPool((sql) => {
    if (sql.includes('INSERT INTO superadmin.inventory_items')) {
      itemInserts += 1;
      if (itemInserts === 2) throw duplicate;
      return { rows: [{ id: itemId }] };
    }
    if (sql.includes('SELECT item.*')) return { rows: [itemRow()] };
    return { rows: [] };
  });
  const workflow = createAdminInventoryWorkflow(pool);

  await assert.rejects(
    workflow.importItems([
      { skuCode: 'VFD-10', itemName: 'Drive module', category: 'Drives' },
      { skuCode: 'VFD-10', itemName: 'Duplicate module', category: 'Drives' },
    ], { id: 'admin-1', email: 'admin@example.test' }),
    (error) => error.code === '23505',
  );
  assert.equal(pool.calls.at(-1).sql, 'ROLLBACK');
  assert.equal(pool.calls.some((call) => call.sql === 'COMMIT'), false);
});
