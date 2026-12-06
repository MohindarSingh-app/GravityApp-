INSERT INTO roles (name, description, status) VALUES
  ('DIRECTOR_OWNER', 'Creates the company and manages people, sites, and keys.', 'active'),
  ('MAINTENANCE_HEAD', 'Runs sites, people, and API keys for the company.', 'active'),
  ('PURCHASE_MGR', 'Reads the company and creates or updates sites.', 'active'),
  ('SITE_ENGINEER', 'Reads company records and updates their own profile.', 'active')
ON CONFLICT (name) DO UPDATE
SET description = EXCLUDED.description,
    status = 'active';
