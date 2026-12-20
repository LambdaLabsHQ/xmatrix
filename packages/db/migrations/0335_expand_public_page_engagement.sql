-- Expand-only control-plane tables for interactive public page/flow engagement:
-- helpful/insightful reactions, poll votes, and reader Q&A comments.
-- Keyed by immutable `(kind, public_id)` with privacy-preserving SHA-256 `viewer_hash`
-- (never stores raw IP addresses) and strictly gated by live publication checks at the Hub.

SET LOCAL lock_timeout = '5s';

CREATE TABLE control.public_page_reactions (
  kind TEXT NOT NULL CHECK (kind IN ('page', 'channel')),
  public_id TEXT NOT NULL CHECK (public_id ~ '^[a-z0-9]{12}$'),
  reaction TEXT NOT NULL CHECK (reaction IN ('helpful', 'insightful')),
  viewer_hash TEXT NOT NULL CHECK (viewer_hash ~ '^[a-f0-9]{16,64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (kind, public_id, reaction, viewer_hash)
);

CREATE TABLE control.public_page_poll_votes (
  kind TEXT NOT NULL CHECK (kind IN ('page', 'channel')),
  public_id TEXT NOT NULL CHECK (public_id ~ '^[a-z0-9]{12}$'),
  poll_id TEXT NOT NULL CHECK (poll_id ~ '^[a-z0-9_-]{1,48}$'),
  viewer_hash TEXT NOT NULL CHECK (viewer_hash ~ '^[a-f0-9]{16,64}$'),
  option_index SMALLINT NOT NULL CHECK (option_index BETWEEN 0 AND 7),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (kind, public_id, poll_id, viewer_hash)
);

CREATE TABLE control.public_page_comments (
  comment_id TEXT PRIMARY KEY CHECK (length(comment_id) BETWEEN 8 AND 64),
  kind TEXT NOT NULL CHECK (kind IN ('page', 'channel')),
  public_id TEXT NOT NULL CHECK (public_id ~ '^[a-z0-9]{12}$'),
  author_name TEXT NOT NULL CHECK (length(author_name) BETWEEN 1 AND 60),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2400),
  viewer_hash TEXT NOT NULL CHECK (viewer_hash ~ '^[a-f0-9]{16,64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  deleted_at TIMESTAMPTZ
);
