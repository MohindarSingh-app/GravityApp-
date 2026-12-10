const assert = require('node:assert/strict');
const test = require('node:test');
const { db } = require('../../db/energy_provider/index');
const JobModel = require('../../models/energy_provider/JobModel');
const JobCoreService = require('./jobCoreService');
const JobAcceptService = require('./jobAcceptService');
const {
  NotificationModel,
  AuditLogModel,
} = require('../../models/energy_provider/MarketplaceModels');

test('a concurrent losing acceptance cannot clear the winning partner busy flag', async (t) => {
  const originalDriver = db.driver;
  const originalTransaction = db.transaction;
  const originalFindById = JobModel.findById;
  const originalLockOpenJob = JobModel.lockOpenJob;
  const originalToApi = JobModel.toApi;
  const originalListOpenJobs = JobCoreService.listOpenJobs;
  const originalNotificationCreate = NotificationModel.create;
  const originalAuditCreate = AuditLogModel.create;

  const partner = {
    id: 501,
    role: 'repairing_partner',
    is_online: true,
    is_busy: false,
  };
  const jobs = new Map([
    [61, { id: 61, job_type: 'repair', target_role: partner.role, status: 'open', reference_id: 'RP-61', title: 'Repair A' }],
    [62, { id: 62, job_type: 'repair', target_role: partner.role, status: 'open', reference_id: 'RP-62', title: 'Repair B' }],
  ]);
  let partnerBusy = false;
  let transactionQueue = Promise.resolve();

  db.driver = 'sqlite';
  db.transaction = (callback) => {
    const execution = transactionQueue.then(async () => {
      const previousBusy = partnerBusy;
      const previousJobs = new Map([...jobs].map(([id, job]) => [id, { ...job }]));
      const handle = {
        async run(sql, params) {
          if (sql.includes('UPDATE `users`') && sql.includes('`is_busy` = 1')) {
            if (partnerBusy || !partner.is_online) return { affectedRows: 0 };
            partnerBusy = true;
            return { affectedRows: 1 };
          }
          if (sql.includes("UPDATE `jobs`") && sql.includes("SET `status` = 'accepted'")) {
            const job = jobs.get(params[params.length - 1]);
            if (!job || job.status !== 'open' || job.assigned_partner_id != null) {
              return { affectedRows: 0 };
            }
            job.status = 'accepted';
            job.assigned_partner_id = params[0];
            job.stage = params[1];
            return { affectedRows: 1 };
          }
          return { affectedRows: 1 };
        },
      };

      try {
        return await callback(handle);
      } catch (error) {
        partnerBusy = previousBusy;
        jobs.clear();
        for (const [id, job] of previousJobs) jobs.set(id, job);
        throw error;
      }
    });
    transactionQueue = execution.then(() => undefined, () => undefined);
    return execution;
  };
  JobModel.findById = async (id) => jobs.get(Number(id)) || null;
  JobModel.lockOpenJob = async (id) => {
    const job = jobs.get(Number(id));
    return job && job.status === 'open' ? job : null;
  };
  JobModel.toApi = (job) => ({
    id: job.id,
    status: job.status,
    assignedPartnerId: job.assigned_partner_id,
  });
  JobCoreService.listOpenJobs = async () => [...jobs.values()];
  NotificationModel.create = async () => null;
  AuditLogModel.create = async () => null;

  t.after(() => {
    db.driver = originalDriver;
    db.transaction = originalTransaction;
    JobModel.findById = originalFindById;
    JobModel.lockOpenJob = originalLockOpenJob;
    JobModel.toApi = originalToApi;
    JobCoreService.listOpenJobs = originalListOpenJobs;
    NotificationModel.create = originalNotificationCreate;
    AuditLogModel.create = originalAuditCreate;
  });

  const results = await Promise.allSettled([
    JobAcceptService.acceptJob(partner, 61),
    JobAcceptService.acceptJob(partner, 62),
  ]);

  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.filter((result) => result.status === 'rejected').length, 1);
  assert.equal(partnerBusy, true);
  assert.equal(
    [...jobs.values()].filter((job) => job.status === 'accepted' && job.assigned_partner_id === partner.id).length,
    1,
  );
  assert.equal(jobs.get(61).status === 'open' || jobs.get(62).status === 'open', true);
});
