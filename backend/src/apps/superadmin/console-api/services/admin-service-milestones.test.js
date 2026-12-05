const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminServiceMilestones } = require('./admin-service-milestones');

test('financial policy stays unconfigured until all rates are explicitly saved', async () => {
  const service = createAdminServiceMilestones({
    async query(sql, params) {
      assert.match(sql, /UPDATE public\.service_financial_policy/);
      return {
        rows: [{
          platform_fee_bps: params[0],
          partner_tax_bps: params[1],
          customer_tax_bps: params[2],
          updated_by: params[3],
          updated_at: new Date('2026-12-02T00:00:00.000Z'),
        }],
      };
    },
  });

  await assert.rejects(
    service.updateFinancialPolicy({ platformFeeBps: 0, partnerTaxBps: 0 }, { id: 7 }),
    { statusCode: 400 },
  );
  const saved = await service.updateFinancialPolicy(
    { platformFeeBps: 1000, partnerTaxBps: 500, customerTaxBps: 500 },
    { id: 7 },
  );
  assert.equal(saved.configured, true);
  assert.equal(saved.platformFeeBps, 1000);
  assert.equal(saved.partnerTaxBps, 500);
  assert.equal(saved.customerTaxBps, 500);
  assert.equal(saved.updatedBy, '7');
});

test('milestone verification requires a captured payment', async () => {
  const statements = [];
  const client = {
    async query(sql) {
      const statement = sql.replace(/\s+/g, ' ').trim();
      statements.push(statement);
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(statement)) return { rows: [] };
      if (statement.startsWith('SELECT milestone.id')) {
        return { rows: [{ id: 29, job_id: 22, amount: '1000.00', status: 'paid', assigned_partner_id: 12 }] };
      }
      if (statement.startsWith('SELECT * FROM public.service_milestone_payments')) return { rows: [] };
      throw new Error(`Unexpected SQL in milestone verification test: ${statement}`);
    },
    release() {},
  };
  const service = createAdminServiceMilestones({ connect: async () => client });

  await assert.rejects(
    service.verifyMilestonePayment('29', { id: 7 }),
    { code: 'MILESTONE_PAYMENT_NOT_CAPTURED' },
  );
  assert.equal(statements.includes('ROLLBACK'), true);
  assert.equal(statements.some((statement) => statement.startsWith('INSERT INTO energy_provider.earnings')), false);
});

test('verification calculates an earning from the saved policy snapshot', async () => {
  const payment = {
    id: 'payment-5',
    milestone_id: 29,
    status: 'paid',
    amount_paise: 105000,
    razorpay_payment_link_id: 'plink_5',
    paid_at: new Date('2026-12-02T00:00:00.000Z'),
    policy_customer_tax_bps: 500,
    policy_platform_fee_bps: 1000,
    policy_partner_tax_bps: 500,
  };
  let earningParams;
  const client = {
    async query(sql, params = []) {
      const statement = sql.replace(/\s+/g, ' ').trim();
      if (['BEGIN', 'COMMIT', 'ROLLBACK'].includes(statement)) return { rows: [] };
      if (statement.startsWith('SELECT milestone.id')) {
        return { rows: [{ id: 29, job_id: 22, amount: '1000.00', status: 'paid', assigned_partner_id: 12 }] };
      }
      if (statement.startsWith('SELECT * FROM public.service_milestone_payments')) return { rows: [payment] };
      if (statement.startsWith('INSERT INTO energy_provider.earnings')) {
        earningParams = params;
        return { rows: [{ id: 81, net_amount: '850.00' }] };
      }
      return { rows: [] };
    },
    release() {},
  };
  const service = createAdminServiceMilestones({ connect: async () => client });

  const result = await service.verifyMilestonePayment('29', { id: 7 });

  assert.deepEqual(result, {
    milestoneId: '29',
    earningId: '81',
    amount: 850,
    alreadyVerified: false,
  });
  assert.deepEqual(earningParams, [12, 22, '29', 1000, 100, 50, 850]);
});
