const assert = require('node:assert/strict');
const test = require('node:test');
const JobCoreService = require('./jobCoreService');
const { PartnerResponseModel } = require('../../models/energy_provider/MarketplaceModels');

test('open service jobs include the current recipient offer expiry and hide it from waiting partners', async (t) => {
  const originalListEligibleJobs = JobCoreService.listEligibleOpenJobs;
  const originalFindActiveOffer = PartnerResponseModel.findActiveOfferForPartner;
  const expiresAt = '2026-12-07T06:00:20.000Z';

  JobCoreService.listEligibleOpenJobs = async () => [
    { id: 21, jobType: 'service', status: 'open', customerName: 'Customer A' },
    { id: 22, jobType: 'service', status: 'open', customerName: 'Customer B' },
  ];
  PartnerResponseModel.findActiveOfferForPartner = async () => [
    { job_id: 21, offer_expires_at: expiresAt },
  ];

  t.after(() => {
    JobCoreService.listEligibleOpenJobs = originalListEligibleJobs;
    PartnerResponseModel.findActiveOfferForPartner = originalFindActiveOffer;
  });

  const jobs = await JobCoreService.listOpenJobs({
    id: 4,
    role: 'service_partner',
    is_online: true,
    is_busy: false,
  });

  assert.equal(jobs[0].offerState, 'offered');
  assert.equal(jobs[0].offerExpiresAt, expiresAt);
  assert.equal(jobs[1].offerState, 'waiting');
  assert.equal('offerExpiresAt' in jobs[1], false);
  assert.equal(jobs[1].customerName, 'Hidden');
});
