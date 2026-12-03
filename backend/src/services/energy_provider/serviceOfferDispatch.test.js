const assert = require('node:assert/strict');
const test = require('node:test');
const { createServiceOfferDispatch, isWithinServiceArea } = require('./serviceOfferDispatch');

test('service-area matching is case-insensitive and does not require idle GPS tracking', () => {
  assert.equal(isWithinServiceArea({ service_areas: 'Pune, Mumbai' }, { site_area: 'pune' }), true);
  assert.equal(isWithinServiceArea({ service_areas: 'Mumbai' }, { site_area: 'Pune' }), false);
  assert.equal(isWithinServiceArea({ service_areas: 'Mumbai' }, {}), false);
  assert.equal(isWithinServiceArea({ service_areas: '' }, { site_area: 'Pune' }), true);
});

test('new jobs notify only available partners whose marketplace feed includes the job', async () => {
  const notifications = [];
  const offeredKeys = new Set();
  const job = { id: 11, reference_id: 'QS-2026-000002', status: 'open', target_role: 'service_partner', job_type: 'service', site_area: 'Pune', title: 'Electrician service' };
  const dispatch = createServiceOfferDispatch({
    jobModel: { findByReference: async () => job },
    userModel: {
      findAvailable: async () => [
        { id: 1, service_areas: 'Pune' },
        { id: 2, service_areas: 'Mumbai' },
      ],
    },
    notificationModel: {
      createJobOfferIfMissing: async (input) => {
        const key = `${input.partnerId}:${input.jobId}`;
        if (offeredKeys.has(key)) return false;
        offeredKeys.add(key);
        notifications.push({ ...input, partner_id: input.partnerId, job_id: input.jobId, type: 'job_offer' });
        return true;
      },
    },
    listOpenJobs: async (partner) => partner.id === 1 ? [{ id: 11 }] : [{ id: 11 }],
  });

  assert.deepEqual(await dispatch.forJobReference(job.reference_id), { offeredCount: 1 });
  assert.equal(notifications[0].partner_id, 1);
  assert.equal(notifications[0].type, 'job_offer');
});

test('an available partner receives each eligible open offer once', async () => {
  const notifications = [];
  const offeredKeys = new Set();
  const partner = { id: 3, role: 'service_partner', status: 'approved', is_online: true, is_busy: false, service_areas: 'Pune' };
  const job = { id: 12, status: 'open', job_type: 'service', site_area: 'Pune', title: 'VFD repair' };
  const dispatch = createServiceOfferDispatch({
    jobModel: {
      findOpenForRole: async () => [job],
    },
    userModel: {},
    notificationModel: {
      createJobOfferIfMissing: async (input) => {
        const key = `${input.partnerId}:${input.jobId}`;
        if (offeredKeys.has(key)) return false;
        offeredKeys.add(key);
        notifications.push({ ...input, job_id: input.jobId, type: 'job_offer' });
        return true;
      },
    },
    listOpenJobs: async () => [{ id: 12 }],
  });

  assert.deepEqual(await dispatch.forAvailablePartner(partner), { offeredCount: 1 });
  assert.deepEqual(await dispatch.forAvailablePartner(partner), { offeredCount: 0 });
  assert.equal(notifications.length, 1);
});

test('parallel dispatch attempts use the idempotent offer writer', async () => {
  const notifications = [];
  const offeredKeys = new Set();
  const job = { id: 21, status: 'open', job_type: 'service', target_role: 'service_partner', site_area: 'Pune', title: 'Electrical repair' };
  const partner = { id: 9, role: 'service_partner', status: 'approved', is_online: true, is_busy: false, service_areas: 'Pune' };
  const dispatch = createServiceOfferDispatch({
    jobModel: { findByReference: async () => job },
    userModel: { findAvailable: async () => [partner] },
    notificationModel: {
      createJobOfferIfMissing: async (input) => {
        const key = `${input.partnerId}:${input.jobId}`;
        if (offeredKeys.has(key)) return false;
        offeredKeys.add(key);
        notifications.push(input);
        return true;
      },
    },
    listOpenJobs: async () => [{ id: job.id }],
  });

  const results = await Promise.all([
    dispatch.forJobReference('QS-2026-000021'),
    dispatch.forJobReference('QS-2026-000021'),
  ]);
  assert.deepEqual(results.map((result) => result.offeredCount).sort(), [0, 1]);
  assert.equal(notifications.length, 1);
});
