-- A page shared with people outside its Space (docs/design/pages-and-conversations.md §5.5).
--
-- page_guests: an email address a Space owner or admin shared a page with. Whoever signs in with that
--   address reads the page, and the pages below it that are not restricted, at its reader address; they
--   read nothing else of the Space. `opened_at` is when they last read it; null until they first do.

-- Fail fast instead of queueing Runtime traffic behind this transaction.
SET LOCAL lock_timeout = '5s';

CREATE TABLE data.page_guests (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  page_id TEXT NOT NULL CHECK (length(page_id) BETWEEN 1 AND 300),
  email TEXT NOT NULL CHECK (length(email) BETWEEN 3 AND 320 AND email = lower(email)),
  invited_by_user_id TEXT NOT NULL CHECK (length(invited_by_user_id) BETWEEN 1 AND 300),
  created_at TIMESTAMPTZ NOT NULL,
  opened_at TIMESTAMPTZ,
  PRIMARY KEY (space_id, page_id, email)
);
