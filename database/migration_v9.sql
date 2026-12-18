BEGIN;

DO $$
DECLARE
    role_check RECORD;
    unsupported_count BIGINT;
BEGIN
    SELECT COUNT(*) INTO unsupported_count
    FROM users
    WHERE role NOT IN ('admin', 'agent');

    IF unsupported_count > 0 THEN
        RAISE NOTICE 'Found % existing users with unsupported roles; rows are preserved. Assign admin or agent explicitly before updating those accounts.',
            unsupported_count;
    END IF;

    FOR role_check IN
        SELECT conname
        FROM pg_constraint
        WHERE conrelid = 'users'::regclass
          AND contype = 'c'
          AND pg_get_constraintdef(oid) ILIKE '%role%'
    LOOP
        EXECUTE format('ALTER TABLE users DROP CONSTRAINT %I', role_check.conname);
    END LOOP;
END
$$;

ALTER TABLE users ALTER COLUMN role SET DEFAULT 'agent';
ALTER TABLE users
    ADD CONSTRAINT users_role_supported_check
    CHECK (role IN ('admin', 'agent')) NOT VALID;

COMMIT;
