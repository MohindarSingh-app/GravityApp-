const assert = require('node:assert/strict');
const test = require('node:test');
const { db } = require('../../db/energy_provider');
const ServiceRequestSyncModel = require('./ServiceRequestSyncModel');

test('service assignment records a customer-visible acceptance notification event', async () => {
  const originalDriver = db.driver;
  const statements = [];
  db.driver = 'postgres';

  try {
    const result = await ServiceRequestSyncModel.transitionByReference(
      'QS-2026-000123',
      {
        fromStatuses: ['searching'],
        toStatus: 'assigned',
        assignedEngineerName: 'Energy Hub Partner',
      },
      {
        get: async () => ({ id: '00000000-0000-0000-0000-000000000123', status: 'searching' }),
        run: async (sql, params) => {
          statements.push({ sql, params });
          return { affectedRows: 1 };
        },
      },
    );

    assert.deepEqual(result, {
      id: '00000000-0000-0000-0000-000000000123',
      status: 'assigned',
    });
    const notification = statements.find(({ sql }) => sql.includes('INSERT INTO public.audit_logs'));
    assert.ok(notification);
    assert.match(notification.sql, /customer\.service\.accepted/);
    assert.deepEqual(notification.params, ['00000000-0000-0000-0000-000000000123', 'Energy Hub Partner']);
  } finally {
    db.driver = originalDriver;
  }
});
