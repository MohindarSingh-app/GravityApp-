const { test } = require('node:test');
const assert = require('node:assert/strict');
const marketplaceModel = require('../../models/energy_service/marketplace.model');
const customerPayments = require('./customer/service-payment.service');
const marketplaceService = require('./marketplace.service');

const user = {
  id: 'user-id',
  company_id: 'company-id',
  role: 'DIRECTOR_OWNER',
};

function replace(target, key, value) {
  const original = target[key];
  target[key] = value;
  return () => {
    target[key] = original;
  };
}

test('cart reports unlisted and over-stocked items as unavailable', async () => {
  const restoreCart = replace(marketplaceModel, 'getOrCreateCart', async () => ({ id: 'cart-id' }));
  const restoreItems = replace(marketplaceModel, 'listCartItems', async () => [
    {
      product_id: 'unlisted-id',
      quantity: 1,
      stock_quantity: 4,
      active: false,
      price: '10.00',
      currency: 'INR',
      line_total: '10.00',
    },
    {
      product_id: 'over-stocked-id',
      quantity: 5,
      stock_quantity: 2,
      active: true,
      price: '5.00',
      currency: 'INR',
      line_total: '25.00',
    },
  ]);
  try {
    const cart = await marketplaceService.getCart(user);
    assert.equal(cart.hasUnavailableItems, true);
    assert.equal(cart.items[0].available, false);
    assert.equal(cart.items[1].available, false);
  } finally {
    restoreCart();
    restoreItems();
  }
});

test('checkout refuses unlisted cart products before creating an order', async () => {
  const calls = [];
  const client = {
    async query(statement) {
      calls.push(statement);
      return { rows: [] };
    },
    release() {},
  };
  const restoreDb = replace(marketplaceModel, 'db', () => ({ connect: async () => client }));
  const restoreSite = replace(marketplaceModel, 'findSite', async () => ({ id: 'site-id' }));
  const restoreCart = replace(marketplaceModel, 'getOrCreateCart', async () => ({ id: 'cart-id' }));
  const restoreItems = replace(marketplaceModel, 'lockCartItems', async () => [{
    product_id: 'unlisted-id',
    quantity: 1,
    stock_quantity: 4,
    active: false,
  }]);
  const restorePayments = replace(customerPayments, 'assertMarketplacePaymentsEnabled', () => {});

  try {
    await assert.rejects(
      marketplaceService.checkout(user, {
        siteId: 'site-id',
        paymentMode: 'provider',
      }),
      (error) => error.code === 'PRODUCT_UNAVAILABLE',
    );
    assert.deepEqual(calls, ['BEGIN', 'ROLLBACK']);
  } finally {
    restoreDb();
    restoreSite();
    restoreCart();
    restoreItems();
    restorePayments();
  }
});

test('provider checkout requests use no-charge sandbox settlement in demo mode', async () => {
  const originalDemoMode = process.env.DEMO_MODE_ENABLED;
  process.env.DEMO_MODE_ENABLED = 'true';
  const order = {
    id: 'demo-order-id',
    order_number: 52,
    status: 'confirmed',
    total: '12.00',
    currency: 'INR',
    payment_mode: 'sandbox',
    created_at: '2026-01-01T00:00:00.000Z',
  };
  const payment = {
    provider: 'sandbox',
    provider_reference: 'SANDBOX-52',
    status: 'succeeded',
  };
  const calls = [];
  const client = {
    async query(statement) {
      calls.push(statement);
      return { rows: [] };
    },
    release() {},
  };
  const restoreDb = replace(marketplaceModel, 'db', () => ({ connect: async () => client }));
  const restoreSite = replace(marketplaceModel, 'findSite', async () => ({
    id: 'site-id',
    site_name: 'Demo site',
    address: '1 Test Road',
    city: 'Test City',
    state: 'Test State',
    pincode: '000000',
  }));
  const restoreCart = replace(marketplaceModel, 'getOrCreateCart', async () => ({ id: 'cart-id' }));
  const restoreItems = replace(marketplaceModel, 'lockCartItems', async () => [{
    product_id: 'product-id',
    quantity: 1,
    stock_quantity: 3,
    active: true,
    currency: 'INR',
    price: '10.00',
    sku: 'DEMO-1',
    name: 'Demo product',
  }]);
  const restoreCreateOrder = replace(marketplaceModel, 'createOrder', async (record) => {
    assert.equal(record.paymentMode, 'sandbox');
    return order;
  });
  const restoreInsertItems = replace(marketplaceModel, 'insertOrderItems', async () => {});
  const restoreDecrementStock = replace(marketplaceModel, 'decrementStock', async () => true);
  const restoreSettle = replace(marketplaceModel, 'settleSandbox', async () => ({ order, payment }));
  const restoreClearCart = replace(marketplaceModel, 'clearCart', async () => {});

  try {
    const result = await marketplaceService.checkout(user, {
      siteId: 'site-id',
      paymentMode: 'provider',
    });
    assert.equal(result.sandbox, true);
    assert.equal(result.order.status, 'confirmed');
    assert.equal(result.payment.charged, false);
    assert.deepEqual(calls, ['BEGIN', 'COMMIT']);
  } finally {
    restoreDb();
    restoreSite();
    restoreCart();
    restoreItems();
    restoreCreateOrder();
    restoreInsertItems();
    restoreDecrementStock();
    restoreSettle();
    restoreClearCart();
    if (originalDemoMode === undefined) delete process.env.DEMO_MODE_ENABLED;
    else process.env.DEMO_MODE_ENABLED = originalDemoMode;
  }
});

test('paid provider orders cannot be cancelled before the refund flow exists', async () => {
  const calls = [];
  let statusUpdated = false;
  const client = {
    async query(statement) {
      calls.push(statement);
      return { rows: [] };
    },
    release() {},
  };
  const restoreDb = replace(marketplaceModel, 'db', () => ({ connect: async () => client }));
  const restoreLock = replace(marketplaceModel, 'lockOrder', async () => ({
    id: 'order-id',
    status: 'confirmed',
    payment_mode: 'provider',
    payment_status: 'succeeded',
  }));
  const restoreUpdate = replace(marketplaceModel, 'updateOrderStatus', async () => {
    statusUpdated = true;
  });

  try {
    await assert.rejects(
      marketplaceService.changeOrderStatus(user, 'order-id', { status: 'cancelled' }),
      (error) => error.code === 'MARKETPLACE_REFUND_REQUIRED',
    );
    assert.equal(statusUpdated, false);
    assert.deepEqual(calls, ['BEGIN', 'ROLLBACK']);
  } finally {
    restoreDb();
    restoreLock();
    restoreUpdate();
  }
});
