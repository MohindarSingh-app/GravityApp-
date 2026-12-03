const { pool } = require('../../config/energy_service/db');
const { createAdminDisputesWorkflow } = require('../../apps/superadmin/console-api/services/admin-disputes-workflow');

const workflow = createAdminDisputesWorkflow(pool);

module.exports = {
  async listCustomerCases(user) {
    return workflow.listOwnCases('customer', user.id);
  },

  async raiseCustomerCase(user, input) {
    return workflow.createCase(
      { ...input, sourceModule: 'customer_app' },
      user,
      'customer',
      user.id,
    );
  },

  async listPartnerCases(user) {
    return workflow.listOwnCases('partner', user.id);
  },

  async raisePartnerCase(user, input) {
    return workflow.createCase(
      { ...input, sourceModule: 'partner_app' },
      user,
      'partner',
      null,
      user.id,
    );
  },
};
