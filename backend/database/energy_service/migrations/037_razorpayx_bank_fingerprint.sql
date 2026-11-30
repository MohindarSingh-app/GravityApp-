ALTER TABLE energy_provider.payout_transfers
  ADD COLUMN IF NOT EXISTS bank_fingerprint CHAR(64);
