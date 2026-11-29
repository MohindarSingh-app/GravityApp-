const assert = require('node:assert/strict');
const { test } = require('node:test');
const { EarningsModel } = require('../../models/energy_provider/MarketplaceModels');
const RegistrationModel = require('../../models/energy_provider/RegistrationModel');
const { db } = require('../../db/energy_provider/index');
const EarningsService = require('./earningsService');

test('markPaid blocks earnings until verification and bank confirmation are complete', async () => {
  const originalFindByPartner = EarningsModel.findByPartner;
  const originalFindLatestSubmittedByUserAndRole = RegistrationModel.findLatestSubmittedByUserAndRole;
  const originalUpdateById = EarningsModel.updateById;
  const originalTransaction = db.transaction;
  let updated = false;
  try {
    EarningsModel.findByPartner = async () => [{ id: 8, status: 'pending' }];
    RegistrationModel.findLatestSubmittedByUserAndRole = async () => ({
      status: 'approved',
      reverification_required: true,
      penny_drop_verified: true,
    });
    db.transaction = async (operation) => operation({
      get: async () => ({ id: 8, job_id: null, status: 'pending', bank_reference: '' }),
    });
    EarningsModel.updateById = async () => { updated = true; };

    await assert.rejects(
      EarningsService.markPaid({ id: 12, role: 'service_partner' }, '8'),
      { status: 409, message: /Payouts are locked/ },
    );
    assert.equal(updated, false);

    RegistrationModel.findLatestSubmittedByUserAndRole = async () => ({
      status: 'approved',
      reverification_required: false,
      penny_drop_verified: true,
    });
    EarningsModel.updateById = async () => ({ id: 8, status: 'paid' });
    assert.equal(
      (await EarningsService.markPaid({ id: 12, role: 'service_partner' }, '8')).status,
      'paid',
    );
  } finally {
    EarningsModel.findByPartner = originalFindByPartner;
    RegistrationModel.findLatestSubmittedByUserAndRole = originalFindLatestSubmittedByUserAndRole;
    EarningsModel.updateById = originalUpdateById;
    db.transaction = originalTransaction;
  }
});

test('markPaid rejects non-pending rows and unresolved dispute holds without changing earnings', async () => {
  const originalFindByPartner = EarningsModel.findByPartner;
  const originalFindLatestSubmittedByUserAndRole = RegistrationModel.findLatestSubmittedByUserAndRole;
  const originalUpdateById = EarningsModel.updateById;
  const originalTransaction = db.transaction;
  let updated = false;
  let currentStatus = 'pending';
  try {
    EarningsModel.findByPartner = async () => [{ id: 8, job_id: 22, status: 'pending' }];
    RegistrationModel.findLatestSubmittedByUserAndRole = async () => ({
      status: 'approved',
      reverification_required: false,
      penny_drop_verified: true,
    });
    db.transaction = async (operation) => operation({
      get: async (sql) => sql.includes('SELECT * FROM `earnings`')
        ? { id: 8, job_id: 22, status: currentStatus }
        : { reference: 'DSP-2026-00001' },
    });
    EarningsModel.updateById = async () => { updated = true; };

    await assert.rejects(
      EarningsService.markPaid({ id: 12, role: 'service_partner' }, '8'),
      { status: 409, message: /held by an unresolved dispute/ },
    );
    assert.equal(updated, false);

    EarningsModel.findByPartner = async () => [{ id: 8, job_id: 22, status: 'failed' }];
    currentStatus = 'failed';
    await assert.rejects(
      EarningsService.markPaid({ id: 12, role: 'service_partner' }, '8'),
      { status: 409, message: /Only pending earnings/ },
    );
    assert.equal(updated, false);
  } finally {
    EarningsModel.findByPartner = originalFindByPartner;
    RegistrationModel.findLatestSubmittedByUserAndRole = originalFindLatestSubmittedByUserAndRole;
    EarningsModel.updateById = originalUpdateById;
    db.transaction = originalTransaction;
  }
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
