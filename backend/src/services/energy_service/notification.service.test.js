const assert = require('node:assert/strict');
const test = require('node:test');
const notificationModel = require('../../models/energy_service/notification.model');
const serviceModel = require('../../models/energy_service/customer/service.model');
const repairModel = require('../../models/energy_service/customer/repair.model');
const notificationService = require('./notification.service');

test('lists pending service estimates as persistent customer notifications', async () => {
  const originalListForUser = notificationModel.listForUser;
  const originalListPendingQuotes = serviceModel.listPendingMarketplaceQuotesForCompany;
  const originalListPendingRepairs = repairModel.listPendingEstimateTickets;
  try {
    notificationModel.listForUser = async () => [{
      id: 7,
      action: 'profile.updated',
      description: 'Profile updated',
      entity_type: 'profile',
      entity_id: 'profile-1',
      created_at: '2026-12-08T10:00:00.000Z',
      read_at: null,
    }];
    serviceModel.listPendingMarketplaceQuotesForCompany = async (companyId) => {
      assert.equal(companyId, 'company-1');
      return [{
        request_id: 'request-1',
        request_number: 'QS-2026-000001',
        quote_id: 'quote-1',
        revision: 1,
        total_amount: 1250,
        created_at: '2026-12-08T11:00:00.000Z',
      }];
    };
    repairModel.listPendingEstimateTickets = async () => [];

    const result = await notificationService.list({ id: 'user-1', company_id: 'company-1' });
    assert.equal(result.notifications.length, 2);
    assert.deepEqual(result.notifications[0], {
      id: 'service-quote:quote-1',
      action: 'customer.service.quote.pending',
      title: 'Estimate awaiting your approval',
      message: 'Partner estimate for request QS-2026-000001 · ₹1,250',
      entityType: 'service_quote',
      entityId: 'request-1',
      createdAt: '2026-12-08T11:00:00.000Z',
      isRead: false,
    });
    assert.equal(result.notifications[1].action, 'profile.updated');
  } finally {
    notificationModel.listForUser = originalListForUser;
    serviceModel.listPendingMarketplaceQuotesForCompany = originalListPendingQuotes;
    repairModel.listPendingEstimateTickets = originalListPendingRepairs;
  }
});

test('lists pending repair estimate notifications', async () => {
  const originalListForUser = notificationModel.listForUser;
  const originalListPendingQuotes = serviceModel.listPendingMarketplaceQuotesForCompany;
  const originalListPendingRepairs = repairModel.listPendingEstimateTickets;
  try {
    notificationModel.listForUser = async () => [];
    serviceModel.listPendingMarketplaceQuotesForCompany = async () => [];
    repairModel.listPendingEstimateTickets = async () => [{
      id: 'repair-1',
      ticket_number: 'RPR-2026-000001',
      latest_remarks: 'GH_REPAIR_METADATA:{"estimatedCost":2500,"benchPartnerName":"Bench One"}\nEstimate ready',
      updated_at: '2026-12-09T10:00:00.000Z',
    }];
    const result = await notificationService.list({ id: 'user-1', company_id: 'company-1' });
    const estimate = result.notifications.find((item) => item.action === 'customer.repair.estimate.pending');
    assert.equal(estimate.message.includes('₹2,500'), true);
  } finally {
    notificationModel.listForUser = originalListForUser;
    serviceModel.listPendingMarketplaceQuotesForCompany = originalListPendingQuotes;
    repairModel.listPendingEstimateTickets = originalListPendingRepairs;
  }
});

test('includes a demo sign-off OTP in the customer notification', async () => {
  const originalListForUser = notificationModel.listForUser;
  const originalListPendingQuotes = serviceModel.listPendingMarketplaceQuotesForCompany;
  const originalListPendingRepairs = repairModel.listPendingEstimateTickets;
  try {
    notificationModel.listForUser = async () => [{
      id: 9,
      action: 'customer.service.signoff_otp',
      description: 'Your customer sign-off OTP is ready.',
      entity_type: 'service_request',
      entity_id: 'request-1',
      metadata: { signoffCode: '482193' },
      created_at: '2026-12-10T10:00:00.000Z',
      read_at: null,
    }];
    serviceModel.listPendingMarketplaceQuotesForCompany = async () => [];
    repairModel.listPendingEstimateTickets = async () => [];

    const result = await notificationService.list({ id: 'user-1', company_id: 'company-1' });
    assert.deepEqual(result.notifications[0], {
      id: 9,
      action: 'customer.service.signoff_otp',
      title: 'Customer sign-off OTP',
      message: 'Your sign-off OTP is ready. Share it with the partner after the work is complete.',
      signoffOtp: '482193',
      entityType: 'service_request',
      entityId: 'request-1',
      createdAt: '2026-12-10T10:00:00.000Z',
      isRead: false,
    });
  } finally {
    notificationModel.listForUser = originalListForUser;
    serviceModel.listPendingMarketplaceQuotesForCompany = originalListPendingQuotes;
    repairModel.listPendingEstimateTickets = originalListPendingRepairs;
  }
});
