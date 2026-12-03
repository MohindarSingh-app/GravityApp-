ALTER TABLE IF EXISTS energy_provider.jobs
  ADD COLUMN IF NOT EXISTS customer_user_id TEXT;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'energy_provider'
       AND table_name = 'jobs'
       AND column_name = 'customer_user_id'
       AND data_type <> 'text'
  ) THEN
    ALTER TABLE energy_provider.jobs
      ALTER COLUMN customer_user_id TYPE TEXT
      USING customer_user_id::text;
  END IF;
END $$;

UPDATE energy_provider.jobs AS job
   SET customer_user_id = customer.user_id
  FROM service_requests AS request
  JOIN customers AS customer ON customer.id = request.customer_id
 WHERE job.reference_id = request.request_number
   AND job.customer_user_id IS NULL;
