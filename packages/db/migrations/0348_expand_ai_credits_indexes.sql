-- xmatrix:online-indexes
-- Online indexes for Space AI credit reservations and AI credit pack purchases.
CREATE INDEX CONCURRENTLY space_ai_credit_reservations_space_status_idx
  ON data.space_ai_credit_reservations (space_id, status, created_at DESC);
CREATE INDEX CONCURRENTLY space_ai_credit_pack_purchases_space_idx
  ON data.space_ai_credit_pack_purchases (space_id, status, expires_at);
