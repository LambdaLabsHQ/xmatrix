-- Allow empty-string `public_slug = ''` to lock a published Page or Flow to a bare
-- short ID (`/p/<publicId>`, `/f/<publicId>`) without falling back to title-derived
-- slugs on later renames. `NULL` remains the legacy unset state (auto-deriving from
-- Latin titles for already-published rows).
-- Expand-only metadata constraint relaxation: zero table rewrite, compatible with running Hubs.

SET LOCAL lock_timeout = '5s';

DO $$
DECLARE
  constraint_name TEXT;
BEGIN
  FOR constraint_name IN
    SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'data.pages'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%public_slug%'
  LOOP
    EXECUTE format('ALTER TABLE data.pages DROP CONSTRAINT %I', constraint_name);
  END LOOP;

  FOR constraint_name IN
    SELECT conname
      FROM pg_constraint
      WHERE conrelid = 'data.channels'::regclass
        AND contype = 'c'
        AND pg_get_constraintdef(oid) LIKE '%public_slug%'
  LOOP
    EXECUTE format('ALTER TABLE data.channels DROP CONSTRAINT %I', constraint_name);
  END LOOP;
END
$$;

ALTER TABLE data.pages
  ADD CONSTRAINT pages_public_slug_check CHECK (
    public_slug IS NULL
    OR public_slug = ''
    OR (length(public_slug) BETWEEN 1 AND 64 AND public_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
  ) NOT VALID;

ALTER TABLE data.pages VALIDATE CONSTRAINT pages_public_slug_check;

ALTER TABLE data.channels
  ADD CONSTRAINT channels_public_slug_check CHECK (
    public_slug IS NULL
    OR public_slug = ''
    OR (length(public_slug) BETWEEN 1 AND 64 AND public_slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
  ) NOT VALID;

ALTER TABLE data.channels VALIDATE CONSTRAINT channels_public_slug_check;
