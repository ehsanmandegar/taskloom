-- Transactional smoke test for the Taskloom schema.
-- Ends with ROLLBACK, so no test rows are kept.
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/test_taskloom_schema.sql

BEGIN;

SET LOCAL search_path TO scm_tasklom;
SET LOCAL client_encoding TO 'UTF8';

INSERT INTO projects (id, name, description, payload)
VALUES ('__schema_test__', 'Schema test project', 'temporary', '{"probe": true}'::jsonb);

INSERT INTO tasks (id, task_id, project_path, branch, role, status, step, created_at, updated_at)
VALUES ('__schema_test_task__', 'T-1', '/tmp/demo', 'tasks/t-1', 'analyst', 'queued', 'Queued',
        now() - interval '1 day', now() - interval '1 day');

INSERT INTO sdlc_tasks (id, project_id, base_task_id, title, sdlc_status, current_stage)
VALUES ('__schema_test_sdlc__', '__schema_test__', '__schema_test_task__', 'Schema test task', 'created', 'analysis');

SELECT p.id AS project_id, t.id AS task_id, t.role, s.id AS sdlc_task_id, s.current_stage
FROM projects p
JOIN sdlc_tasks s ON s.project_id = p.id
JOIN tasks t ON t.id = s.base_task_id
WHERE p.id = '__schema_test__';

UPDATE tasks SET step = 'Updated' WHERE id = '__schema_test_task__';

SELECT step, updated_at > created_at AS updated_at_touched
FROM tasks WHERE id = '__schema_test_task__';

DO $test$
BEGIN
    BEGIN
        INSERT INTO tasks (id, task_id, project_path, branch, role, status, step)
        VALUES ('__bad_fk__', 'T-bad', '/tmp', 'b', 'ghost-role', 'queued', 'x');
        RAISE EXCEPTION 'FK check failed: unknown role was accepted';
    EXCEPTION WHEN foreign_key_violation THEN
        RAISE NOTICE 'OK: unknown role rejected by foreign key';
    END;
END
$test$;

SELECT count(*) AS temporary_rows FROM projects WHERE id = '__schema_test__';

ROLLBACK;
