-- Expand-only migration: allow public reader comments to attach an optional
-- highlighted passage quote and heading section hash so readers on public
-- living Pages and Flows can comment directly on passages without sign-up or
-- local daemon setup.
SET LOCAL lock_timeout = '5s';

ALTER TABLE control.public_page_comments
  ADD COLUMN IF NOT EXISTS quote TEXT,
  ADD COLUMN IF NOT EXISTS section_hash TEXT;

ALTER TABLE control.public_page_comments
  ADD CONSTRAINT public_page_comments_quote_check
    CHECK (quote IS NULL OR length(quote) BETWEEN 1 AND 300) NOT VALID;

ALTER TABLE control.public_page_comments
  ADD CONSTRAINT public_page_comments_section_hash_check
    CHECK (
      section_hash IS NULL
      OR (
        length(section_hash) BETWEEN 10 AND 120
        AND section_hash ~ '^#section:[a-z0-9_~-]+$'
      )
    ) NOT VALID;

ALTER TABLE control.public_page_comments
  VALIDATE CONSTRAINT public_page_comments_quote_check;

ALTER TABLE control.public_page_comments
  VALIDATE CONSTRAINT public_page_comments_section_hash_check;
