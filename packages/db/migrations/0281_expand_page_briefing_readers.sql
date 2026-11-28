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

-- Whoever was already briefed reads the Overview, and is written for from the start: a kept briefing names
-- its reader and the day it was of. A day beginning on a whole hour of UTC gives their clock as a fixed
-- zone (`Etc/GMT-8` is eight hours east); their Web names the real one the next time they open the
-- Overview. They are due at once.
INSERT INTO data.page_briefing_readers (space_id, user_id, time_zone, opened_at, due_at)
SELECT DISTINCT ON (b.space_id, b.reader_user_id) b.space_id, b.reader_user_id,
  CASE WHEN h.hour = 0 THEN 'UTC' WHEN h.hour > 12 THEN 'Etc/GMT-' || (24 - h.hour) ELSE 'Etc/GMT+' || h.hour END,
  b.updated_at, now()
FROM data.page_briefings b
CROSS JOIN LATERAL (SELECT extract(hour FROM b.stretch_from AT TIME ZONE 'UTC')::int AS hour) h
WHERE b.stretch_to - b.stretch_from = interval '24 hours'
  AND date_trunc('hour', b.stretch_from) = b.stretch_from
ORDER BY b.space_id, b.reader_user_id, b.updated_at DESC;
