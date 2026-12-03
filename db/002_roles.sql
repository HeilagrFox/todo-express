-- Роли приложения и проверяющего: только CRUD над учебной таблицей tasks, без административных прав.
-- Применять от имени владельца БД после 001_tasks.sql. Пароли задавать отдельно и не хранить в репозитории:
--   psql -d todo -c "ALTER ROLE todo_app PASSWORD '…'; ALTER ROLE todo_reviewer PASSWORD '…';"
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'todo_app') THEN
    CREATE ROLE todo_app LOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'todo_reviewer') THEN
    CREATE ROLE todo_reviewer LOGIN;
  END IF;
END
$$;

REVOKE ALL ON DATABASE todo FROM PUBLIC;
GRANT CONNECT ON DATABASE todo TO todo_app, todo_reviewer;
GRANT USAGE ON SCHEMA public TO todo_app, todo_reviewer;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tasks TO todo_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.tasks TO todo_reviewer;
