const assert = require('node:assert/strict');
const test = require('node:test');
const { createAdminCompanyAccounts } = require('./admin-company-accounts');

test('company portfolio reports database-backed totals and all six chart datasets', async () => {
  const pool = {
    async query(sql) {
      if (sql.includes('WITH months')) {
        return { rows: [{ label: 'Jan', accounts: 1, sites: 4 }] };
      }
      if (sql.includes('FROM company_accounts account')) {
        return {
          rows: [{
            id: 'account-1',
            account_name: 'Demo Steel Group',
            industry_vertical: 'STEEL',
            account_tier: 'ENTERPRISE',
            primary_gstin: '08DEMOX0001F1Z2',
            credit_limit_inr: '500000',
            payment_terms_days: 30,
            account_manager_name: 'Asha Sharma',
            credit_hold_flag: true,
            ltv_revenue_inr: '450000',
            is_demo: true,
            legal_entities: 2,
            sites: 4,
            users: 2,
            assets: 64,
            active_amcs: 1,
            next_amc_expiry: '2027-01-01',
            outstanding_inr: '110000',
            overdue_invoices: 1,
            total_jobs: 3,
          }],
        };
      }
      return { rows: [] };
    },
  };
  const result = await createAdminCompanyAccounts(pool).getDashboard();
  assert.equal(result.sourceStatus, 'connected');
  assert.deepEqual(result.metrics, {
    accounts: 1,
    legalEntities: 2,
    sites: 4,
    activeAmcAccounts: 1,
    uncoveredAccounts: 0,
    ltvRevenue: 450000,
    creditHoldAccounts: 1,
    overdueExposure: 110000,
  });
  assert.equal(result.items[0].totalJobs, 3);
  assert.deepEqual(Object.keys(result.charts), [
    'accountValueRisk',
    'amcCoverage',
    'industryRevenue',
    'creditExposure',
    'topAssets',
    'growth',
  ]);
});

test('credit holds and asset serials persist, and paid invoices update the ledger', async () => {
  const calls = [];
  const pool = {
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.includes('UPDATE company_accounts')) {
        return { rowCount: 1, rows: [{ id: values[0], account_name: 'Demo Steel', credit_hold_flag: values[1] }] };
      }
      if (sql.includes('UPDATE devices')) {
        return { rowCount: 1, rows: [{ id: values[0], serial_number: values[1] }] };
      }
      if (sql.includes('UPDATE company_invoices')) {
        return { rowCount: 1, rows: [{ id: values[0] }] };
      }
      return { rowCount: 0, rows: [] };
    },
  };
  const accounts = createAdminCompanyAccounts(pool);
  assert.deepEqual(await accounts.updateCreditHold('account-1', false), {
    id: 'account-1',
    name: 'Demo Steel',
    creditHold: false,
  });
  assert.deepEqual(await accounts.updateAssetSerial('asset-1', 'SERIAL-UPDATED'), {
    id: 'asset-1',
    serialNumber: 'SERIAL-UPDATED',
  });
  assert.deepEqual(await accounts.markInvoicePaid('invoice-1'), {
    id: 'invoice-1',
    status: 'paid',
  });
  assert.equal(calls[0].values[1], false);
  assert.equal(calls[1].values[1], 'SERIAL-UPDATED');
  assert.match(calls[2].sql, /paid_amount_inr = amount_inr/);
});

test('void invoices cannot be marked paid and missing account IDs are surfaced', async () => {
  const pool = {
    async query(sql) {
      if (sql.includes('UPDATE company_invoices')) return { rowCount: 0, rows: [] };
      if (sql.includes('UPDATE company_accounts')) return { rowCount: 0, rows: [] };
      return { rowCount: 1, rows: [{ id: 'invoice-1' }] };
    },
  };
  const accounts = createAdminCompanyAccounts(pool);
  await assert.rejects(accounts.markInvoicePaid('invoice-1'), { statusCode: 409 });
  await assert.rejects(accounts.updateCreditHold('missing', true), { statusCode: 404 });
});
