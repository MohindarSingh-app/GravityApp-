-- Add the one demo AMC that had no exact account-scoped customer/site match.
WITH demo_context AS (
  SELECT
    c.id AS company_id,
    (SELECT s.id FROM sites s WHERE s.company_id = c.id ORDER BY s.id LIMIT 1) AS site_id,
    (SELECT cu.id FROM customers cu WHERE cu.company_id = c.id ORDER BY cu.id LIMIT 1) AS customer_id
  FROM companies c
  WHERE c.is_demo = TRUE
  ORDER BY c.id
  LIMIT 1 OFFSET 3
)
INSERT INTO amc_contracts (
  id, customer_id, company_id, site_id, contract_number, contract_type, coverage,
  start_date, end_date, visit_frequency, visits_per_year, next_visit_date,
  status, assigned_engineer_name, assigned_service_team, service_contact,
  is_demo, created_at, updated_at
)
SELECT
  MD5('gravityhub-demo-amc:4')::uuid,
  customer_id,
  company_id,
  site_id,
  'GH-DEMO-AMC-0004',
  'preventive',
  'HT/LT Panels, PLC/SCADA and Earthing',
  CURRENT_DATE - 365,
  CURRENT_DATE + 20,
  'quarterly',
  4,
  CURRENT_DATE + 12,
  'active',
  'GH Field Engineer 04',
  'AMC Team 4',
  'Demo AMC Desk 04',
  TRUE,
  NOW() - INTERVAL '4 days',
  NOW()
FROM demo_context
WHERE customer_id IS NOT NULL
  AND site_id IS NOT NULL
ON CONFLICT (id) DO UPDATE SET
  contract_number = EXCLUDED.contract_number,
  contract_type = EXCLUDED.contract_type,
  coverage = EXCLUDED.coverage,
  end_date = EXCLUDED.end_date,
  is_demo = TRUE,
  updated_at = NOW();
