ALTER TABLE energy_provider.partner_applications
  ADD COLUMN IF NOT EXISTS skill_tier TEXT
    CHECK (skill_tier IS NULL OR skill_tier IN ('L1_DELIVERY', 'L2_PANEL_WIREMAN', 'L3_VFD_PLC')),
  ADD COLUMN IF NOT EXISTS trust_score SMALLINT
    CHECK (trust_score IS NULL OR trust_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS face_match_pct NUMERIC(5, 2)
    CHECK (face_match_pct IS NULL OR face_match_pct BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS assigned_city TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_by_admin_id TEXT,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS rejection_reason_code TEXT,
  ADD COLUMN IF NOT EXISTS penny_drop_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS reverification_required BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE energy_provider.partner_documents
  ADD COLUMN IF NOT EXISTS doc_number_masked TEXT,
  ADD COLUMN IF NOT EXISTS ocr_extracted_json JSONB,
  ADD COLUMN IF NOT EXISTS expiry_date DATE;

CREATE INDEX IF NOT EXISTS partner_applications_verification_queue_idx
  ON energy_provider.partner_applications (status, submitted_at DESC)
  WHERE submitted_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS partner_documents_expiry_idx
  ON energy_provider.partner_documents (expiry_date)
  WHERE expiry_date IS NOT NULL;
