ALTER TABLE energy_provider.partner_applications
  ADD COLUMN IF NOT EXISTS suspension_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS suspension_previous_status TEXT;

CREATE TABLE IF NOT EXISTS energy_provider.dispute_cases (
  id BIGSERIAL PRIMARY KEY,
  reference TEXT UNIQUE,
  job_id TEXT,
  partner_id TEXT,
  customer_id TEXT,
  created_by_id TEXT,
  source_module TEXT NOT NULL DEFAULT 'admin'
    CHECK (source_module IN ('admin', 'customer_app', 'partner_app', 'jobs', 'live_monitor', 'repair')),
  raised_by TEXT NOT NULL
    CHECK (raised_by IN ('customer', 'partner', 'admin')),
  category TEXT NOT NULL
    CHECK (category IN ('quality', 'delay', 'payment', 'damage', 'safety', 'communication', 'other')),
  description TEXT NOT NULL,
  company_label TEXT,
  customer_label TEXT,
  partner_label TEXT,
  invoice_ref TEXT,
  disputed_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (disputed_amount >= 0),
  payout_was_paid BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'investigating', 'escalated', 'resolved')),
  escrow_status TEXT NOT NULL DEFAULT 'FROZEN'
    CHECK (escrow_status IN ('FROZEN', 'RELEASED', 'REFUND_INSTRUCTION', 'SPLIT_INSTRUCTION', 'REWORK_REQUIRED')),
  sla_due_at TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '24 hours'),
  resolution_verdict TEXT
    CHECK (resolution_verdict IS NULL OR resolution_verdict IN ('PARTNER_RELEASE', 'CUSTOMER_REFUND', 'FREE_REWORK', 'SPLIT')),
  resolution_note TEXT,
  partner_fault BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS energy_provider.dispute_case_events (
  id BIGSERIAL PRIMARY KEY,
  case_id BIGINT NOT NULL REFERENCES energy_provider.dispute_cases(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_id TEXT,
  actor_label TEXT NOT NULL DEFAULT 'System',
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS energy_provider.dispute_case_evidence (
  id BIGSERIAL PRIMARY KEY,
  case_id BIGINT NOT NULL REFERENCES energy_provider.dispute_cases(id) ON DELETE CASCADE,
  evidence_type TEXT NOT NULL
    CHECK (evidence_type IN ('customer_note', 'partner_note', 'admin_note', 'job_photo_reference')),
  source_id TEXT,
  note TEXT,
  file_name TEXT,
  created_by_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS dispute_cases_queue_idx
  ON energy_provider.dispute_cases (status, created_at DESC);
CREATE INDEX IF NOT EXISTS dispute_cases_job_idx
  ON energy_provider.dispute_cases (job_id, status)
  WHERE job_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dispute_cases_one_open_job_idx
  ON energy_provider.dispute_cases (job_id)
  WHERE job_id IS NOT NULL AND is_demo = FALSE AND status <> 'resolved';
CREATE INDEX IF NOT EXISTS dispute_cases_partner_fault_idx
  ON energy_provider.dispute_cases (partner_id, resolved_at DESC)
  WHERE partner_fault = TRUE AND is_demo = FALSE;
CREATE INDEX IF NOT EXISTS dispute_events_case_created_idx
  ON energy_provider.dispute_case_events (case_id, created_at DESC);
