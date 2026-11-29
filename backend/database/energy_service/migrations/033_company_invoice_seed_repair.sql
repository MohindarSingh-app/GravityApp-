-- Ensure every seeded company account has its paid and overdue sample ledger rows.
-- Invoice-number conflicts make the backfill safe after the corrected 032 seed.

INSERT INTO company_invoices (
  id, account_id, company_id, site_id, invoice_number, description,
  amount_inr, paid_amount_inr, issue_date, due_date, status, paid_at, is_demo
)
SELECT MD5('gravityhub-demo-invoice-paid:' || account.i)::uuid,
       account_data.id, site.company_id, site.id,
       'GH-DEMO-INV-' || LPAD(account.i::text, 4, '0'),
       'Synthetic paid service and maintenance history',
       account_data.ltv_revenue_inr, account_data.ltv_revenue_inr,
       CURRENT_DATE - 120, CURRENT_DATE - 90, 'paid',
       NOW() - INTERVAL '90 days', TRUE
  FROM generate_series(1, 42) AS account(i)
  JOIN company_accounts account_data
    ON account_data.id = MD5('gravityhub-demo-account:' || account.i)::uuid
   AND account_data.is_demo = TRUE
  JOIN LATERAL (
    SELECT site.id, site.company_id
      FROM sites site
      JOIN companies company ON company.id = site.company_id
     WHERE company.account_id = account_data.id
     ORDER BY site.id LIMIT 1
  ) site ON TRUE
ON CONFLICT (invoice_number) DO NOTHING;

WITH overdue AS (
  SELECT series.i,
         CASE series.i WHEN 1 THEN 110000 WHEN 2 THEN 105000
                       WHEN 3 THEN 100000 ELSE 100000 END AS amount
    FROM generate_series(1, 4) AS series(i)
)
INSERT INTO company_invoices (
  id, account_id, company_id, site_id, invoice_number, description,
  amount_inr, paid_amount_inr, issue_date, due_date, status, is_demo
)
SELECT MD5('gravityhub-demo-invoice-overdue:' || overdue.i)::uuid,
       account.id, site.company_id, site.id,
       'GH-DEMO-OD-' || LPAD(overdue.i::text, 4, '0'),
       'Synthetic overdue balance for credit workflow testing',
       overdue.amount, 0,
       CURRENT_DATE - 75, CURRENT_DATE - 60, 'overdue', TRUE
  FROM overdue
  JOIN company_accounts account
    ON account.id = MD5('gravityhub-demo-account:' || overdue.i)::uuid
   AND account.is_demo = TRUE
  JOIN LATERAL (
    SELECT site.id, site.company_id
      FROM sites site
      JOIN companies company ON company.id = site.company_id
     WHERE company.account_id = account.id
     ORDER BY site.id LIMIT 1
  ) site ON TRUE
ON CONFLICT (invoice_number) DO NOTHING;
