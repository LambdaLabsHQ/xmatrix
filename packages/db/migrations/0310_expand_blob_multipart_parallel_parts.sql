-- Parallel out-of-order multipart uploads record each part's verified
-- (etag, inState, outState) keyed by 1-based part number so concurrent
-- Hub Worker requests stream parts to R2 in parallel and completeMultipart
-- proves the full SHA-256 induction chain before publishing the object.
SET LOCAL lock_timeout = '5s';
ALTER TABLE data.blob_upload_intents
  ADD COLUMN IF NOT EXISTS multipart_parts JSONB
  CHECK (multipart_parts IS NULL OR jsonb_typeof(multipart_parts) = 'object');
