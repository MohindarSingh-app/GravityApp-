const test = require('node:test');
const assert = require('node:assert/strict');

const { db } = require('../../db/energy_provider');
const JobModel = require('../../models/energy_provider/JobModel');
const {
  JobQuoteModel,
  LiveLocationModel,
} = require('../../models/energy_provider/MarketplaceModels');
const WorkflowService = require('./workflowService');
const customerOtpService = require('../energy_service/otp.service');
const servicePaymentService = require('../energy_service/customer/service-payment.service');
const ServiceRequestSyncModel = require('../../models/energy_provider/ServiceRequestSyncModel');

test('check-in uses the latest GPS quality after recording the arrival point', async () => {
  const originals = {
    findById: JobModel.findById,
    updateById: JobModel.updateById,
    transaction: db.transaction,
    assertAssigned: WorkflowService.assertAssigned,
    updateStep: WorkflowService.updateStep,
    advanceStage: WorkflowService.advanceStage,
    appendTripPoint: WorkflowService.appendTripPoint,
    upsertLocation: LiveLocationModel.upsert,
    syncRequest: ServiceRequestSyncModel.transitionByReference,
  };
  const job = {
    id: 500,
    reference_id: 'QS-2026-000122',
    job_type: 'service',
    assigned_partner_id: 17,
    status: 'accepted',
    stage: 'accepted',
    latitude: 18.52,
    longitude: 73.85,
    trip_distance_km: 3.2,
    trip_tracking_status: 'tracking',
    trip_tracking_quality: 'incomplete',
  };
  let saved = { ...job };

  try {
    JobModel.findById = async () => saved;
    JobModel.updateById = async (_id, updates) => {
      saved = { ...saved, ...updates };
      return saved;
    };
    db.transaction = async (callback) => callback({
      get: async () => job,
    });
    WorkflowService.assertAssigned = async () => job;
    WorkflowService.updateStep = async () => {};
    WorkflowService.advanceStage = async () => {};
    WorkflowService.appendTripPoint = async () => ({
      ...job,
      trip_tracking_quality: 'verified',
      trip_distance_km: 3.2,
    });
    LiveLocationModel.upsert = async () => {};
    ServiceRequestSyncModel.transitionByReference = async () => {};

    const result = await WorkflowService.checkIn({ id: 17 }, 500, {
      location: { latitude: 18.52, longitude: 73.85, accuracyM: 25 },
    });

    assert.equal(result.trip.trackingQuality, 'verified');
    assert.equal(saved.trip_tracking_quality, 'verified');
    assert.equal(saved.trip_fee_amount, 238);
  } finally {
    JobModel.findById = originals.findById;
    JobModel.updateById = originals.updateById;
    db.transaction = originals.transaction;
    WorkflowService.assertAssigned = originals.assertAssigned;
    WorkflowService.updateStep = originals.updateStep;
    WorkflowService.advanceStage = originals.advanceStage;
    WorkflowService.appendTripPoint = originals.appendTripPoint;
    LiveLocationModel.upsert = originals.upsertLocation;
    ServiceRequestSyncModel.transitionByReference = originals.syncRequest;
  }
});

test('trip tracking started after acceptance remains unverified without a measured route', async () => {
  const originalUpdateById = JobModel.updateById;
  const job = {
    id: 503,
    trip_tracking_status: 'awaiting_location',
    trip_tracking_quality: 'unverified',
    trip_distance_km: 0,
    trip_last_latitude: null,
    trip_last_longitude: null,
  };
  try {
    JobModel.updateById = async (_id, updates) => updates;
    const updated = await WorkflowService.appendTripPoint(job, {
      latitude: 18.52,
      longitude: 73.85,
      accuracyM: 25,
    }, {});

    assert.equal(updated.trip_tracking_quality, 'incomplete');
    assert.equal(updated.trip_tracking_gap_detected, true);
  } finally {
    JobModel.updateById = originalUpdateById;
  }
});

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
        gst_rate: record.gstRate,
        gst_amount: record.gstAmount,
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
    assert.equal(savedQuote.gstRate, 18);
    assert.equal(savedQuote.gstAmount, 225.18);
    assert.equal(result.quote.status, 'pending_customer');
    assert.equal(result.quote.subtotalAmount, 1251);
    assert.equal(result.quote.totalAmount, 1476.18);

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
  const originalGetPartnerPaymentStatus = servicePaymentService.getPartnerPaymentStatus;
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
    let paymentStatus = 'due';
    servicePaymentService.getPartnerPaymentStatus = async () => ({ status: paymentStatus, amount: 1250 });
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
    await assert.rejects(
      WorkflowService.requestCompletionOtp({ id: 17 }, 502),
      { status: 409 },
    );
    assert.equal(otpRequest, undefined);
    paymentStatus = 'paid';
    const result = await WorkflowService.requestCompletionOtp({ id: 17 }, 502);
    assert.equal(otpRequest.identifier, job.customer_phone);
    assert.equal(otpRequest.channel, 'sms');
    assert.equal(otpRequest.purpose, 'svc_completion:QS-2026-000124');
    assert.match(otpRequest.purpose, /^svc_completion:QS-\d{4}-\d{6}$/);
    assert.equal(result.deliveryChannel, 'sms');
  } finally {
    JobModel.findById = originalFindById;
    customerOtpService.sendOtp = originalSendOtp;
    servicePaymentService.getPartnerPaymentStatus = originalGetPartnerPaymentStatus;
  }
});
