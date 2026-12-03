ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS approval_status TEXT,
  ADD COLUMN IF NOT EXISTS approval_reason TEXT;

UPDATE companies
   SET approval_status = 'approved'
 WHERE approval_status IS NULL;

ALTER TABLE companies
  ALTER COLUMN approval_status SET DEFAULT 'pending',
  ALTER COLUMN approval_status SET NOT NULL;

ALTER TABLE companies
  ADD CONSTRAINT companies_approval_status_check
  CHECK (approval_status IN ('pending', 'needs_information', 'approved', 'rejected', 'suspended'));

CREATE INDEX IF NOT EXISTS idx_companies_approval_status ON companies (approval_status);
