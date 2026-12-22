-- Apply after the Taskloom accounts and tasks schema.
BEGIN;
SET LOCAL search_path TO scm_tasklom;
CREATE TABLE IF NOT EXISTS conversation_preferences (
        user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
        run_id text NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
        category varchar(60) NOT NULL DEFAULT '',
        favorite boolean NOT NULL DEFAULT false,
        PRIMARY KEY (user_id, run_id)
    );
CREATE INDEX IF NOT EXISTS conversation_preferences_run ON conversation_preferences(run_id);
COMMIT;
