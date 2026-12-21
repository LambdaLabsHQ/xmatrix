-- Keep CRDT identity in the same ownership, placement and deletion boundary as
-- the document. NULL is a pre-upgrade head. No eager rewrite of old documents.
SET LOCAL lock_timeout = '5s';
ALTER TABLE data.channel_document_blocks ADD COLUMN crdt_state BYTEA;
ALTER TABLE data.pages ADD COLUMN crdt_state BYTEA;
