const numeric = (value) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const text = (value) => value === null || value === undefined ? '' : String(value);

function service(items, extra = {}) {
  return { items, sourceStatus: 'connected', ...extra };
}

function accountError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function mapInvoice(row) {
  return {
    id: String(row.id),
    number: text(row.invoice_number),
    type: 'customer',
    party: text(row.account_name),
    amount: numeric(row.amount_inr),
    paidAmount: numeric(row.paid_amount_inr),
    status: text(row.status),
    due: row.due_date ? new Date(row.due_date).toISOString().slice(0, 10) : '',
    issued: row.issue_date ? new Date(row.issue_date).toISOString().slice(0, 10) : '',
    description: text(row.description),
    isDemo: row.is_demo === true || String(row.is_demo).toLowerCase() === 'true',
    daysOverdue: row.due_date
      ? Math.max(0, Math.ceil((Date.now() - new Date(row.due_date).getTime()) / 86_400_000))
      : 0,
  };
}

function createAdminCompanyAccounts(pool) {
  async function getDashboard() {
    const [accountsResult, growthResult] = await Promise.all([
      pool.query(
        `SELECT account.id, account.account_name, account.industry_vertical,
                account.account_tier, account.primary_gstin, account.pan_number,
                account.credit_limit_inr, account.payment_terms_days,
                account.account_manager_name, account.credit_hold_flag,
                account.ltv_revenue_inr, account.is_demo,
                COUNT(DISTINCT company.id)::int AS legal_entities,
                COUNT(DISTINCT site.id)::int AS sites,
                (SELECT COUNT(*)::int FROM users member
                  WHERE member.company_id IN (
                    SELECT company_id.id FROM companies company_id
                     WHERE company_id.account_id = account.id
                  )) AS users,
                (SELECT COUNT(*)::int FROM devices device
                  JOIN companies asset_company ON asset_company.id = device.company_id
                 WHERE asset_company.account_id = account.id) AS assets,
                (SELECT COUNT(*)::int FROM amc_contracts contract
                  JOIN companies amc_company ON amc_company.id = contract.company_id
                 WHERE amc_company.account_id = account.id
                   AND contract.status = 'active'
                   AND contract.end_date >= CURRENT_DATE) AS active_amcs,
                (SELECT MIN(contract.end_date) FROM amc_contracts contract
                  JOIN companies amc_company ON amc_company.id = contract.company_id
                 WHERE amc_company.account_id = account.id
                   AND contract.status = 'active'
                   AND contract.end_date >= CURRENT_DATE) AS next_amc_expiry,
                (SELECT COALESCE(SUM(invoice.amount_inr - invoice.paid_amount_inr), 0)
                   FROM company_invoices invoice
                  WHERE invoice.account_id = account.id AND invoice.status <> 'void') AS outstanding_inr,
                (SELECT COUNT(*)::int FROM company_invoices invoice
                  WHERE invoice.account_id = account.id AND invoice.status = 'overdue') AS overdue_invoices,
                (SELECT COUNT(*)::int
                   FROM energy_provider.jobs job
                  WHERE EXISTS (
                    SELECT 1 FROM companies job_company
                     WHERE job_company.account_id = account.id
                       AND LOWER(TRIM(job_company.company_name)) =
                           LOWER(TRIM(COALESCE(job.customer_company, job.customer_name)))
                  )) AS total_jobs
           FROM company_accounts account
           LEFT JOIN companies company ON company.account_id = account.id
           LEFT JOIN sites site ON site.company_id = company.id
          GROUP BY account.id
          ORDER BY account.account_name, account.id`,
      ),
      pool.query(
        `WITH months AS (
           SELECT date_trunc('month', CURRENT_DATE) - (series.month_offset * INTERVAL '1 month') AS month_start
             FROM generate_series(5, 0, -1) AS series(month_offset)
         )
         SELECT TO_CHAR(months.month_start, 'Mon') AS label,
                (SELECT COUNT(*)::int FROM company_accounts account
                  WHERE account.created_at >= months.month_start
                    AND account.created_at < months.month_start + INTERVAL '1 month') AS accounts,
                (SELECT COUNT(*)::int FROM sites site
                  WHERE site.created_at >= months.month_start
                    AND site.created_at < months.month_start + INTERVAL '1 month') AS sites
           FROM months
          ORDER BY months.month_start`,
      ),
    ]);

    const items = accountsResult.rows.map((row) => {
      const expiry = row.next_amc_expiry ? new Date(row.next_amc_expiry) : null;
      const daysLeft = expiry ? Math.ceil((expiry.getTime() - Date.now()) / 86_400_000) : null;
      return {
        id: String(row.id),
        name: text(row.account_name),
        gst: text(row.primary_gstin),
        pan: text(row.pan_number),
        industry: text(row.industry_vertical),
        tier: text(row.account_tier),
        sites: numeric(row.sites),
        legalEntities: numeric(row.legal_entities),
        users: numeric(row.users),
        assets: numeric(row.assets),
        activeAmcs: numeric(row.active_amcs),
        amc: numeric(row.active_amcs) === 0 ? 'None'
          : daysLeft !== null && daysLeft <= 30 ? 'Expiring' : 'Active',
        amcExpiresAt: expiry ? expiry.toISOString().slice(0, 10) : null,
        totalJobs: numeric(row.total_jobs),
        revenue: numeric(row.ltv_revenue_inr),
        creditLimit: numeric(row.credit_limit_inr),
        outstanding: numeric(row.outstanding_inr),
        overdueInvoices: numeric(row.overdue_invoices),
        paymentTermsDays: numeric(row.payment_terms_days),
        accountManager: text(row.account_manager_name),
        creditHold: row.credit_hold_flag === true,
        isDemo: row.is_demo === true,
      };
    });

    const byIndustry = new Map();
    for (const account of items) {
      byIndustry.set(account.industry, (byIndustry.get(account.industry) || 0) + account.revenue);
    }
    const amcAccounts = items.filter((account) => account.activeAmcs > 0).length;
    const heldAccounts = items.filter((account) => account.creditHold);
    const charts = {
      accountValueRisk: items.map((account) => ({
        id: account.id,
        label: account.name,
        revenue: account.revenue,
        outstanding: account.outstanding,
        assets: account.assets,
        creditHold: account.creditHold,
      })),
      amcCoverage: { covered: amcAccounts, uncovered: items.length - amcAccounts },
      industryRevenue: [...byIndustry].map(([label, value]) => ({ label, value })),
      creditExposure: items
        .slice()
        .sort((left, right) => right.outstanding - left.outstanding)
        .slice(0, 8)
        .map((account) => ({
          id: account.id,
          label: account.name,
          limit: account.creditLimit,
          used: account.outstanding,
          creditHold: account.creditHold,
        })),
      topAssets: items
        .slice()
        .sort((left, right) => right.assets - left.assets)
        .slice(0, 8)
        .map((account) => ({ id: account.id, label: account.name, value: account.assets })),
      growth: growthResult.rows.map((row) => ({
        label: text(row.label),
        accounts: numeric(row.accounts),
        sites: numeric(row.sites),
      })),
    };

    return service(items, {
      metrics: {
        accounts: items.length,
        legalEntities: items.reduce((sum, account) => sum + account.legalEntities, 0),
        sites: items.reduce((sum, account) => sum + account.sites, 0),
        activeAmcAccounts: amcAccounts,
        uncoveredAccounts: items.length - amcAccounts,
        ltvRevenue: items.reduce((sum, account) => sum + account.revenue, 0),
        creditHoldAccounts: heldAccounts.length,
        overdueExposure: heldAccounts.reduce((sum, account) => sum + account.outstanding, 0),
      },
      charts,
    });
  }

  async function getAccountDetail(id) {
    const accountResult = await pool.query(
      `SELECT id, account_name, industry_vertical, account_tier, primary_gstin,
              pan_number, credit_limit_inr, payment_terms_days, account_manager_name,
              credit_hold_flag, ltv_revenue_inr, is_demo, created_at
         FROM company_accounts
        WHERE id = $1`,
      [id],
    );
    if (!accountResult.rowCount) throw accountError('Company account was not found.', 404);

    const [entities, sites, assets, amcs, invoices, jobs, disputes] = await Promise.all([
      pool.query(
        `SELECT id, company_name, legal_name, gst_number, industry, city, state, status
           FROM companies WHERE account_id = $1 ORDER BY company_name, id`,
        [id],
      ),
      pool.query(
        `SELECT site.id, site.company_id, company.company_name, site.site_name,
                site.address, site.city, site.state, site.status, site.site_contact_name,
                site.site_contact_phone, site.site_contact_email
           FROM sites site
           JOIN companies company ON company.id = site.company_id
          WHERE company.account_id = $1
          ORDER BY company.company_name, site.site_name, site.id`,
        [id],
      ),
      pool.query(
        `SELECT device.id, device.asset_number, device.serial_number, device.device_type,
                device.manufacturer, device.model, device.location, device.warranty_expires_at,
                site.site_name, device.active_amc_id
           FROM devices device
           JOIN companies company ON company.id = device.company_id
           LEFT JOIN sites site ON site.id = device.site_id
          WHERE company.account_id = $1
          ORDER BY device.asset_number, device.id`,
        [id],
      ),
      pool.query(
        `SELECT contract.id, contract.contract_number, contract.contract_type,
                contract.coverage, contract.start_date, contract.end_date, contract.status,
                company.company_name, site.site_name
           FROM amc_contracts contract
           JOIN companies company ON company.id = contract.company_id
           JOIN sites site ON site.id = contract.site_id
          WHERE company.account_id = $1
          ORDER BY contract.end_date DESC, contract.id`,
        [id],
      ),
      pool.query(
        `SELECT invoice.id, invoice.invoice_number, invoice.description, invoice.amount_inr,
                invoice.paid_amount_inr, invoice.issue_date, invoice.due_date, invoice.status,
                company.company_name, site.site_name
           FROM company_invoices invoice
           JOIN companies company ON company.id = invoice.company_id
           LEFT JOIN sites site ON site.id = invoice.site_id
          WHERE invoice.account_id = $1
          ORDER BY invoice.due_date DESC, invoice.id`,
        [id],
      ),
      pool.query(
        `SELECT job.id, job.reference_id, job.title, job.status, job.stage, job.created_at,
                job.customer_company
           FROM energy_provider.jobs job
          WHERE EXISTS (
            SELECT 1 FROM companies company
             WHERE company.account_id = $1
               AND LOWER(TRIM(company.company_name)) =
                   LOWER(TRIM(COALESCE(job.customer_company, job.customer_name)))
          )
          ORDER BY job.created_at DESC, job.id DESC
          LIMIT 50`,
        [id],
      ),
      pool.query(
        `SELECT dispute.id, dispute.status, dispute.created_at, job.reference_id,
                job.customer_company
           FROM energy_provider.dispute_cases dispute
           JOIN energy_provider.jobs job ON job.id::text = dispute.job_id
          WHERE EXISTS (
            SELECT 1 FROM companies company
             WHERE company.account_id = $1
               AND LOWER(TRIM(company.company_name)) =
                   LOWER(TRIM(COALESCE(job.customer_company, job.customer_name)))
          )
          ORDER BY dispute.created_at DESC, dispute.id DESC`,
        [id],
      ),
    ]);

    const account = accountResult.rows[0];
    return {
      account: {
        id: String(account.id),
        name: text(account.account_name),
        industry: text(account.industry_vertical),
        tier: text(account.account_tier),
        gst: text(account.primary_gstin),
        pan: text(account.pan_number),
        creditLimit: numeric(account.credit_limit_inr),
        paymentTermsDays: numeric(account.payment_terms_days),
        accountManager: text(account.account_manager_name),
        creditHold: account.credit_hold_flag === true,
        revenue: numeric(account.ltv_revenue_inr),
        isDemo: account.is_demo === true,
        createdAt: account.created_at ? new Date(account.created_at).toISOString() : null,
      },
      entities: entities.rows.map((row) => ({
        id: String(row.id),
        name: text(row.company_name),
        legalName: text(row.legal_name),
        gst: text(row.gst_number),
        industry: text(row.industry),
        city: text(row.city),
        state: text(row.state),
        status: text(row.status),
      })),
      sites: sites.rows.map((row) => ({
        id: String(row.id),
        companyId: String(row.company_id),
        company: text(row.company_name),
        name: text(row.site_name),
        address: text(row.address),
        city: text(row.city),
        state: text(row.state),
        status: text(row.status),
        contactName: text(row.site_contact_name),
        contactPhone: text(row.site_contact_phone),
        contactEmail: text(row.site_contact_email),
      })),
      assets: assets.rows.map((row) => ({
        id: String(row.id),
        assetNumber: text(row.asset_number),
        serialNumber: text(row.serial_number),
        type: text(row.device_type),
        manufacturer: text(row.manufacturer),
        model: text(row.model),
        location: text(row.location),
        warrantyExpiresAt: row.warranty_expires_at
          ? new Date(row.warranty_expires_at).toISOString().slice(0, 10)
          : null,
        site: text(row.site_name),
        activeAmcId: row.active_amc_id ? String(row.active_amc_id) : null,
      })),
      amcs: amcs.rows.map((row) => ({
        id: String(row.id),
        number: text(row.contract_number),
        type: text(row.contract_type),
        coverage: text(row.coverage),
        startDate: row.start_date ? new Date(row.start_date).toISOString().slice(0, 10) : '',
        endDate: row.end_date ? new Date(row.end_date).toISOString().slice(0, 10) : '',
        status: text(row.status),
        company: text(row.company_name),
        site: text(row.site_name),
      })),
      invoices: invoices.rows.map((row) => ({
        ...mapInvoice(row),
        description: text(row.description),
        paidAmount: numeric(row.paid_amount_inr),
        issued: row.issue_date ? new Date(row.issue_date).toISOString().slice(0, 10) : '',
        company: text(row.company_name),
        site: text(row.site_name),
      })),
      jobs: jobs.rows.map((row) => ({
        id: String(row.id),
        reference: text(row.reference_id || row.id),
        title: text(row.title),
        status: text(row.status),
        stage: text(row.stage),
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
        company: text(row.customer_company),
      })),
      disputes: disputes.rows.map((row) => ({
        id: String(row.id),
        status: text(row.status),
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
        jobReference: text(row.reference_id),
        company: text(row.customer_company),
      })),
      sourceStatus: 'connected',
    };
  }

  async function getInvoices() {
    const result = await pool.query(
      `SELECT invoice.id, invoice.invoice_number, invoice.description,
              invoice.amount_inr, invoice.paid_amount_inr,
              invoice.issue_date, invoice.due_date, invoice.status,
              invoice.is_demo, account.account_name
         FROM company_invoices invoice
         JOIN company_accounts account ON account.id = invoice.account_id
        WHERE invoice.is_demo = TRUE OR account.is_demo = FALSE
        ORDER BY invoice.due_date DESC, invoice.invoice_number`,
    );
    return service(result.rows.map(mapInvoice));
  }

  async function updateCreditHold(id, creditHold) {
    const result = await pool.query(
      `UPDATE company_accounts
          SET credit_hold_flag = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING id, account_name, credit_hold_flag`,
      [id, creditHold],
    );
    if (!result.rowCount) throw accountError('Company account was not found.', 404);
    return {
      id: String(result.rows[0].id),
      name: text(result.rows[0].account_name),
      creditHold: result.rows[0].credit_hold_flag === true,
    };
  }

  async function updateAssetSerial(id, serialNumber) {
    const result = await pool.query(
      `UPDATE devices
          SET serial_number = $2, updated_at = NOW()
        WHERE id = $1
        RETURNING id, serial_number`,
      [id, serialNumber],
    );
    if (!result.rowCount) throw accountError('Company asset was not found.', 404);
    return {
      id: String(result.rows[0].id),
      serialNumber: text(result.rows[0].serial_number),
    };
  }

  async function markInvoicePaid(id) {
    const result = await pool.query(
      `UPDATE company_invoices
          SET paid_amount_inr = amount_inr, status = 'paid', paid_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND status <> 'void'
        RETURNING id`,
      [id],
    );
    if (!result.rowCount) {
      const exists = await pool.query('SELECT 1 FROM company_invoices WHERE id = $1', [id]);
      if (exists.rowCount) throw accountError('A void invoice cannot be marked paid.', 409);
      throw accountError('Invoice was not found.', 404);
    }
    return { id: String(result.rows[0].id), status: 'paid' };
  }

  return {
    getDashboard,
    getAccountDetail,
    getInvoices,
    updateCreditHold,
    updateAssetSerial,
    markInvoicePaid,
  };
}

module.exports = { createAdminCompanyAccounts };
