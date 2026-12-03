-- Replace only the existing synthetic AMC seed set; live contracts remain untouched.
DELETE FROM amc_contracts
WHERE is_demo = TRUE
  AND contract_number LIKE 'GH-DEMO-AMC-%';

WITH demo_rows AS (
  SELECT
    account.i,
    MD5('gravityhub-demo-amc:' || account.i)::uuid AS contract_id,
    'GH-DEMO-AMC-' || LPAD(account.i::text, 4, '0') AS contract_number,
    CASE
      WHEN account.i % 5 = 0 THEN 'labour'
      WHEN account.i % 3 = 0 THEN 'preventive'
      ELSE 'comprehensive'
    END AS contract_type,
    CASE
      WHEN account.i % 4 = 0 THEN 'HT/LT Panels, PLC/SCADA and Earthing'
      WHEN account.i % 4 = 1 THEN 'VFDs, MCC Panels and Motors'
      WHEN account.i % 4 = 2 THEN 'PLC/SCADA, Drives and Automation'
      ELSE 'Transformers, Earthing and Cable Network'
    END AS coverage,
    CASE
      WHEN account.i <= 3 THEN 'expired'
      WHEN account.i <= 8 THEN 'active'
      ELSE 'active'
    END AS status,
    CASE
      WHEN account.i <= 3 THEN -account.i * 18
      WHEN account.i <= 8 THEN account.i * 5
      WHEN account.i <= 16 THEN 44 + account.i * 4
      ELSE 95 + (account.i % 180)
    END AS days_to_expiry,
    CASE WHEN account.i % 3 = 0 THEN 'monthly'
         WHEN account.i % 3 = 1 THEN 'quarterly'
         ELSE 'half_yearly' END AS visit_frequency,
    CASE WHEN account.i % 3 = 0 THEN 12
         WHEN account.i % 3 = 1 THEN 4
         ELSE 2 END AS visits_per_year
  FROM generate_series(1, 40) AS account(i)
),
matched AS (
  SELECT
    demo_rows.*,
    company.id AS company_id,
    (
      SELECT site.id
      FROM sites site
      WHERE site.company_id = company.id
      ORDER BY site.id
      LIMIT 1
    ) AS site_id,
    (
      SELECT customer.id
      FROM customers customer
      WHERE customer.company_id = company.id
      ORDER BY customer.id
      LIMIT 1
    ) AS customer_id
  FROM demo_rows
  JOIN companies company
    ON company.account_id = MD5('gravityhub-demo-account:' || demo_rows.i)::uuid
  WHERE company.is_demo = TRUE
),
single_match AS (
  SELECT DISTINCT ON (contract_id) *
  FROM matched
  ORDER BY contract_id
)
INSERT INTO amc_contracts (
  id, customer_id, company_id, site_id, contract_number, contract_type, coverage,
  start_date, end_date, visit_frequency, visits_per_year, next_visit_date,
  status, assigned_engineer_name, assigned_service_team, service_contact,
  is_demo, created_at, updated_at
)
SELECT
  single_match.contract_id,
  single_match.customer_id,
  single_match.company_id,
  single_match.site_id,
  single_match.contract_number,
  single_match.contract_type,
  single_match.coverage,
  CURRENT_DATE - 365,
  CURRENT_DATE + single_match.days_to_expiry,
  single_match.visit_frequency,
  single_match.visits_per_year,
  CASE WHEN single_match.days_to_expiry < 0 THEN NULL
       ELSE CURRENT_DATE + ((single_match.i * 3) % 28) END,
  single_match.status,
  'GH Field Engineer ' || LPAD(single_match.i::text, 2, '0'),
  'AMC Team ' || ((single_match.i - 1) % 5 + 1),
  'Demo AMC Desk ' || LPAD(single_match.i::text, 2, '0'),
  TRUE,
  NOW() - (single_match.i || ' days')::interval,
  NOW()
FROM single_match
WHERE single_match.customer_id IS NOT NULL
  AND single_match.site_id IS NOT NULL;
