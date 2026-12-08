const assert = require('node:assert/strict');
const test = require('node:test');
const notificationModel = require('../../models/energy_service/notification.model');
const serviceModel = require('../../models/energy_service/customer/service.model');
const notificationService = require('./notification.service');

test('lists pending service estimates as persistent customer notifications', async () => {
  const originalListForUser = notificationModel.listForUser;
  const originalListPendingQuotes = serviceModel.listPendingMarketplaceQuotesForCompany;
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
  }
});
