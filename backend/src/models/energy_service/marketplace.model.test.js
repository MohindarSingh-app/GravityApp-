const { test } = require('node:test');
const assert = require('node:assert/strict');
const marketplaceModel = require('./marketplace.model');

test('cart reads keep unlisted products visible for cleanup', async () => {
  const unavailableItem = {
    product_id: 'product-id',
    quantity: 2,
    stock_quantity: 0,
    active: false,
  };
  let statement;
  const client = {
    async query(sql) {
      statement = sql;
      return { rows: [unavailableItem] };
    },
  };

  const items = await marketplaceModel.listCartItems('cart-id', client);

  assert.equal(items[0].active, false);
  assert.match(statement, /p\.active/);
  assert.doesNotMatch(statement, /WHERE ci\.cart_id = \$1 AND p\.active = TRUE/);
});

test('order item snapshots are inserted in one database round trip', async () => {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql, values });
      return { rowCount: 2 };
    },
  };
  const items = [
    { productId: 'product-1', sku: 'A-1', name: 'Part A', quantity: 2, price: '10.00', lineTotal: '20.00' },
    { productId: 'product-2', sku: 'B-1', name: 'Part B', quantity: 1, price: '5.00', lineTotal: '5.00' },
  ];

  await marketplaceModel.insertOrderItems('order-id', items, client);

  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /jsonb_to_recordset/);
  assert.deepEqual(JSON.parse(calls[0].values[1]), [
    { product_id: 'product-1', sku: 'A-1', name: 'Part A', quantity: 2, price: '10.00', line_total: '20.00' },
    { product_id: 'product-2', sku: 'B-1', name: 'Part B', quantity: 1, price: '5.00', line_total: '5.00' },
  ]);
});

test('stock decrement is atomic across cart products and reports partial availability', async () => {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql, values });
      return { rowCount: 1 };
    },
  };
  const items = [
    { productId: 'product-1', quantity: 2 },
    { productId: 'product-2', quantity: 1 },
  ];

  const updated = await marketplaceModel.decrementStock(items, client);

  assert.equal(updated, false);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /UNNEST\(\$1::uuid\[\], \$2::integer\[\]\)/);
  assert.match(calls[0].sql, /p\.stock_quantity >= requested\.quantity/);
  assert.deepEqual(calls[0].values, [
    ['product-1', 'product-2'],
    [2, 1],
  ]);
});

test('stock can be reduced from an unavailable cart quantity without allowing increases', async () => {
  let statement;
  const client = {
    async query(sql) {
      statement = sql;
      return { rowCount: 1 };
    },
  };

  const updated = await marketplaceModel.setCartQuantity('cart-id', 'product-id', 2, client);

  assert.equal(updated, true);
  assert.match(statement, /\$3 < ci\.quantity/);
  assert.match(statement, /p\.active = TRUE AND p\.stock_quantity >= \$3/);
});
