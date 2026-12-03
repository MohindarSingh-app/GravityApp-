CREATE TABLE IF NOT EXISTS energy_provider.payout_transfers (
  id BIGSERIAL PRIMARY KEY,
  earning_id INTEGER NOT NULL REFERENCES energy_provider.earnings(id),
  partner_id INTEGER NOT NULL REFERENCES energy_provider.users(id),
  attempt_number INTEGER NOT NULL CHECK (attempt_number > 0),
  amount_paise BIGINT NOT NULL CHECK (amount_paise > 0),
  currency TEXT NOT NULL DEFAULT 'INR' CHECK (currency = 'INR'),
  mode TEXT NOT NULL DEFAULT 'IMPS' CHECK (mode = 'IMPS'),
  contact_id TEXT,
  fund_account_id TEXT,
  idempotency_key TEXT NOT NULL UNIQUE,
  reference_id TEXT NOT NULL UNIQUE,
  request_fingerprint CHAR(64),
  provider_payout_id TEXT UNIQUE,
  status TEXT NOT NULL CHECK (status IN (
    'preparing', 'submitting', 'submission_unknown', 'queued', 'pending', 'scheduled',
    'processing', 'processed', 'failed', 'rejected', 'cancelled', 'reversed'
  )),
  utr TEXT,
  requested_by TEXT NOT NULL,
  status_updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  provider_status_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (earning_id, attempt_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS payout_transfers_one_active_per_earning_idx
  ON energy_provider.payout_transfers (earning_id)
  WHERE status IN (
    'preparing', 'submitting', 'submission_unknown', 'queued', 'pending', 'scheduled', 'processing'
  );

CREATE INDEX IF NOT EXISTS payout_transfers_partner_created_idx
  ON energy_provider.payout_transfers (partner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS energy_provider.payout_webhook_events (
  event_id TEXT PRIMARY KEY,
  provider_payout_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  provider_created_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payout_webhook_events_payout_idx
  ON energy_provider.payout_webhook_events (provider_payout_id, received_at DESC);
