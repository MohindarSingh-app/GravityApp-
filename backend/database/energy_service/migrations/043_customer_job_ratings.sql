CREATE TABLE IF NOT EXISTS energy_provider.job_ratings (
  id BIGSERIAL PRIMARY KEY,
  job_id BIGINT NOT NULL UNIQUE REFERENCES energy_provider.jobs(id) ON DELETE CASCADE,
  partner_id BIGINT NOT NULL REFERENCES energy_provider.users(id) ON DELETE CASCADE,
  customer_user_id TEXT NOT NULL,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback TEXT CHECK (feedback IS NULL OR char_length(feedback) <= 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE energy_provider.job_ratings
  ALTER COLUMN customer_user_id SET NOT NULL,
  ALTER COLUMN rating SET NOT NULL,
  ALTER COLUMN created_at SET DEFAULT NOW(),
  ALTER COLUMN created_at SET NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'job_ratings_rating_check'
       AND conrelid = 'energy_provider.job_ratings'::regclass
  ) THEN
    ALTER TABLE energy_provider.job_ratings
      ADD CONSTRAINT job_ratings_rating_check CHECK (rating BETWEEN 1 AND 5);
  END IF;

  IF NOT EXISTS (
    SELECT 1
      FROM pg_constraint
     WHERE conname = 'job_ratings_feedback_check'
       AND conrelid = 'energy_provider.job_ratings'::regclass
  ) THEN
    ALTER TABLE energy_provider.job_ratings
      ADD CONSTRAINT job_ratings_feedback_check
      CHECK (feedback IS NULL OR char_length(feedback) <= 1000);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_job_ratings_partner_created
  ON energy_provider.job_ratings (partner_id, created_at DESC);
