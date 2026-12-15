-- Etapp 2: synk åt båda hållen mellan enheter.
-- Varje ändring får ett stigande nummer (sync_seq). En enhet frågar "allt efter nummer N" och får det den missat.
-- Konflikter: senaste ändring vinner per id (updated_at).
CREATE SEQUENCE sync_seq;

ALTER TABLE practice_sessions
  ADD COLUMN metrics    jsonb,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN sync_seq   bigint;
UPDATE practice_sessions s SET
  metrics = (SELECT jsonb_object_agg(metric, value) FROM skill_metrics m WHERE m.session_id = s.id),
  updated_at = s.started_at,
  sync_seq = nextval('sync_seq');
ALTER TABLE practice_sessions ALTER COLUMN sync_seq SET DEFAULT nextval('sync_seq'), ALTER COLUMN sync_seq SET NOT NULL;
CREATE INDEX practice_sessions_sync ON practice_sessions (user_id, sync_seq);

-- Allt annat som synkas: låtar, spelningar, mål, tempo per övning, avbockade övningar, inställningar, gehörsresultat.
CREATE TABLE sync_records (
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       text NOT NULL CHECK (kind IN ('song','perf','goal','bpm','done','settings','ear')),
  id         text NOT NULL CHECK (length(id) BETWEEN 1 AND 120),
  data       jsonb,
  deleted    boolean NOT NULL DEFAULT false,   -- borttagen på någon enhet (gravsten, så att andra enheter också tar bort den)
  updated_at timestamptz NOT NULL,
  sync_seq   bigint NOT NULL DEFAULT nextval('sync_seq'),
  PRIMARY KEY (user_id, kind, id)
);
CREATE INDEX sync_records_seq ON sync_records (user_id, sync_seq);
