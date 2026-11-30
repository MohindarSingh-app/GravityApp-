CREATE TABLE IF NOT EXISTS customer_app_config (
  module_key VARCHAR(40) PRIMARY KEY,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
  config_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO customer_app_config (module_key, enabled, config_json)
VALUES
  ('auth', TRUE, '{"otp":true,"signup":true}'::jsonb),
  ('dashboard', TRUE, '{"maintenance_banner":false,"emergency_sos":true}'::jsonb),
  ('emergency', TRUE, '{"sla_minutes":60,"surge":false}'::jsonb),
  ('booking', TRUE, '{"categories":["VFD","PLC","HT_LT_PANEL","EARTHING"],"booking_windows":true}'::jsonb),
  ('tracking', TRUE, '{"gps":true,"job_otp":true,"rating":true}'::jsonb),
  ('amc', TRUE, '{"renewal_requests":true,"certificate_download":true}'::jsonb),
  ('marketplace', TRUE, '{"catalog":true,"cart":true,"checkout":true,"pilot_only":false}'::jsonb),
  ('support', TRUE, '{"ticket_escalation":true}'::jsonb),
  ('profile', TRUE, '{"multi_site_edit":true}'::jsonb)
ON CONFLICT (module_key) DO NOTHING;
