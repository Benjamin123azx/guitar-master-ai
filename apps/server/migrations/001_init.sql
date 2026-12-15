-- Guitar Master AI: grundschema. Alla tider i UTC (timestamptz).
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         text NOT NULL UNIQUE CHECK (position('@' in email) > 1),
  display_name  text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 40),
  password_hash text NOT NULL,
  settings      jsonb NOT NULL DEFAULT '{}'::jsonb,   -- tema, A4-frekvens, vänsterhänt, standardstämning
  show_on_leaderboard boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE custom_tunings (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL,
  notes      smallint[] NOT NULL CHECK (array_length(notes, 1) BETWEEN 4 AND 8),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

-- Ett övningspass: vad, hur länge, i vilket tempo och med vilket resultat.
CREATE TABLE practice_sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  module      text NOT NULL,          -- tuner, chords, scales, technique, coach, solo, mayer, fretboard, backing
  exercise_id text,
  started_at  timestamptz NOT NULL DEFAULT now(),
  minutes     numeric(6,2) NOT NULL CHECK (minutes >= 0 AND minutes <= 600),
  bpm         smallint CHECK (bpm BETWEEN 20 AND 400),
  score       numeric(5,2) CHECK (score BETWEEN 0 AND 100),
  notes       text,
  xp          integer NOT NULL DEFAULT 0
);
CREATE INDEX practice_sessions_user_time ON practice_sessions (user_id, started_at DESC);

-- Mätvärden per pass för diagrammen (precision, timing, teknik, bending, vibrato ...).
CREATE TABLE skill_metrics (
  id          bigserial PRIMARY KEY,
  session_id  uuid NOT NULL REFERENCES practice_sessions(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  metric      text NOT NULL CHECK (metric IN ('precision','timing','technique','bending','vibrato','dynamics','clean','muting')),
  value       numeric(6,2) NOT NULL CHECK (value BETWEEN 0 AND 100),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX skill_metrics_user_metric ON skill_metrics (user_id, metric, recorded_at);

-- Tempo per övning (automatisk BPM-progression).
CREATE TABLE exercise_progress (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id text NOT NULL,
  current_bpm smallint NOT NULL,
  best_bpm    smallint NOT NULL,
  clean_runs  smallint NOT NULL DEFAULT 0,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, exercise_id)
);

CREATE TABLE goals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  period      text NOT NULL CHECK (period IN ('daily','weekly','monthly')),
  kind        text NOT NULL CHECK (kind IN ('minutes','sessions','bpm','score')),
  target      numeric(7,2) NOT NULL CHECK (target > 0),
  exercise_id text,
  active      boolean NOT NULL DEFAULT true,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE xp_events (
  id         bigserial PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount     integer NOT NULL,
  reason     text NOT NULL,
  session_id uuid REFERENCES practice_sessions(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX xp_events_user_time ON xp_events (user_id, created_at);

CREATE TABLE achievements_unlocked (
  user_id        uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  achievement_id text NOT NULL,
  unlocked_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_id)
);

-- Låtar som användaren själv importerat (MIDI, text-tab, Guitar Pro, transkribering). Privata.
CREATE TABLE songs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title       text NOT NULL,
  source_type text NOT NULL CHECK (source_type IN ('midi','tab','guitarpro','transcription','recording')),
  bpm         numeric(6,2),
  tuning      smallint[] NOT NULL DEFAULT '{40,45,50,55,59,64}',
  notes       jsonb NOT NULL,   -- [{start,end,midi,string?,fret?,bend?,vibrato?,velocity?,bar?}]
  is_reference boolean NOT NULL DEFAULT false,  -- referens för Mayer Accuracy Score
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX songs_user ON songs (user_id, created_at DESC);

-- Ett bedömt framförande mot en referens.
CREATE TABLE performances (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  song_id     uuid REFERENCES songs(id) ON DELETE SET NULL,
  from_bar    smallint, to_bar smallint,
  speed       numeric(4,2) NOT NULL DEFAULT 1 CHECK (speed > 0 AND speed <= 2),
  total       numeric(5,2) NOT NULL CHECK (total BETWEEN 0 AND 100),
  parts       jsonb NOT NULL,  -- {pitch,timing,vibrato,bending,dynamics,phrasing}
  level       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX performances_user_song ON performances (user_id, song_id, created_at DESC);

-- Topplista: XP senaste 7 dagarna för den som valt att synas.
CREATE VIEW weekly_leaderboard AS
  SELECT u.id AS user_id, u.display_name, COALESCE(SUM(x.amount), 0)::int AS xp
  FROM users u LEFT JOIN xp_events x ON x.user_id = u.id AND x.created_at > now() - interval '7 days'
  WHERE u.show_on_leaderboard
  GROUP BY u.id, u.display_name;
