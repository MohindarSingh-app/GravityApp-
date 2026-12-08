const assert = require('node:assert/strict');
const test = require('node:test');
const fieldModel = require('../../models/energy_service/field.model');
const serviceRequestService = require('./customer/service.service');
const fieldService = require('./field.service');

const requestId = 'c0a80123-4567-489a-8abc-0123456789ab';

function quickServiceRequest(overrides = {}) {
  return {
    id: requestId,
    requestNumber: 'QS-2026-000005',
    categoryName: 'PLC / SCADA',
    status: 'searching',
    statusLabel: 'Searching for a partner',
    priority: 'scheduled',
    siteAddress: 'Industrial Road',
    siteCity: 'Jaipur',
    submittedAt: '2026-11-30T08:56:32.000Z',
    createdAt: '2026-11-30T08:56:32.000Z',
    updatedAt: '2026-11-30T08:56:32.000Z',
    ...overrides,
  };
}

test('job history includes company-scoped Quick Service requests in newest-first order', async () => {
  const originalListJobs = fieldModel.listJobs;
  const originalListRequests = serviceRequestService.listRequests;
  fieldModel.listJobs = async (companyId) => {
    assert.equal(companyId, 'company-1');
    return [{
      id: 'legacy-job-id',
      code: 'EC-001',
      title: 'Legacy job',
      status: 'open',
      created_at: '2026-11-29T08:56:32.000Z',
    }];
  };
  serviceRequestService.listRequests = async (user, query) => {
    assert.equal(user.company_id, 'company-1');
    assert.deepEqual(query, { page: 1, limit: 40 });
    return { items: [quickServiceRequest()] };
  };

  try {
    const result = await fieldService.listJobs({ company_id: 'company-1' });
    assert.deepEqual(result.jobs.map((job) => job.id), [
      `qs:${requestId}`,
      'legacy-job-id',
    ]);
    assert.equal(result.jobs[0].source, 'quick_service');
    assert.equal(result.jobs[0].status, 'searching');
    assert.equal(result.jobs[0].location, 'Industrial Road, Jaipur');
    assert.equal(result.jobs[0].trackingAvailable, false);
  } finally {
    fieldModel.listJobs = originalListJobs;
    serviceRequestService.listRequests = originalListRequests;
  }
});

test('Quick Service details stay company-scoped and marketplace-managed', async () => {
  const originalGetRequest = serviceRequestService.getRequest;
  const user = { company_id: 'company-1', role: 'DIRECTOR_OWNER' };
  const quote = {
    id: 'quote-1',
    revision: 1,
    status: 'pending_customer',
    serviceCharge: 1000,
    partsTotal: 250,
    totalAmount: 1250,
  };
  serviceRequestService.getRequest = async (actor, id) => {
    assert.equal(actor, user);
    assert.equal(id, requestId);
    return {
      serviceRequest: quickServiceRequest({
        status: 'assigned',
        assignedEngineerName: 'Partner',
        quote,
      }),
    };
  };

  try {
    const result = await fieldService.getJob(user, `qs:${requestId}`);
    assert.equal(result.job.status, 'assigned');
    assert.equal(result.job.engineerName, 'Partner');
    assert.deepEqual(result.job.quote, quote);
    assert.equal(result.job.estimateAmount, quote.totalAmount);
    await assert.rejects(
      fieldService.setJobStatus(user, `qs:${requestId}`, { status: 'completed' }),
      { code: 'JOB_STATUS_MANAGED_BY_MARKETPLACE' },
    );
  } finally {
    serviceRequestService.getRequest = originalGetRequest;
  }
});
