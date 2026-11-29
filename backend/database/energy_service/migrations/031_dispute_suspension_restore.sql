ALTER TABLE energy_provider.partner_applications
  ADD COLUMN IF NOT EXISTS suspension_previous_status TEXT;
