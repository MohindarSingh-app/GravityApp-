-- Add 40 varied demo invoices for the Invoices command center.

INSERT INTO company_invoices (
  id, account_id, company_id, site_id, invoice_number, description,
  amount_inr, paid_amount_inr, issue_date, due_date, status, paid_at, is_demo
)
SELECT
  MD5('gravityhub-demo-invoice-v2:' || series.i)::uuid,
  account.id,
  site.company_id,
  site.id,
  'GH-DEMO-INV-' || LPAD(series.i::text, 4, '0'),
  CASE (series.i % 4)
    WHEN 0 THEN 'AMC quarterly preventive maintenance'
    WHEN 1 THEN 'Industrial panel repair and service'
    WHEN 2 THEN 'PLC / VFD commissioning service'
    ELSE 'Annual maintenance contract milestone'
  END,
  12500 + ((series.i * 13750) % 185000),
  CASE
    WHEN series.i % 5 = 0 THEN 12500 + ((series.i * 13750) % 185000)
    WHEN series.i % 5 = 1 THEN 0
    WHEN series.i % 5 = 2 THEN ((12500 + ((series.i * 13750) % 185000)) * 0.35)::numeric(14,2)
    ELSE 0
  END,
  CURRENT_DATE - (45 + (series.i % 120)),
  CASE
    WHEN series.i % 5 = 0 THEN CURRENT_DATE - (3 + (series.i % 15))
    WHEN series.i % 5 = 1 THEN CURRENT_DATE - (5 + (series.i % 30))
    ELSE CURRENT_DATE + (5 + (series.i % 75))
  END,
  CASE
    WHEN series.i % 5 = 0 THEN 'paid'
    WHEN series.i % 5 = 1 THEN 'overdue'
    WHEN series.i % 5 = 2 THEN 'unpaid'
    WHEN series.i % 5 = 3 THEN 'unpaid'
    ELSE 'void'
  END,
  CASE WHEN series.i % 5 = 0 THEN NOW() - ((series.i % 20) || ' days')::interval ELSE NULL END,
  TRUE
FROM generate_series(1, 40) AS series(i)
JOIN company_accounts account
  ON account.id = MD5('gravityhub-demo-account:' || series.i)::uuid
JOIN LATERAL (
  SELECT site.id, site.company_id
  FROM sites site
  JOIN companies company ON company.id = site.company_id
  WHERE company.account_id = account.id
  ORDER BY site.id
  LIMIT 1
) site ON TRUE
ON CONFLICT (invoice_number) DO UPDATE SET
  amount_inr = EXCLUDED.amount_inr,
  paid_amount_inr = EXCLUDED.paid_amount_inr,
  issue_date = EXCLUDED.issue_date,
  due_date = EXCLUDED.due_date,
  status = EXCLUDED.status,
  paid_at = EXCLUDED.paid_at,
  is_demo = TRUE,
  updated_at = NOW();
