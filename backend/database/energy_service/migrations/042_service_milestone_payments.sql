CREATE TABLE IF NOT EXISTS service_financial_policy (
  id SMALLINT PRIMARY KEY CHECK (id = 1),
  platform_fee_bps INTEGER CHECK (platform_fee_bps BETWEEN 0 AND 10000),
  partner_tax_bps INTEGER CHECK (partner_tax_bps BETWEEN 0 AND 10000),
  customer_tax_bps INTEGER CHECK (customer_tax_bps BETWEEN 0 AND 10000),
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (platform_fee_bps IS NULL OR partner_tax_bps IS NULL OR
         platform_fee_bps + partner_tax_bps <= 10000)
);

INSERT INTO service_financial_policy (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS service_milestone_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  job_id BIGINT NOT NULL,
  milestone_id BIGINT NOT NULL,
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  reference_id TEXT NOT NULL UNIQUE,
  razorpay_payment_link_id TEXT UNIQUE,
  razorpay_payment_id TEXT,
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  short_url TEXT,
  provider_status TEXT,
  status TEXT NOT NULL CHECK (status IN ('creating', 'created', 'paid', 'failed', 'expired')),
  paid_at TIMESTAMPTZ,
  admin_verified_at TIMESTAMPTZ,
  admin_verified_by TEXT,
  earning_id INTEGER,
  policy_platform_fee_bps INTEGER NOT NULL,
  policy_partner_tax_bps INTEGER NOT NULL,
  policy_customer_tax_bps INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (milestone_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS service_milestone_payments_request_idx
  ON service_milestone_payments (request_id, milestone_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS service_milestone_payments_one_active_idx
  ON service_milestone_payments (milestone_id)
  WHERE status IN ('creating', 'created');

ALTER TABLE energy_provider.earnings
  ADD COLUMN IF NOT EXISTS milestone_id BIGINT;

CREATE UNIQUE INDEX IF NOT EXISTS earnings_milestone_unique_idx
  ON energy_provider.earnings (milestone_id)
  WHERE milestone_id IS NOT NULL;
