const AppError = require('../../utils/energy_service/AppError');
const notificationModel = require('../../models/energy_service/notification.model');
const serviceModel = require('../../models/energy_service/customer/service.model');

function present(row) {
  const action = String(row.action || 'update')
    .replace(/[._]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
  return {
    id: row.id,
    action: row.action || 'update',
    title: action,
    message: row.description || 'There is an update to your account.',
    entityType: row.entity_type || null,
    entityId: row.entity_id || null,
    createdAt: row.created_at,
    isRead: Boolean(row.read_at),
  };
}

async function list(user) {
  const [rows, pendingQuotes] = await Promise.all([
    notificationModel.listForUser(user.id, user.company_id),
    serviceModel.listPendingMarketplaceQuotesForCompany(user.company_id),
  ]);
  const quoteNotifications = pendingQuotes.map((quote) => ({
    id: `service-quote:${quote.quote_id}`,
    action: 'customer.service.quote.pending',
    title: 'Estimate awaiting your approval',
    message: `Partner estimate for request ${quote.request_number} · ₹${Number(quote.total_amount || 0).toLocaleString('en-IN')}`,
    entityType: 'service_quote',
    entityId: quote.request_id,
    createdAt: quote.created_at,
    isRead: false,
  }));
  const notifications = rows.map(present).concat(quoteNotifications);
  notifications.sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt));
  return { notifications: notifications.slice(0, 50) };
}

async function markRead(user, notificationId) {
  const row = await notificationModel.markRead(
    user.id,
    notificationId,
    user.company_id,
  );
  if (!row) throw new AppError('Notification not found.', 404, 'NOT_FOUND');
  return { id: row.audit_log_id, isRead: true, readAt: row.read_at };
}

module.exports = { list, markRead };
