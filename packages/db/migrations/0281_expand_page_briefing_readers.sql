-- The Overview's briefings are written in the background (docs/design/pages-overview.md §2.2): their
-- reader finds them written, and does not wait for them on opening.
--
-- page_briefing_readers: a person who reads a Space's Overview. `time_zone` is where their days begin and
--   end, as their Web last said it; `opened_at` is when they last opened the Overview, and one who has not
--   for the week it covers is no longer written for. `due_at` is when their briefings are next looked at:
--   set when a page of the Space changes, taken by the Hub's minute pass, and set again by it while a
--   briefing is still to be written.

-- Fail fast instead of queueing Runtime traffic behind this transaction.
SET LOCAL lock_timeout = '5s';

CREATE TABLE data.page_briefing_readers (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  user_id TEXT NOT NULL CHECK (length(user_id) BETWEEN 1 AND 300),
  time_zone TEXT NOT NULL CHECK (length(time_zone) BETWEEN 1 AND 64),
  opened_at TIMESTAMPTZ NOT NULL,
  due_at TIMESTAMPTZ,
  PRIMARY KEY (space_id, user_id)
);

-- The minute pass reads who is due across the Spaces of a shard: only those rows are indexed.
CREATE INDEX page_briefing_readers_due_idx ON data.page_briefing_readers (due_at) WHERE due_at IS NOT NULL;
