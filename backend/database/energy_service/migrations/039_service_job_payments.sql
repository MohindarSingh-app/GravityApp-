CREATE TABLE IF NOT EXISTS service_job_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES service_requests(id) ON DELETE CASCADE,
  job_id BIGINT NOT NULL,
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
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (request_id, attempt_number)
);

CREATE INDEX IF NOT EXISTS service_job_payments_job_status_idx
  ON service_job_payments (job_id, status, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS service_job_payments_one_active_request_idx
  ON service_job_payments (request_id)
  WHERE status IN ('creating', 'created');
