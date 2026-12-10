-- Remove the arbitrary 256 KiB product cap on page and block markdown bodies.
-- Application authority enforces the high-watermark safety ceiling (16 MiB UTF-8);
-- PostgreSQL TEXT columns store arbitrary markdown natively with TOAST compression.
-- Expand-only metadata drop: zero table rewrite, fully compatible with running Hubs.

SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'data.page_revisions'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%octet_length(body)%262144%'
  LOOP
    EXECUTE format('ALTER TABLE data.page_revisions DROP CONSTRAINT %I', constraint_name);
  END LOOP;

  FOR constraint_name IN
    SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'data.block_revisions'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%octet_length(body)%262144%'
  LOOP
    EXECUTE format('ALTER TABLE data.block_revisions DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END
$$;
