const assert = require('node:assert/strict');
const { test } = require('node:test');
const RegistrationModel = require('../../models/energy_provider/RegistrationModel');
const EarningsService = require('./earningsService');

test('partners cannot mark their own earnings as paid', async () => {
  await assert.rejects(
    EarningsService.markPaid({ id: 12, role: 'service_partner' }, '8'),
    { status: 403, message: /Partners cannot mark earnings as paid/ },
  );
});

test('expired dispute suspensions restore the previous application status', async () => {
  const originalUpdateById = RegistrationModel.updateById;
  const application = {
    id: 19,
    status: 'suspended',
    suspension_until: new Date(Date.now() - 1000).toISOString(),
    suspension_previous_status: 'rejected',
  };
  let update;
  try {
    RegistrationModel.updateById = async (id, changes) => {
      update = { id, changes };
      return { ...application, ...changes };
    };

    const restored = await RegistrationModel.restoreExpiredDisputeSuspension(application);

    assert.deepEqual(update, {
      id: 19,
      changes: {
        status: 'rejected',
        suspension_until: null,
        suspension_previous_status: null,
      },
    });
    assert.equal(restored.status, 'rejected');
  } finally {
    RegistrationModel.updateById = originalUpdateById;
  }
});
