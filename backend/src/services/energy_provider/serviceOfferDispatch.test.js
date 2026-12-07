const assert = require('node:assert/strict');
const test = require('node:test');
const {
  createServiceOfferDispatch,
  distanceKm,
  isWithinServiceArea,
  rankPartnersForJob,
} = require('./serviceOfferDispatch');

const job = {
  id: 11,
  reference_id: 'QS-2026-000011',
  status: 'open',
  target_role: 'service_partner',
  job_type: 'service',
  site_area: 'Pune',
  title: 'Electrical repair',
  latitude: 18.52,
  longitude: 73.85,
};

function createHarness({ partners = [], offerWindowMs = 20000, retryCooldownMs = 60000 } = {}) {
  const rows = [];
  const notifications = [];
  let nextResponseId = 1;
  let transactionQueue = Promise.resolve();
  const handle = {};
  const database = {
    transaction(callback) {
      const current = transactionQueue.then(() => callback(handle));
      transactionQueue = current.then(() => undefined, () => undefined);
      return current;
    },
  };
  const responseModel = {
    findByJob: async (jobId) => rows.filter((row) => String(row.job_id) === String(jobId)),
    findActiveOfferForJob: async (jobId, timestamp) => rows.find((row) =>
      String(row.job_id) === String(jobId)
      && row.response === 'offered'
      && new Date(row.offer_expires_at).getTime() > new Date(timestamp).getTime(),
    ) || null,
    findActiveOfferForPartner: async (partnerId, timestamp) => rows.filter((row) =>
      String(row.partner_id) === String(partnerId)
      && row.response === 'offered'
      && new Date(row.offer_expires_at).getTime() > new Date(timestamp).getTime(),
    ).map((row) => ({ job_id: row.job_id })),
    findExpiredOffers: async (timestamp, limit) => rows
      .filter((row) => row.response === 'offered'
        && new Date(row.offer_expires_at).getTime() <= new Date(timestamp).getTime())
      .slice(0, limit)
      .map((row) => ({ job_id: row.job_id, partner_id: row.partner_id })),
    createOffer: async ({ jobId, partnerId, expiresAt }) => {
      const row = {
        id: nextResponseId++,
        job_id: jobId,
        partner_id: partnerId,
        response: 'offered',
        offer_expires_at: expiresAt,
        created_at: new Date().toISOString(),
      };
      rows.push(row);
      return row;
    },
    updateById: async (id, updates) => {
      const row = rows.find((item) => item.id === id);
      Object.assign(row, {
        response: updates.response,
        offer_expires_at: updates.offerExpiresAt,
        created_at: updates.createdAt,
      });
      return row;
    },
  };
  const dispatch = createServiceOfferDispatch({
    database,
    jobModel: {
      findById: async (jobId) => String(jobId) === String(job.id) ? job : null,
      findByReference: async () => job,
      findOpenForRole: async () => [job],
      lockOpenServiceJob: async (jobId) => String(jobId) === String(job.id) && job.status === 'open' ? job : null,
    },
    userModel: {
      findAvailableWithFreshLocation: async () => partners,
    },
    responseModel,
    notificationModel: {
      createJobOfferIfMissing: async (input) => {
        notifications.push(input);
        return true;
      },
    },
    listEligibleJobs: async () => [{ id: job.id }],
    offerWindowMs,
    retryCooldownMs,
  });

  return { dispatch, rows, notifications, partners };
}

function partner(id, latitude, longitude, travelRadiusKm = 0) {
  return {
    id,
    role: 'service_partner',
    status: 'approved',
    is_online: true,
    is_busy: false,
    service_areas: 'Pune',
    current_latitude: latitude,
    current_longitude: longitude,
    location_accuracy_m: 10,
    travel_radius_km: travelRadiusKm,
  };
}

test('service-area matching remains case-insensitive', () => {
  assert.equal(isWithinServiceArea({ service_areas: 'Pune, Mumbai' }, { site_area: 'pune' }), true);
  assert.equal(isWithinServiceArea({ service_areas: 'Mumbai' }, { site_area: 'Pune' }), false);
  assert.equal(isWithinServiceArea({ service_areas: 'Mumbai' }, {}), false);
  assert.equal(isWithinServiceArea({ service_areas: '' }, { site_area: 'Pune' }), true);
});

test('nearest eligible partner is first, with deterministic tie breaking and radius enforcement', () => {
  const nearest = partner(2, 18.52, 73.851, 5);
  const tied = partner(1, 18.52, 73.851, 5);
  const outsideRadius = partner(3, 18.52, 74, 5);
  const outsideDispatchLimit = partner(5, 18.62, 73.85);
  const wrongArea = { ...partner(4, 18.52, 73.8501), service_areas: 'Mumbai' };
  assert.ok(distanceKm(18.52, 73.85, 18.52, 73.851) > 0);
  assert.deepEqual(
    rankPartnersForJob([nearest, tied, outsideRadius, outsideDispatchLimit, wrongArea], job)
      .map((item) => item.id),
    [1, 2],
  );
  assert.deepEqual(rankPartnersForJob([partner(5, 18.52, 73.85)], { ...job, latitude: null }), []);
});

test('nearby customer map data is anonymous and contains only approximate eligible locations', async () => {
  const { dispatch } = createHarness({
    partners: [
      partner(1, 18.52, 73.86),
      partner(2, 18.526, 73.851),
    ],
  });
  const nearby = await dispatch.listNearbyCandidatesForJob(job.id);
  assert.equal(nearby.length, 2);
  assert.deepEqual(Object.keys(nearby[0]), ['markerId', 'latitude', 'longitude', 'distanceKm']);
  assert.equal(nearby[0].latitude, 18.53);
  assert.ok(nearby[0].distanceKm < nearby[1].distanceKm);
});

test('dispatch creates one expiring offer for the nearest partner, then advances after expiry', async () => {
  const { dispatch, rows, notifications } = createHarness({
    partners: [
      partner(1, 18.52, 73.86),
      partner(2, 18.52, 73.851),
    ],
    offerWindowMs: 1,
  });

  assert.deepEqual(await dispatch.forJobReference(job.reference_id), { offeredCount: 1 });
  assert.equal(rows[0].partner_id, 2);
  assert.equal(rows[0].response, 'offered');
  assert.equal(notifications[0].partnerId, 2);

  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(await dispatch.processExpiredOffers(), { processedCount: 1, offeredCount: 1 });
  assert.deepEqual(rows.map((row) => [row.partner_id, row.response]), [[2, 'expired'], [1, 'offered']]);
  assert.equal(notifications[1].partnerId, 1);
});

test('parallel dispatch attempts do not create multiple active recipients', async () => {
  const { dispatch, rows, notifications } = createHarness({
    partners: [partner(1, 18.52, 73.851), partner(2, 18.52, 73.86)],
  });
  const results = await Promise.all([
    dispatch.forJobReference(job.reference_id),
    dispatch.forJobReference(job.reference_id),
  ]);
  assert.deepEqual(results.map((result) => result.offeredCount).sort(), [0, 1]);
  assert.equal(rows.filter((row) => row.response === 'offered').length, 1);
  assert.equal(notifications.length, 1);
});

test('taking a partner offline immediately expires their offer and advances the queue', async () => {
  const { dispatch, rows } = createHarness({
    partners: [partner(1, 18.52, 73.851), partner(2, 18.52, 73.86)],
  });
  await dispatch.forJobReference(job.reference_id);
  assert.deepEqual(await dispatch.partnerUnavailable(1), { offeredCount: 1 });
  assert.deepEqual(rows.map((row) => [row.partner_id, row.response]), [[1, 'expired'], [2, 'offered']]);
});

test('a job remains pending and is offered when an eligible partner later becomes available', async () => {
  const { dispatch, rows, partners } = createHarness();
  assert.deepEqual(await dispatch.forJobReference(job.reference_id), { offeredCount: 0 });
  assert.equal(rows.length, 0);

  const newlyAvailable = partner(7, 18.52, 73.851);
  partners.push(newlyAvailable);
  assert.deepEqual(await dispatch.forAvailablePartner(newlyAvailable), { offeredCount: 1 });
  assert.deepEqual(rows.map((row) => [row.partner_id, row.response]), [[7, 'offered']]);
});

test('an expired partner can be retried after the cooldown', async () => {
  const { dispatch, rows } = createHarness({
    partners: [partner(1, 18.52, 73.851)],
    offerWindowMs: 1,
    retryCooldownMs: 40,
  });
  await dispatch.forJobReference(job.reference_id);

  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual(await dispatch.processExpiredOffers(), { processedCount: 1, offeredCount: 0 });
  assert.equal(rows[0].response, 'expired');

  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(await dispatch.forAvailablePartner(partner(1, 18.52, 73.851)), { offeredCount: 1 });
  assert.deepEqual(rows.map((row) => [row.partner_id, row.response]), [
    [1, 'expired'],
    [1, 'offered'],
  ]);
});
