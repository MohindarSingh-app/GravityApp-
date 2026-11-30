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

function createServiceOfferDispatch({ jobModel, userModel, notificationModel, listOpenJobs }) {
  async function notifyPartner(user, job) {
    if (!isWithinServiceArea(user, job)) return false;
    const visibleJobs = await listOpenJobs(user);
    if (!visibleJobs.some((item) => String(item.id) === String(job.id))) return false;

    return notificationModel.createJobOfferIfMissing({
      partnerId: user.id,
      jobId: job.id,
      title: 'New service job available',
      body: [job.title, job.site_area].filter(Boolean).join(' · '),
    });
  }

  return {
    async forJobReference(referenceId) {
      const job = await jobModel.findByReference(referenceId);
      if (!job || job.job_type !== 'service' || job.target_role !== 'service_partner' || job.status !== 'open') {
        return { offeredCount: 0 };
      }
      const partners = await userModel.findAvailable(job.target_role);
      let offeredCount = 0;
      for (const partner of partners) {
        if (await notifyPartner(partner, job)) offeredCount += 1;
      }
      return { offeredCount };
    },

    async forAvailablePartner(partner) {
      if (partner.role !== 'service_partner' || partner.status !== 'approved' || !partner.is_online || partner.is_busy) {
        return { offeredCount: 0 };
      }
      const [jobs, visibleJobs] = await Promise.all([
        jobModel.findOpenForRole(partner.role),
        listOpenJobs(partner),
      ]);
      const visibleIds = new Set(visibleJobs.map((job) => String(job.id)));
      let offeredCount = 0;
      for (const job of jobs) {
        if (job.job_type !== 'service' || !visibleIds.has(String(job.id)) || !isWithinServiceArea(partner, job)) continue;
        if (await notificationModel.createJobOfferIfMissing({
          partnerId: partner.id,
          jobId: job.id,
          title: 'New service job available',
          body: [job.title, job.site_area].filter(Boolean).join(' · '),
        })) offeredCount += 1;
      }
      return { offeredCount };
    },
  };
}

module.exports = { createServiceOfferDispatch, isWithinServiceArea };
