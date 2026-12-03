DO $$
DECLARE
  target RECORD;
  column_type TEXT;
BEGIN
  FOR target IN
    SELECT *
      FROM (VALUES
        ('job_messages', 'sender_id'),
        ('job_message_blocks', 'blocker_id'),
        ('job_message_blocks', 'blocked_id'),
        ('job_message_reports', 'reporter_id')
      ) AS columns_to_convert(table_name, column_name)
  LOOP
    SELECT data_type
      INTO column_type
      FROM information_schema.columns
     WHERE table_schema = 'energy_provider'
       AND table_name = target.table_name
       AND column_name = target.column_name;

    IF column_type IS NOT NULL AND column_type <> 'text' THEN
      EXECUTE format(
        'ALTER TABLE energy_provider.%I ALTER COLUMN %I TYPE TEXT USING %I::text',
        target.table_name,
        target.column_name,
        target.column_name
      );
    END IF;
  END LOOP;
END $$;
