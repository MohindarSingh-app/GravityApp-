/**
 * Job marketplace facade.
 *
 * Composes the read model, the acceptance logic and the five step field
 * workflow behind one service object so the controllers stay thin and the
 * routes keep a single entry point per concern.
 */

const JobCoreService = require('./jobCoreService');
const JobAcceptService = require('./jobAcceptService');
const WorkflowService = require('./workflowService');
const { createServiceOfferDispatch } = require('./serviceOfferDispatch');

const serviceOfferDispatch = createServiceOfferDispatch({
  jobModel: require('../../models/energy_provider/JobModel'),
  userModel: require('../../models/energy_provider/UserModel'),
  notificationModel: require('../../models/energy_provider/MarketplaceModels').NotificationModel,
  listOpenJobs: (user) => JobCoreService.listOpenJobs(user),
});

const JobService = {
  // ---- reads -----------------------------------------------------------
  listOpenJobs: (...args) => JobCoreService.listOpenJobs(...args),
  dispatchJobOffers: (...args) => serviceOfferDispatch.forJobReference(...args),
  dispatchOpenJobOffersForPartner: (...args) => serviceOfferDispatch.forAvailablePartner(...args),
  getJobDetail: (...args) => JobCoreService.getJobDetail(...args),
  canSeePii: (...args) => JobCoreService.canSeePii(...args),
  listMyJobs: (...args) => JobCoreService.listMyJobs(...args),
  requestMaskedCall: (...args) => JobCoreService.requestMaskedCall(...args),

  // ---- acceptance ------------------------------------------------------
  acceptJob: (...args) => JobAcceptService.acceptJob(...args),
  declineJob: (...args) => JobAcceptService.declineJob(...args),

  // ---- five step field workflow ----------------------------------------
  workflowSteps: (...args) => WorkflowService.steps(...args),
  checkIn: (...args) => WorkflowService.checkIn(...args),
  recordLiveLocation: (...args) => WorkflowService.recordLiveLocation(...args),
  saveDiagnosis: (...args) => WorkflowService.saveDiagnosis(...args),
  saveParts: (...args) => WorkflowService.saveParts(...args),
  submitEstimate: (...args) => WorkflowService.submitEstimate(...args),
  savePhotos: (...args) => WorkflowService.savePhotos(...args),
  requestCompletionOtp: (...args) => WorkflowService.requestCompletionOtp(...args),
  completeJob: (...args) => WorkflowService.completeJob(...args),
};

module.exports = JobService;
