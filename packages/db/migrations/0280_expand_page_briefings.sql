-- The Overview's briefing (docs/design/pages-overview.md §2): what changed in a Space over a stretch of
-- time, written for whoever runs it, from the changes themselves, whenever it is asked for.
--
-- page_briefings: one briefing. `source_hash` names what it was written from: the stretches of revisions,
--   on the pages one reader may read, that fall in one stretch of time. `source_json` lists those pages,
--   and `body_json` is what was written. `reader_user_id` and the stretch are whom it was first written
--   for and of when: while a stretch that moved on is written again, that reader is shown their last one.
--   `attempts` counts the times it was begun without being written, so a writer that keeps failing is not
--   begun again on every asking.

-- Fail fast instead of queueing Runtime traffic behind this transaction.
SET LOCAL lock_timeout = '5s';

CREATE TABLE data.page_briefings (
  space_id TEXT NOT NULL CHECK (length(space_id) BETWEEN 1 AND 300),
  source_hash TEXT NOT NULL CHECK (source_hash ~ '^[0-9a-f]{64}$'),
  state TEXT NOT NULL CHECK (state IN ('running', 'done', 'failed')),
  reader_user_id TEXT NOT NULL CHECK (length(reader_user_id) BETWEEN 1 AND 300),
  stretch_from TIMESTAMPTZ NOT NULL,
  stretch_to TIMESTAMPTZ NOT NULL,
  source_json JSONB NOT NULL,
  body_json JSONB,
  attempts INTEGER NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (space_id, source_hash),
  CHECK ((state = 'done') = (body_json IS NOT NULL)),
  CHECK (stretch_from < stretch_to)
);

CREATE INDEX page_briefings_reader_stretch_idx
  ON data.page_briefings (space_id, reader_user_id, stretch_from, stretch_to, updated_at DESC);
