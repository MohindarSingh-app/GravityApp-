const test = require('node:test');
const assert = require('node:assert/strict');

const { db } = require('../../db/energy_provider');
const JobModel = require('../../models/energy_provider/JobModel');
const { JobQuoteModel } = require('../../models/energy_provider/MarketplaceModels');
const WorkflowService = require('./workflowService');
const customerOtpService = require('../energy_service/otp.service');

test('linked service estimates are calculated and held for customer approval', async () => {
  const originals = {
    findById: JobModel.findById,
    transaction: db.transaction,
    findLatestByJob: JobQuoteModel.findLatestByJob,
    create: JobQuoteModel.create,
  };
  const job = {
    id: 501,
    reference_id: 'QS-2026-000123',
    assigned_partner_id: 17,
    status: 'in_progress',
    stage: 'diagnosed',
  };
  let latest = null;
  let savedQuote = null;

  try {
    JobModel.findById = async () => job;
    db.transaction = async (callback) => callback({
      get: async () => job,
    });
    JobQuoteModel.findLatestByJob = async () => latest;
    JobQuoteModel.create = async (record) => {
      savedQuote = record;
      latest = {
        ...record,
        id: 801,
        service_charge: record.serviceCharge,
        parts_total: record.partsTotal,
        total_amount: record.totalAmount,
        created_at: '2026-01-01T00:00:00.000Z',
      };
      return latest;
    };

    const result = await WorkflowService.submitEstimate({ id: 17 }, 501, {
      serviceCharge: 1000,
      parts: [{ name: 'Cooling fan', quantity: 2, unitCost: 125.5, lineTotal: 0 }],
    });

    assert.equal(savedQuote.status, 'pending_customer');
    assert.equal(savedQuote.revision, 1);
    assert.equal(savedQuote.parts[0].lineTotal, 251);
    assert.equal(savedQuote.partsTotal, 251);
    assert.equal(savedQuote.totalAmount, 1251);
    assert.equal(result.quote.status, 'pending_customer');

    await assert.rejects(
      WorkflowService.submitEstimate({ id: 17 }, 501, {
        serviceCharge: 200,
        parts: [],
      }),
      { status: 409 },
    );
    assert.equal(savedQuote.revision, 1);
  } finally {
    JobModel.findById = originals.findById;
    db.transaction = originals.transaction;
    JobQuoteModel.findLatestByJob = originals.findLatestByJob;
    JobQuoteModel.create = originals.create;
  }
});

test('linked service jobs cannot record unapproved parts and receive job-specific OTPs', async () => {
  const originalFindById = JobModel.findById;
  const originalSendOtp = customerOtpService.sendOtp;
  const job = {
    id: 502,
    reference_id: 'QS-2026-000124',
    assigned_partner_id: 17,
    status: 'in_progress',
    stage: 'photos_done',
    customer_otp: '123456',
    customer_phone: '+919876543210',
  };

  try {
    JobModel.findById = async () => job;
    await assert.rejects(
      WorkflowService.saveParts({ id: 17 }, 502, {
        parts: [{ name: 'Fuse', quantity: 1, unitCost: 10 }],
      }),
      { status: 409 },
    );

    let otpRequest;
    customerOtpService.sendOtp = async (input) => {
      otpRequest = input;
      return { expiresIn: 300, cooldownSeconds: 30 };
    };
    const result = await WorkflowService.requestCompletionOtp({ id: 17 }, 502);
    assert.equal(otpRequest.identifier, job.customer_phone);
    assert.equal(otpRequest.channel, 'sms');
    assert.equal(otpRequest.purpose, 'svc_completion:QS-2026-000124');
    assert.match(otpRequest.purpose, /^svc_completion:QS-\d{4}-\d{6}$/);
    assert.equal(result.deliveryChannel, 'sms');
  } finally {
    JobModel.findById = originalFindById;
    customerOtpService.sendOtp = originalSendOtp;
  }
});
