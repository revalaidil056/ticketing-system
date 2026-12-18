CREATE INDEX IF NOT EXISTS idx_ticket_comments_public_latest
  ON ticket_comments (ticket_id, created_at DESC, id DESC)
  WHERE is_internal = false;
