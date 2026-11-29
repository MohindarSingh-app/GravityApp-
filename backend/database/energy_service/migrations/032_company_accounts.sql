-- Company intelligence accounts, site assets and customer invoice ledger.
-- Demo records are isolated with is_demo and cannot authenticate.

CREATE TABLE IF NOT EXISTS company_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_name VARCHAR(200) NOT NULL,
  industry_vertical VARCHAR(32) NOT NULL DEFAULT 'OTHER'
    CHECK (industry_vertical IN ('STEEL', 'AUTO', 'PHARMA', 'COLD_CHAIN', 'OTHER')),
  account_tier VARCHAR(24) NOT NULL DEFAULT 'SME'
    CHECK (account_tier IN ('ENTERPRISE', 'MID_MARKET', 'SME')),
  primary_gstin VARCHAR(15),
  pan_number VARCHAR(10),
  credit_limit_inr NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (credit_limit_inr >= 0),
  payment_terms_days INTEGER NOT NULL DEFAULT 30
    CHECK (payment_terms_days IN (15, 30, 45)),
  account_manager_id UUID,
  account_manager_name VARCHAR(120),
  credit_hold_flag BOOLEAN NOT NULL DEFAULT FALSE,
  ltv_revenue_inr NUMERIC(16, 2) NOT NULL DEFAULT 0 CHECK (ltv_revenue_inr >= 0),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS company_accounts_name_idx ON company_accounts (account_name);
CREATE INDEX IF NOT EXISTS company_accounts_demo_idx ON company_accounts (is_demo, created_at DESC);

ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES company_accounts (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE sites
  ADD COLUMN IF NOT EXISTS branch_gstin VARCHAR(15),
  ADD COLUMN IF NOT EXISTS site_contact_user_id UUID REFERENCES users (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS site_contact_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS site_contact_phone VARCHAR(24),
  ADD COLUMN IF NOT EXISTS site_contact_email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE amc_contracts ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE devices
  ADD COLUMN IF NOT EXISTS warranty_expires_at DATE,
  ADD COLUMN IF NOT EXISTS active_amc_id UUID REFERENCES amc_contracts (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS company_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES company_accounts (id) ON DELETE RESTRICT,
  company_id UUID NOT NULL REFERENCES companies (id) ON DELETE RESTRICT,
  site_id UUID REFERENCES sites (id) ON DELETE SET NULL,
  invoice_number VARCHAR(48) NOT NULL UNIQUE,
  description VARCHAR(240) NOT NULL,
  amount_inr NUMERIC(14, 2) NOT NULL CHECK (amount_inr >= 0),
  paid_amount_inr NUMERIC(14, 2) NOT NULL DEFAULT 0
    CHECK (paid_amount_inr >= 0 AND paid_amount_inr <= amount_inr),
  issue_date DATE NOT NULL,
  due_date DATE NOT NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'unpaid'
    CHECK (status IN ('paid', 'unpaid', 'overdue', 'void')),
  paid_at TIMESTAMPTZ,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS company_invoices_account_due_idx
  ON company_invoices (account_id, due_date DESC);
CREATE INDEX IF NOT EXISTS company_invoices_company_idx
  ON company_invoices (company_id, issue_date DESC);

DROP TRIGGER IF EXISTS company_accounts_set_updated_at ON company_accounts;
CREATE TRIGGER company_accounts_set_updated_at
  BEFORE UPDATE ON company_accounts
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS company_invoices_set_updated_at ON company_invoices;
CREATE TRIGGER company_invoices_set_updated_at
  BEFORE UPDATE ON company_invoices
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

WITH grouped AS (
  SELECT (array_agg(id ORDER BY id))[1] AS id,
         min(company_name) AS account_name,
         min(gst_number) AS primary_gstin,
         CASE
           WHEN bool_or(LOWER(industry) LIKE '%steel%') THEN 'STEEL'
           WHEN bool_or(LOWER(industry) LIKE '%auto%') THEN 'AUTO'
           WHEN bool_or(LOWER(industry) LIKE '%pharma%' OR LOWER(industry) LIKE '%food%') THEN 'PHARMA'
           WHEN bool_or(LOWER(industry) LIKE '%cold%') THEN 'COLD_CHAIN'
           ELSE 'OTHER'
         END AS industry_vertical
    FROM companies
   WHERE is_demo = FALSE
   GROUP BY LOWER(BTRIM(company_name))
)
INSERT INTO company_accounts (id, account_name, industry_vertical, primary_gstin)
SELECT id, account_name, industry_vertical, primary_gstin
  FROM grouped
ON CONFLICT (id) DO NOTHING;

UPDATE companies company
   SET account_id = account.id
  FROM company_accounts account
 WHERE company.account_id IS NULL
   AND LOWER(BTRIM(company.company_name)) = LOWER(BTRIM(account.account_name))
   AND account.is_demo = FALSE;

CREATE OR REPLACE FUNCTION assign_company_account()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.account_id IS NULL THEN
    INSERT INTO company_accounts (id, account_name, primary_gstin, industry_vertical)
    VALUES (
      NEW.id,
      NEW.company_name,
      NEW.gst_number,
      CASE
        WHEN LOWER(NEW.industry) LIKE '%steel%' THEN 'STEEL'
        WHEN LOWER(NEW.industry) LIKE '%auto%' THEN 'AUTO'
        WHEN LOWER(NEW.industry) LIKE '%pharma%' OR LOWER(NEW.industry) LIKE '%food%' THEN 'PHARMA'
        WHEN LOWER(NEW.industry) LIKE '%cold%' THEN 'COLD_CHAIN'
        ELSE 'OTHER'
      END
    )
    ON CONFLICT (id) DO NOTHING;
    NEW.account_id := NEW.id;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS companies_assign_account ON companies;
CREATE TRIGGER companies_assign_account
  BEFORE INSERT ON companies
  FOR EACH ROW EXECUTE FUNCTION assign_company_account();

WITH specs AS (
  SELECT i,
         CASE i
           WHEN 1 THEN 'Acme Steel Group'
           WHEN 2 THEN 'Shree Alloys'
           WHEN 3 THEN 'Jindal Forgings'
           WHEN 4 THEN 'Sun Pharma Unit-2'
           WHEN 5 THEN 'Hero Ancillaries'
           ELSE 'Demo ' ||
             CASE WHEN i <= 14 THEN 'Steel'
                  WHEN i <= 26 THEN 'Auto'
                  WHEN i <= 35 THEN 'Pharma'
                  ELSE 'Cold Chain' END ||
             ' Account ' || LPAD(i::text, 2, '0')
         END AS account_name,
         CASE WHEN i <= 14 THEN 'STEEL'
              WHEN i <= 26 THEN 'AUTO'
              WHEN i <= 35 THEN 'PHARMA'
              ELSE 'COLD_CHAIN' END AS industry_vertical,
         CASE WHEN i <= 10 THEN 'ENTERPRISE'
              WHEN i <= 28 THEN 'MID_MARKET'
              ELSE 'SME' END AS account_tier,
         CASE WHEN i <= 4 THEN 500000
              ELSE 750000 + i * 25000 END AS credit_limit_inr,
         CASE WHEN i % 3 = 0 THEN 45 WHEN i % 3 = 1 THEN 30 ELSE 15 END AS payment_terms_days,
         (ARRAY['Asha Sharma', 'Rohan Mehta', 'Neha Kapoor', 'Vikram Rao'])[(i - 1) % 4 + 1]
           AS account_manager_name,
         CASE WHEN i <= 4 THEN 350000
              WHEN i = 1 THEN 450000
              ELSE 350000 END AS ltv_revenue_inr,
         (ARRAY['Jaipur', 'Bhiwadi', 'Neemrana', 'Hyderabad', 'Pune', 'Ahmedabad',
                'Chennai', 'Gurugram', 'Nagpur', 'Kochi', 'Vadodara', 'Indore'])[(i - 1) % 12 + 1]
           AS city,
         (ARRAY['Rajasthan', 'Haryana', 'Haryana', 'Telangana', 'Maharashtra', 'Gujarat',
                'Tamil Nadu', 'Haryana', 'Maharashtra', 'Kerala', 'Gujarat', 'Madhya Pradesh'])[(i - 1) % 12 + 1]
           AS state
    FROM generate_series(1, 42) AS series(i)
)
INSERT INTO company_accounts (
  id, account_name, industry_vertical, account_tier, primary_gstin, pan_number,
  credit_limit_inr, payment_terms_days, account_manager_name, credit_hold_flag,
  ltv_revenue_inr, is_demo, created_at
)
SELECT MD5('gravityhub-demo-account:' || i)::uuid,
       account_name, industry_vertical, account_tier,
       '08DEMOX' || LPAD(i::text, 4, '0') || 'F1Z' || ((i % 9) + 1)::text,
       'DEMOX' || LPAD(i::text, 4, '0') || 'F',
       credit_limit_inr, payment_terms_days, account_manager_name, i <= 4,
       CASE WHEN i = 1 THEN 450000 ELSE ltv_revenue_inr END,
       TRUE, NOW() - ((i - 1) % 6) * INTERVAL '1 month'
  FROM specs
ON CONFLICT (id) DO NOTHING;

WITH specs AS (
  SELECT i,
         CASE i
           WHEN 1 THEN 'Acme Steel Group'
           WHEN 2 THEN 'Shree Alloys'
           WHEN 3 THEN 'Jindal Forgings'
           WHEN 4 THEN 'Sun Pharma Unit-2'
           WHEN 5 THEN 'Hero Ancillaries'
           ELSE 'Demo ' ||
             CASE WHEN i <= 14 THEN 'Steel'
                  WHEN i <= 26 THEN 'Auto'
                  WHEN i <= 35 THEN 'Pharma'
                  ELSE 'Cold Chain' END ||
             ' Account ' || LPAD(i::text, 2, '0')
         END AS account_name,
         CASE WHEN i <= 14 THEN 'STEEL'
              WHEN i <= 26 THEN 'AUTO'
              WHEN i <= 35 THEN 'PHARMA'
              ELSE 'COLD_CHAIN' END AS industry_vertical,
         (ARRAY['Jaipur', 'Bhiwadi', 'Neemrana', 'Hyderabad', 'Pune', 'Ahmedabad',
                'Chennai', 'Gurugram', 'Nagpur', 'Kochi', 'Vadodara', 'Indore'])[(i - 1) % 12 + 1]
           AS city,
         (ARRAY['Rajasthan', 'Haryana', 'Haryana', 'Telangana', 'Maharashtra', 'Gujarat',
                'Tamil Nadu', 'Haryana', 'Maharashtra', 'Kerala', 'Gujarat', 'Madhya Pradesh'])[(i - 1) % 12 + 1]
           AS state
    FROM generate_series(1, 42) AS series(i)
)
INSERT INTO companies (
  id, company_name, legal_name, gst_number, industry, city, state, country,
  pincode, address, status, account_id, is_demo, created_at
)
SELECT MD5('gravityhub-demo-company:' || specs.i)::uuid,
       'Demo ' || specs.account_name || ' Industries Pvt Ltd',
       'Demo ' || specs.account_name || ' Industries Private Limited',
       '08DEMOX' || LPAD(specs.i::text, 4, '0') || 'F1Z' || ((specs.i % 9) + 1)::text,
       specs.industry_vertical, specs.city, specs.state, 'India',
       LPAD((302000 + specs.i)::text, 6, '0'),
       'Synthetic demo office, ' || specs.city,
       'active', MD5('gravityhub-demo-account:' || specs.i)::uuid, TRUE,
       NOW() - ((specs.i - 1) % 6) * INTERVAL '1 month'
  FROM specs
ON CONFLICT (id) DO NOTHING;

WITH specs AS (
  SELECT i,
         CASE i WHEN 1 THEN 'Acme Steel Rolling Mills Pvt Ltd'
                WHEN 2 THEN 'Shree Alloys Processing Pvt Ltd'
                WHEN 3 THEN 'Jindal Forging Components Pvt Ltd'
                WHEN 4 THEN 'Sun Pharma Manufacturing Pvt Ltd'
                WHEN 5 THEN 'Hero Precision Components Pvt Ltd'
                WHEN 6 THEN 'Demo Steel Components Pvt Ltd'
                WHEN 7 THEN 'Demo Auto Assemblies Pvt Ltd'
                WHEN 8 THEN 'Demo Industrial Services Pvt Ltd' END AS legal_name,
         CASE WHEN i <= 5 THEN CASE i WHEN 1 THEN 'STEEL' WHEN 2 THEN 'STEEL'
              WHEN 3 THEN 'STEEL' WHEN 4 THEN 'PHARMA' ELSE 'AUTO' END
              ELSE 'STEEL' END AS industry,
         (ARRAY['Bhiwadi', 'Neemrana', 'Jaipur', 'Hyderabad', 'Pune', 'Ahmedabad', 'Chennai', 'Gurugram'])[i]
           AS city,
         (ARRAY['Haryana', 'Haryana', 'Rajasthan', 'Telangana', 'Maharashtra', 'Gujarat',
                'Tamil Nadu', 'Haryana'])[i] AS state
    FROM generate_series(1, 8) AS series(i)
)
INSERT INTO companies (
  id, company_name, legal_name, gst_number, industry, city, state, country,
  pincode, address, status, account_id, is_demo, created_at
)
SELECT MD5('gravityhub-demo-entity:' || specs.i)::uuid,
       specs.legal_name, specs.legal_name,
       '08DEMOX' || LPAD((specs.i + 42)::text, 4, '0') || 'F1Z' || (((specs.i + 42) % 9) + 1)::text,
       specs.industry, specs.city, specs.state, 'India',
       LPAD((302100 + specs.i)::text, 6, '0'),
       'Synthetic demo manufacturing unit, ' || specs.city,
       'active', MD5('gravityhub-demo-account:' || specs.i)::uuid, TRUE,
       NOW() - ((specs.i - 1) % 6) * INTERVAL '1 month'
  FROM specs
ON CONFLICT (id) DO NOTHING;

INSERT INTO users (id, company_id, role_id, name, email, password_hash, status, is_demo)
SELECT MD5('gravityhub-demo-contact:' || company.id)::uuid,
       company.id, role.id, 'Demo Site Contact',
       'demo-contact-' || REPLACE(company.id::text, '-', '') || '@example.invalid',
       NULL, 'inactive', TRUE
  FROM companies company
  JOIN roles role ON role.name = 'SITE_ENGINEER'
 WHERE company.is_demo = TRUE
ON CONFLICT (id) DO NOTHING;

INSERT INTO customers (user_id, company_id, created_at)
SELECT contact.id, contact.company_id, contact.created_at
  FROM users contact
 WHERE contact.is_demo = TRUE
ON CONFLICT (company_id, user_id) DO NOTHING;

WITH site_counts AS (
  SELECT account_no, site_count
    FROM (VALUES (1, 4), (2, 3), (3, 2), (4, 1)) AS featured(account_no, site_count)
  UNION ALL
  SELECT account_no, 2
    FROM generate_series(5, 42) AS series(account_no)
),
site_rows AS (
  SELECT counts.account_no, sites.site_no, counts.site_count,
         ROW_NUMBER() OVER (ORDER BY counts.account_no, sites.site_no) AS site_number
    FROM site_counts counts
    CROSS JOIN LATERAL generate_series(1, counts.site_count) AS sites(site_no)
)
INSERT INTO sites (
  id, company_id, site_name, address, city, state, country, latitude, longitude,
  site_type, is_primary, status, pincode, branch_gstin, site_contact_user_id,
  site_contact_name, site_contact_phone, site_contact_email, is_demo, created_at
)
SELECT MD5('gravityhub-demo-site:' || site_rows.site_number)::uuid,
       company.id,
       'Unit-' || site_rows.site_no || ' ' || site_rows.city,
       'Synthetic demo industrial site, ' || site_rows.city,
       site_rows.city, site_rows.state, 'India',
       18.000000 + site_rows.account_no * 0.13 + site_rows.site_no * 0.01,
       72.000000 + site_rows.account_no * 0.21 + site_rows.site_no * 0.01,
       'plant', site_rows.site_no = 1, 'active',
       LPAD((302000 + site_rows.account_no * 10 + site_rows.site_no)::text, 6, '0'),
       company.gst_number, contact.id, 'Demo Site Contact',
       NULL, 'demo-site-' || site_rows.site_number || '@example.invalid',
       TRUE, NOW() - ((site_rows.account_no - 1) % 6) * INTERVAL '1 month'
  FROM (
    SELECT site_rows.*,
           CASE site_rows.account_no
             WHEN 1 THEN 'Jaipur' WHEN 2 THEN 'Bhiwadi' WHEN 3 THEN 'Neemrana'
             WHEN 4 THEN 'Hyderabad' WHEN 5 THEN 'Pune' WHEN 6 THEN 'Ahmedabad'
             WHEN 7 THEN 'Chennai' WHEN 8 THEN 'Gurugram' WHEN 9 THEN 'Nagpur'
             WHEN 10 THEN 'Kochi' WHEN 11 THEN 'Vadodara' WHEN 12 THEN 'Indore'
             ELSE 'Industrial Zone ' || site_rows.account_no
           END AS city,
           CASE site_rows.account_no
             WHEN 1 THEN 'Rajasthan' WHEN 2 THEN 'Haryana' WHEN 3 THEN 'Haryana'
             WHEN 4 THEN 'Telangana' WHEN 5 THEN 'Maharashtra' WHEN 6 THEN 'Gujarat'
             WHEN 7 THEN 'Tamil Nadu' WHEN 8 THEN 'Haryana' WHEN 9 THEN 'Maharashtra'
             WHEN 10 THEN 'Kerala' WHEN 11 THEN 'Gujarat' WHEN 12 THEN 'Madhya Pradesh'
             ELSE 'Other'
           END AS state,
           CASE
             WHEN site_rows.account_no <= 8 AND site_rows.site_no = site_rows.site_count
               THEN MD5('gravityhub-demo-entity:' || site_rows.account_no)::uuid
             ELSE MD5('gravityhub-demo-company:' || site_rows.account_no)::uuid
           END AS company_id
      FROM site_rows
  ) site_rows
  JOIN companies company ON company.id = site_rows.company_id
  JOIN users contact ON contact.company_id = company.id AND contact.is_demo = TRUE
ON CONFLICT (id) DO NOTHING;

INSERT INTO amc_contracts (
  id, customer_id, company_id, site_id, contract_number, contract_type, coverage,
  start_date, end_date, visit_frequency, visits_per_year, status, service_contact,
  is_demo, created_at
)
SELECT MD5('gravityhub-demo-amc:' || account.i)::uuid,
       customer.id, site.company_id, site.id,
       'GH-DEMO-AMC-' || LPAD(account.i::text, 4, '0'),
       CASE WHEN account.i % 3 = 0 THEN 'preventive' ELSE 'comprehensive' END,
       'VFDs, PLCs, MCC panels and motors',
       CURRENT_DATE - 180,
       CURRENT_DATE + CASE WHEN account.i % 7 = 0 THEN 20 ELSE 180 END,
       'quarterly', 4, 'active', 'Demo service desk',
       TRUE, NOW() - INTERVAL '90 days'
  FROM generate_series(1, 28) AS account(i)
  JOIN sites site ON site.id = MD5(
    'gravityhub-demo-site:' ||
    (SELECT MIN(site_number) FROM (
      SELECT ROW_NUMBER() OVER (ORDER BY counts.account_no, sites.site_no) AS site_number,
             counts.account_no, sites.site_no
        FROM (
          SELECT account_no, site_count
            FROM (VALUES (1, 4), (2, 3), (3, 2), (4, 1)) AS featured(account_no, site_count)
          UNION ALL SELECT account_no, 2 FROM generate_series(5, 42) AS series(account_no)
        ) counts
        CROSS JOIN LATERAL generate_series(1, counts.site_count) AS sites(site_no)
    ) ordered_sites WHERE ordered_sites.account_no = account.i)
  )::uuid
  JOIN customers customer ON customer.company_id = site.company_id
  JOIN users contact ON contact.id = customer.user_id AND contact.is_demo = TRUE
ON CONFLICT (id) DO NOTHING;

WITH asset_rows AS (
  SELECT asset_number,
         CASE WHEN asset_number <= 64 THEN 1
              WHEN asset_number <= 112 THEN 2
              WHEN asset_number <= 147 THEN 3
              WHEN asset_number <= 171 THEN 4
              ELSE asset_number - 167 END AS account_no,
         ROW_NUMBER() OVER (
           PARTITION BY CASE WHEN asset_number <= 64 THEN 1
                             WHEN asset_number <= 112 THEN 2
                             WHEN asset_number <= 147 THEN 3
                             WHEN asset_number <= 171 THEN 4
                             ELSE asset_number - 167 END
           ORDER BY asset_number
         ) AS account_asset_no
    FROM generate_series(1, 209) AS series(asset_number)
),
site_counts AS (
  SELECT account_no, site_count
    FROM (VALUES (1, 4), (2, 3), (3, 2), (4, 1)) AS featured(account_no, site_count)
  UNION ALL SELECT account_no, 2 FROM generate_series(5, 42) AS series(account_no)
),
demo_sites AS (
  SELECT site.id, site.company_id, company.account_id,
         ROW_NUMBER() OVER (PARTITION BY company.account_id ORDER BY site.id) AS site_no
    FROM sites site
    JOIN companies company ON company.id = site.company_id
   WHERE site.is_demo = TRUE AND company.is_demo = TRUE
),
assets AS (
  SELECT asset_rows.asset_number, asset_rows.account_no, selected_site.company_id,
         selected_site.id AS site_id
    FROM asset_rows
    JOIN site_counts ON site_counts.account_no = asset_rows.account_no
    JOIN demo_sites selected_site
      ON selected_site.account_id = MD5('gravityhub-demo-account:' || asset_rows.account_no)::uuid
     AND selected_site.site_no = ((asset_rows.account_asset_no - 1) % site_counts.site_count) + 1
)
INSERT INTO devices (
  id, customer_id, company_id, site_id, device_type, manufacturer, model,
  serial_number, asset_number, location, description,
  warranty_expires_at, active_amc_id, is_demo
)
SELECT MD5('gravityhub-demo-asset:' || assets.asset_number)::uuid,
       customer.id, assets.company_id, assets.site_id,
       (ARRAY['vfd', 'plc', 'mcc', 'panel', 'motor', 'drive'])[(assets.asset_number - 1) % 6 + 1],
       (ARRAY['Siemens', 'ABB', 'Schneider Electric', 'Rockwell'])[(assets.asset_number - 1) % 4 + 1],
       'Demo Model ' || LPAD(assets.asset_number::text, 3, '0'),
       'GH-DEMO-SN-' || LPAD(assets.asset_number::text, 5, '0'),
       'GH-DEMO-ASSET-' || LPAD(assets.asset_number::text, 5, '0'),
       'Production floor ' || ((assets.asset_number - 1) % 12 + 1),
       'Synthetic demonstration asset; not a customer-owned production record.',
       CURRENT_DATE + (90 + (assets.asset_number % 730)),
       CASE WHEN assets.account_no <= 28 THEN MD5('gravityhub-demo-amc:' || assets.account_no)::uuid ELSE NULL END,
       TRUE
  FROM assets
  JOIN customers customer ON customer.company_id = assets.company_id
  JOIN users contact ON contact.id = customer.user_id AND contact.is_demo = TRUE
ON CONFLICT (id) DO NOTHING;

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
  JOIN LATERAL (
    SELECT site.id, site.company_id
      FROM sites site
      JOIN companies site_company ON site_company.id = site.company_id
     WHERE site_company.account_id = account_data.id
     ORDER BY site.id LIMIT 1
  ) site ON TRUE
ON CONFLICT (invoice_number) DO NOTHING;

WITH overdue AS (
  SELECT account.i,
         CASE account.i WHEN 1 THEN 110000 WHEN 2 THEN 105000
                         WHEN 3 THEN 100000 ELSE 100000 END AS amount
    FROM generate_series(1, 4) AS account(i)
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
  JOIN LATERAL (
    SELECT site.id, site.company_id
      FROM sites site
      JOIN companies site_company ON site_company.id = site.company_id
     WHERE site_company.account_id = account.id
     ORDER BY site.id LIMIT 1
  ) site ON TRUE
ON CONFLICT (invoice_number) DO NOTHING;
