BEGIN;

ALTER TABLE ticket_comments ALTER COLUMN author_id DROP NOT NULL;
ALTER TABLE ticket_comments DROP CONSTRAINT IF EXISTS ticket_comments_author_id_fkey;
ALTER TABLE ticket_comments ADD CONSTRAINT ticket_comments_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE ticket_comments ADD COLUMN IF NOT EXISTS author_type VARCHAR(20) NOT NULL DEFAULT 'staff';
ALTER TABLE ticket_comments DROP CONSTRAINT IF EXISTS ticket_comments_author_type_check;
ALTER TABLE ticket_comments ADD CONSTRAINT ticket_comments_author_type_check
    CHECK (author_type IN ('staff', 'reporter'));

ALTER TABLE ticket_comments ADD COLUMN IF NOT EXISTS author_name VARCHAR(255);

COMMIT;
