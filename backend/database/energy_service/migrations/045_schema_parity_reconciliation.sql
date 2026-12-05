-- Reconcile columns that existed only on the long-lived development database,
-- plus provider columns whose defaults/types differ on a clean install.
ALTER TABLE energy_provider.partner_applications
  ADD COLUMN IF NOT EXISTS initial_review_status TEXT DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS initial_reviewed_at TIMESTAMPTZ;

ALTER TABLE public.field_jobs
  ADD COLUMN IF NOT EXISTS marketplace_published BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS superadmin.console_sessions (
  token_hash CHAR(64) PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES superadmin.users (id) ON DELETE CASCADE,
  actor_id UUID REFERENCES superadmin.users (id) ON DELETE SET NULL,
  actor_name TEXT,
  actor_email TEXT,
  actor_session_hash CHAR(64)
    REFERENCES superadmin.console_sessions (token_hash) ON DELETE CASCADE,
  client_ip TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((actor_id IS NULL) = (actor_session_hash IS NULL))
);

ALTER TABLE superadmin.console_sessions
  ADD COLUMN IF NOT EXISTS client_ip TEXT;

CREATE INDEX IF NOT EXISTS console_sessions_user_id_idx
  ON superadmin.console_sessions (user_id);
CREATE INDEX IF NOT EXISTS console_sessions_expires_at_idx
  ON superadmin.console_sessions (expires_at);
CREATE INDEX IF NOT EXISTS console_sessions_actor_id_idx
  ON superadmin.console_sessions (actor_id)
  WHERE actor_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS superadmin.console_impersonation_launches (
  token_hash CHAR(64) PRIMARY KEY,
  actor_id TEXT NOT NULL,
  target_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor_session_hash CHAR(64) NOT NULL
    REFERENCES superadmin.console_sessions (token_hash) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS console_impersonation_target_id_idx
  ON superadmin.console_impersonation_launches (target_id);

ALTER TABLE superadmin.repair_stage_transitions
  ADD COLUMN IF NOT EXISTS from_type VARCHAR(30) NOT NULL DEFAULT 'repair_stage',
  ADD COLUMN IF NOT EXISTS to_type VARCHAR(30) NOT NULL DEFAULT 'repair_stage';

ALTER TABLE energy_provider.jobs
  ALTER COLUMN schedule_revision SET DEFAULT 0,
  ALTER COLUMN schedule_status SET DEFAULT 'unplanned';

ALTER TABLE energy_provider.earnings
  ALTER COLUMN milestone_id TYPE BIGINT USING milestone_id::BIGINT;

ALTER TABLE energy_provider.job_ratings
  ALTER COLUMN id TYPE BIGINT USING id::BIGINT,
  ALTER COLUMN job_id TYPE BIGINT USING job_id::BIGINT,
  ALTER COLUMN partner_id TYPE BIGINT USING partner_id::BIGINT,
  ALTER COLUMN rating TYPE SMALLINT USING rating::SMALLINT,
  ALTER COLUMN job_id SET NOT NULL,
  ALTER COLUMN partner_id SET NOT NULL;

ALTER SEQUENCE energy_provider.job_ratings_id_seq AS BIGINT;
