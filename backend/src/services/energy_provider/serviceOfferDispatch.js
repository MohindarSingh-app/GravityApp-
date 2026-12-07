const { db, nowIso } = require('../../db/energy_provider/index');

const OFFER_WINDOW_MS = 20 * 1000;
const OFFER_RETRY_COOLDOWN_MS = 60 * 1000;
const LOCATION_FRESHNESS_MS = 2 * 60 * 1000;
const EARTH_RADIUS_KM = 6371;
const MAX_SERVICE_DISPATCH_RADIUS_KM = 10;

function normalizeArea(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isWithinServiceArea(user, job) {
  const areas = String(user.service_areas || '')
    .split(',')
    .map(normalizeArea)
    .filter(Boolean);
  const siteArea = normalizeArea(job.site_area || job.siteArea);
  if (!areas.length) return true;
  if (!siteArea) return false;
  return areas.some((area) => area === siteArea || area.includes(siteArea) || siteArea.includes(area));
}

function validCoordinate(latitude, longitude) {
  return latitude !== null
    && latitude !== undefined
    && longitude !== null
    && longitude !== undefined
    && String(latitude).trim() !== ''
    && String(longitude).trim() !== ''
    && Number.isFinite(Number(latitude))
    && Number(latitude) >= -90
    && Number(latitude) <= 90
    && Number.isFinite(Number(longitude))
    && Number(longitude) >= -180
    && Number(longitude) <= 180;
}

function distanceKm(fromLatitude, fromLongitude, toLatitude, toLongitude) {
  const toRadians = (degrees) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(toLatitude - fromLatitude);
  const longitudeDelta = toRadians(toLongitude - fromLongitude);
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(toRadians(fromLatitude))
      * Math.cos(toRadians(toLatitude))
      * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function rankPartnersForJob(partners, job) {
  if (!validCoordinate(job.latitude, job.longitude)) return [];
  const jobLatitude = Number(job.latitude);
  const jobLongitude = Number(job.longitude);

  return partners
    .filter((partner) => isWithinServiceArea(partner, job)
      && validCoordinate(partner.current_latitude, partner.current_longitude))
    .map((partner) => ({
      partner,
      distanceKm: distanceKm(
        jobLatitude,
        jobLongitude,
        Number(partner.current_latitude),
        Number(partner.current_longitude),
      ),
    }))
    .filter(({ partner, distanceKm: distance }) => {
      const radius = Number(partner.travel_radius_km || 0);
      return distance <= MAX_SERVICE_DISPATCH_RADIUS_KM && (!radius || distance <= radius);
    })
    .sort((left, right) =>
      left.distanceKm - right.distanceKm
      || String(left.partner.id).localeCompare(String(right.partner.id), undefined, { numeric: true }),
    )
    .map(({ partner }) => partner);
}

function createServiceOfferDispatch({
  database = db,
  jobModel,
  userModel,
  responseModel,
  notificationModel,
  listEligibleJobs,
  offerWindowMs = OFFER_WINDOW_MS,
  retryCooldownMs = OFFER_RETRY_COOLDOWN_MS,
  locationFreshnessMs = LOCATION_FRESHNESS_MS,
}) {
  async function createNextOffer(jobId, handle, lockedJob = null) {
    const job = lockedJob || await jobModel.lockOpenServiceJob(jobId, handle);
    if (!job) return { offeredCount: 0 };

    const timestamp = nowIso();
    if (await responseModel.findActiveOfferForJob(job.id, timestamp, handle)) {
      return { offeredCount: 0 };
    }

    const [loadedResponses, partners] = await Promise.all([
      responseModel.findByJob(job.id, handle),
      userModel.findAvailableWithFreshLocation(
        job.target_role,
        new Date(Date.now() - locationFreshnessMs).toISOString(),
        handle,
      ),
    ]);
    const expiredResponses = loadedResponses.filter((response) =>
      response.response === 'offered'
      && response.offer_expires_at
      && new Date(response.offer_expires_at).getTime() <= new Date(timestamp).getTime(),
    );
    for (const response of expiredResponses) {
      await responseModel.updateById(response.id, {
        response: 'expired',
        offerExpiresAt: null,
        createdAt: timestamp,
      }, handle);
    }
    const expiredIds = new Set(expiredResponses.map((response) => String(response.id)));
    const responses = loadedResponses.map((response) =>
      expiredIds.has(String(response.id))
        ? { ...response, response: 'expired', offer_expires_at: null, created_at: timestamp }
        : response,
    );
    const responseByPartner = new Map(responses.map((response) => [String(response.partner_id), response]));
    const rankedCandidates = rankPartnersForJob(partners, job);
    const neverOffered = rankedCandidates.filter((partner) => !responseByPartner.has(String(partner.id)));
    const retryable = rankedCandidates.filter((partner) => {
      const response = responseByPartner.get(String(partner.id));
      return response?.response === 'expired'
        && new Date(response.created_at).getTime() + retryCooldownMs <= new Date(timestamp).getTime();
    });

    for (const partner of [...neverOffered, ...retryable]) {
      const eligibleJobs = await listEligibleJobs(partner);
      if (!eligibleJobs.some((eligible) => String(eligible.id) === String(job.id))) continue;

      const expiresAt = new Date(Date.now() + offerWindowMs).toISOString();
      await responseModel.createOffer({
        jobId: job.id,
        partnerId: partner.id,
        expiresAt,
      }, handle);
      await notificationModel.createJobOfferIfMissing({
        partnerId: partner.id,
        jobId: job.id,
        title: 'New service job available',
        body: [job.title, job.site_area].filter(Boolean).join(' · '),
      }, handle);
      return { offeredCount: 1 };
    }

    return { offeredCount: 0 };
  }

  async function advanceJob(jobId) {
    return database.transaction(async (handle) => {
      const job = await jobModel.lockOpenServiceJob(jobId, handle);
      if (!job) return { offeredCount: 0 };
      return createNextOffer(jobId, handle, job);
    });
  }

  async function listNearbyCandidatesForJob(jobId) {
    const job = await jobModel.findById(jobId);
    if (!job || job.job_type !== 'service' || job.target_role !== 'service_partner'
      || job.status !== 'open') return [];

    const partners = await userModel.findAvailableWithFreshLocation(
      job.target_role,
      new Date(Date.now() - locationFreshnessMs).toISOString(),
    );
    const ranked = rankPartnersForJob(partners, job);
    const eligible = await Promise.all(ranked.map(async (partner) => {
      const jobs = await listEligibleJobs(partner);
      return jobs.some((candidate) => String(candidate.id) === String(job.id))
        ? partner
        : null;
    }));

    return eligible.filter(Boolean).map((partner, index) => {
      const distance = distanceKm(
        Number(job.latitude),
        Number(job.longitude),
        Number(partner.current_latitude),
        Number(partner.current_longitude),
      );
      return {
        markerId: index + 1,
        latitude: Math.round(Number(partner.current_latitude) * 100) / 100,
        longitude: Math.round(Number(partner.current_longitude) * 100) / 100,
        distanceKm: Math.round(distance * 10) / 10,
      };
    });
  }

  async function processExpiredOffers(limit = 100) {
    const expiredOffers = await responseModel.findExpiredOffers(nowIso(), limit);
    let offeredCount = 0;
    for (const expiredOffer of expiredOffers) {
      const result = await database.transaction(async (handle) => {
        const job = await jobModel.lockOpenServiceJob(expiredOffer.job_id, handle);
        const responses = await responseModel.findByJob(expiredOffer.job_id, handle);
        const current = responses.find((response) =>
          String(response.partner_id) === String(expiredOffer.partner_id)
          && response.response === 'offered'
          && new Date(response.offer_expires_at).getTime() <= Date.now(),
        );
        if (current) {
          await responseModel.updateById(current.id, {
            response: 'expired',
            offerExpiresAt: null,
            createdAt: nowIso(),
          }, handle);
        }
        if (!job) return { offeredCount: 0 };
        return createNextOffer(job.id, handle, job);
      });
      offeredCount += result.offeredCount;
    }
    return { processedCount: expiredOffers.length, offeredCount };
  }

  async function partnerUnavailable(partnerId) {
    const activeOffers = await responseModel.findActiveOfferForPartner(partnerId, nowIso());
    let offeredCount = 0;
    for (const { job_id: jobId } of activeOffers) {
      const result = await database.transaction(async (handle) => {
        const job = await jobModel.lockOpenServiceJob(jobId, handle);
        const responses = await responseModel.findByJob(jobId, handle);
        const current = responses.find((response) =>
          String(response.partner_id) === String(partnerId) && response.response === 'offered',
        );
        if (current) {
          await responseModel.updateById(current.id, {
            response: 'expired',
            offerExpiresAt: null,
            createdAt: nowIso(),
          }, handle);
        }
        if (!job) return { offeredCount: 0 };
        return createNextOffer(job.id, handle, job);
      });
      offeredCount += result.offeredCount;
    }
    return { offeredCount };
  }

  return {
    async forJobReference(referenceId) {
      const job = await jobModel.findByReference(referenceId);
      if (!job || job.job_type !== 'service' || job.target_role !== 'service_partner' || job.status !== 'open') {
        return { offeredCount: 0 };
      }
      return advanceJob(job.id);
    },

    async forAvailablePartner(partner) {
      if (partner.role !== 'service_partner' || partner.status !== 'approved' || !partner.is_online || partner.is_busy) {
        return { offeredCount: 0 };
      }
      const jobs = await jobModel.findOpenForRole(partner.role);
      let offeredCount = 0;
      for (const job of jobs) {
        if (job.job_type !== 'service') continue;
        const result = await advanceJob(job.id);
        offeredCount += result.offeredCount;
      }
      return { offeredCount };
    },

    processExpiredOffers,
    partnerUnavailable,
    listNearbyCandidatesForJob,
  };
}

module.exports = {
  createServiceOfferDispatch,
  distanceKm,
  isWithinServiceArea,
  rankPartnersForJob,
  MAX_SERVICE_DISPATCH_RADIUS_KM,
};
