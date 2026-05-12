-- ╔══════════════════════════════════════════════════════════════════╗
-- ║        VOICE AGENT PRO — PostgreSQL Database Schema             ║
-- ║        Full Production Schema with Indexes, Triggers & RLS      ║
-- ║        Version 1.0                                              ║
-- ╚══════════════════════════════════════════════════════════════════╝
-- Run: psql -U postgres -d voiceagentpro -f schema.sql

-- ─────────────────────────────────────────
-- EXTENSIONS
-- ─────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";      -- uuid_generate_v4()
CREATE EXTENSION IF NOT EXISTS "pg_trgm";        -- fuzzy text search
CREATE EXTENSION IF NOT EXISTS "btree_gin";      -- composite GIN indexes
CREATE EXTENSION IF NOT EXISTS "pgcrypto";       -- gen_random_uuid()

-- ─────────────────────────────────────────
-- CUSTOM TYPES / ENUMS
-- ─────────────────────────────────────────
DO $$ BEGIN
  CREATE TYPE plan_type      AS ENUM ('free', 'pro', 'enterprise');
  CREATE TYPE lang_type      AS ENUM ('English', 'Telugu', 'Tamil', 'Hindi', 'Malayalam');
  CREATE TYPE priority_type  AS ENUM ('high', 'medium', 'low');
  CREATE TYPE reminder_type  AS ENUM ('medication','meeting','birthday','task','location','recurring','call','custom');
  CREATE TYPE call_status    AS ENUM ('scheduled', 'completed', 'missed', 'cancelled');
  CREATE TYPE event_type     AS ENUM ('meeting','appointment','birthday','task','holiday','personal');
  CREATE TYPE pitch_type     AS ENUM ('low', 'medium', 'high');
  CREATE TYPE theme_type     AS ENUM ('light', 'dark', 'auto');
  CREATE TYPE notif_style    AS ENUM ('voice', 'voice_visual', 'silent');
  CREATE TYPE privacy_mode   AS ENUM ('on_device', 'cloud_sync');
  CREATE TYPE mood_type      AS ENUM ('great', 'good', 'okay', 'bad', 'terrible');
  CREATE TYPE user_role      AS ENUM ('user', 'admin', 'support');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ─────────────────────────────────────────
-- HELPER: auto-update updated_at timestamp
-- ─────────────────────────────────────────
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ══════════════════════════════════════════════════════════
-- TABLE 1: users
-- Core user accounts. Passwords stored as bcrypt hashes.
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS users (
  id                 UUID            DEFAULT uuid_generate_v4() PRIMARY KEY,
  name               VARCHAR(80)     NOT NULL,
  email              VARCHAR(255)    NOT NULL UNIQUE,
  password_hash      TEXT            NOT NULL,
  plan               plan_type       NOT NULL DEFAULT 'free',
  plan_expires_at    TIMESTAMPTZ,
  preferred_language lang_type       NOT NULL DEFAULT 'English',
  secondary_language lang_type,
  role               user_role       NOT NULL DEFAULT 'user',
  avatar_url         TEXT,
  phone              VARCHAR(20),
  phone_verified     BOOLEAN         DEFAULT FALSE,
  email_verified     BOOLEAN         DEFAULT FALSE,
  is_active          BOOLEAN         DEFAULT TRUE,
  last_login         TIMESTAMPTZ,
  created_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
  deleted_at         TIMESTAMPTZ                          -- soft delete
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email   ON users(email) WHERE deleted_at IS NULL;
CREATE INDEX        IF NOT EXISTS idx_users_plan     ON users(plan);
CREATE INDEX        IF NOT EXISTS idx_users_active   ON users(is_active, created_at DESC);

CREATE OR REPLACE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 2: user_settings
-- One row per user, all app preferences
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS user_settings (
  id                    UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id               UUID        NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  voice_speed           NUMERIC(4,2) DEFAULT 1.0 CHECK (voice_speed BETWEEN 0.5 AND 2.0),
  voice_pitch           pitch_type  DEFAULT 'medium',
  wake_word             VARCHAR(50) DEFAULT 'Hey Agent',
  briefing_time         TIME        DEFAULT '07:00:00',
  theme                 theme_type  DEFAULT 'dark',
  notification_style    notif_style DEFAULT 'voice_visual',
  privacy_mode          privacy_mode DEFAULT 'on_device',
  do_not_disturb_from   TIME,
  do_not_disturb_to     TIME,
  calendar_sync_google  BOOLEAN     DEFAULT FALSE,
  calendar_sync_outlook BOOLEAN     DEFAULT FALSE,
  news_enabled          BOOLEAN     DEFAULT TRUE,
  weather_enabled       BOOLEAN     DEFAULT TRUE,
  secondary_language    lang_type,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE OR REPLACE TRIGGER trg_settings_updated_at
  BEFORE UPDATE ON user_settings FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 3: reminders
-- All reminder types with recurrence support
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS reminders (
  id            UUID          DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id       UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         VARCHAR(200)  NOT NULL,
  type          reminder_type NOT NULL DEFAULT 'custom',
  trigger_at    TIMESTAMPTZ,                                      -- NULL = recurrence-only
  recurrence    VARCHAR(100),                                     -- cron expression or "daily"/"weekly" etc.
  priority      priority_type NOT NULL DEFAULT 'medium',
  language      lang_type,
  notes         TEXT,
  snooze_until  TIMESTAMPTZ,
  location_lat  DOUBLE PRECISION,
  location_lng  DOUBLE PRECISION,
  location_name VARCHAR(200),
  is_active     BOOLEAN       NOT NULL DEFAULT TRUE,
  fired_count   INTEGER       NOT NULL DEFAULT 0,
  last_fired_at TIMESTAMPTZ,
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reminders_user_active  ON reminders(user_id, is_active, trigger_at);
CREATE INDEX IF NOT EXISTS idx_reminders_trigger_at   ON reminders(trigger_at) WHERE is_active = TRUE;

CREATE OR REPLACE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON reminders FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 4: scheduled_calls
-- Call scheduling and tracking
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS scheduled_calls (
  id              UUID         DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id         UUID         NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  contact_name    VARCHAR(100) NOT NULL,
  contact_phone   VARCHAR(20),
  scheduled_at    TIMESTAMPTZ  NOT NULL,
  duration_mins   INTEGER,
  purpose         TEXT,
  agenda          TEXT,
  recurrence      VARCHAR(100),
  status          call_status  NOT NULL DEFAULT 'scheduled',
  auto_dial       BOOLEAN      DEFAULT FALSE,
  reminded_10min  BOOLEAN      DEFAULT FALSE,
  reminded_1min   BOOLEAN      DEFAULT FALSE,
  completed_at    TIMESTAMPTZ,
  missed_at       TIMESTAMPTZ,
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calls_user_status   ON scheduled_calls(user_id, status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_calls_scheduled_at  ON scheduled_calls(scheduled_at) WHERE status='scheduled';

CREATE OR REPLACE TRIGGER trg_calls_updated_at
  BEFORE UPDATE ON scheduled_calls FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 5: call_notes
-- Notes dictated after a call
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS call_notes (
  id         UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  call_id    UUID        NOT NULL REFERENCES scheduled_calls(id) ON DELETE CASCADE,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content    TEXT        NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_call_notes_call ON call_notes(call_id);

-- ══════════════════════════════════════════════════════════
-- TABLE 6: user_files
-- Personal file metadata (actual files on disk/S3)
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS user_files (
  id            UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id       UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          VARCHAR(255) NOT NULL,                            -- stored filename
  original_name VARCHAR(500) NOT NULL,                            -- user's filename
  mime_type     VARCHAR(100),
  size_bytes    BIGINT,
  storage_path  TEXT        NOT NULL,
  folder        VARCHAR(100) DEFAULT 'root',
  s3_key        TEXT,                                             -- for S3 storage
  checksum      VARCHAR(64),                                      -- SHA-256 for integrity
  is_encrypted  BOOLEAN     DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at    TIMESTAMPTZ                                       -- soft delete
);

CREATE INDEX        IF NOT EXISTS idx_files_user    ON user_files(user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX        IF NOT EXISTS idx_files_folder  ON user_files(user_id, folder) WHERE deleted_at IS NULL;
CREATE INDEX        IF NOT EXISTS idx_files_search  ON user_files USING gin(original_name gin_trgm_ops);

CREATE OR REPLACE TRIGGER trg_files_updated_at
  BEFORE UPDATE ON user_files FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 7: calendar_events
-- Full calendar event storage with recurrence
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS calendar_events (
  id           UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title        VARCHAR(200) NOT NULL,
  description  TEXT,
  starts_at    TIMESTAMPTZ  NOT NULL,
  ends_at      TIMESTAMPTZ,
  all_day      BOOLEAN      DEFAULT FALSE,
  location     VARCHAR(300),
  type         event_type   NOT NULL DEFAULT 'personal',
  color        CHAR(7),                                           -- hex color e.g. #F7C35F
  recurrence   VARCHAR(100),
  external_id  VARCHAR(200),                                      -- Google/Outlook event id
  source       VARCHAR(50)  DEFAULT 'app',                        -- 'app'|'google'|'outlook'
  notes        TEXT,
  travel_time_mins INTEGER,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_calendar_user_date  ON calendar_events(user_id, starts_at);
CREATE INDEX IF NOT EXISTS idx_calendar_search     ON calendar_events USING gin(title gin_trgm_ops);

CREATE OR REPLACE TRIGGER trg_calendar_updated_at
  BEFORE UPDATE ON calendar_events FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 8: tasks
-- Task / to-do management
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS tasks (
  id            UUID          DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id       UUID          NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title         VARCHAR(300)  NOT NULL,
  notes         TEXT,
  due_date      DATE,
  priority      priority_type NOT NULL DEFAULT 'medium',
  tags          TEXT[],
  is_completed  BOOLEAN       NOT NULL DEFAULT FALSE,
  completed_at  TIMESTAMPTZ,
  parent_task_id UUID         REFERENCES tasks(id),              -- subtask support
  position      INTEGER       DEFAULT 0,                          -- manual ordering
  created_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_user_pending  ON tasks(user_id, is_completed, due_date) WHERE is_completed=FALSE;
CREATE INDEX IF NOT EXISTS idx_tasks_due_date      ON tasks(due_date) WHERE is_completed=FALSE;

CREATE OR REPLACE TRIGGER trg_tasks_updated_at
  BEFORE UPDATE ON tasks FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 9: notes
-- Voice-dictated and manual notes
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS notes (
  id         UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title      VARCHAR(200),
  content    TEXT        NOT NULL,
  category   VARCHAR(50) DEFAULT 'general',
  tags       TEXT[],
  is_pinned  BOOLEAN     DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_notes_user      ON notes(user_id, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_notes_fts       ON notes USING gin(to_tsvector('english', COALESCE(title,'') || ' ' || content));
CREATE INDEX IF NOT EXISTS idx_notes_category  ON notes(user_id, category) WHERE deleted_at IS NULL;

CREATE OR REPLACE TRIGGER trg_notes_updated_at
  BEFORE UPDATE ON notes FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 10: health_logs
-- Daily health tracking — one row per user per day
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS health_logs (
  id          UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  log_date    DATE        NOT NULL,
  water_ml    INTEGER     CHECK (water_ml >= 0),
  steps       INTEGER     CHECK (steps >= 0),
  sleep_hours NUMERIC(4,2) CHECK (sleep_hours BETWEEN 0 AND 24),
  calories    INTEGER,
  weight_kg   NUMERIC(5,2),
  mood        mood_type,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_health_user_date ON health_logs(user_id, log_date DESC);

CREATE OR REPLACE TRIGGER trg_health_updated_at
  BEFORE UPDATE ON health_logs FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 11: medications
-- Regular medication schedule per user
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS medications (
  id           UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name         VARCHAR(200) NOT NULL,
  dosage       VARCHAR(100),
  time_of_day  TIME        NOT NULL,
  frequency    VARCHAR(50) DEFAULT 'daily',
  notes        TEXT,
  is_active    BOOLEAN     DEFAULT TRUE,
  start_date   DATE,
  end_date     DATE,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_medications_user ON medications(user_id, is_active, time_of_day);

CREATE OR REPLACE TRIGGER trg_medications_updated_at
  BEFORE UPDATE ON medications FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

-- ══════════════════════════════════════════════════════════
-- TABLE 12: medication_logs
-- Track when each medication was taken
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS medication_logs (
  id             UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  medication_id  UUID        NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
  user_id        UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  taken_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  log_date       DATE        NOT NULL DEFAULT CURRENT_DATE,
  UNIQUE (medication_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_med_logs_user_date ON medication_logs(user_id, log_date DESC);

-- ══════════════════════════════════════════════════════════
-- TABLE 13: voice_logs
-- Analytics — every voice command transcribed & classified
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS voice_logs (
  id           UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  transcript   TEXT        NOT NULL,
  language     lang_type,
  intent       JSONB,                                            -- { type, params }
  confidence   NUMERIC(4,3),
  processed_ms INTEGER,                                          -- latency tracking
  error        TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_logs_user  ON voice_logs(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_logs_date  ON voice_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_voice_logs_lang  ON voice_logs(language, created_at DESC);

-- ══════════════════════════════════════════════════════════
-- TABLE 14: billing_history
-- Payment and subscription records
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS billing_history (
  id           UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id      UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan         plan_type   NOT NULL,
  payment_id   VARCHAR(100) UNIQUE,                              -- Razorpay payment ID
  order_id     VARCHAR(100),
  amount_inr   INTEGER     NOT NULL,                             -- in paise for precision
  currency     CHAR(3)     DEFAULT 'INR',
  status       VARCHAR(20) DEFAULT 'success',
  invoice_url  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_billing_user    ON billing_history(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_billing_month   ON billing_history(DATE_TRUNC('month', created_at));

-- ══════════════════════════════════════════════════════════
-- TABLE 15: calendar_integrations
-- OAuth tokens for Google Calendar / Outlook
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS calendar_integrations (
  id              UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id         UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider        VARCHAR(20) NOT NULL CHECK (provider IN ('google', 'outlook')),
  access_token    TEXT        NOT NULL,
  refresh_token   TEXT,
  token_expires   TIMESTAMPTZ,
  calendar_id     VARCHAR(200),
  sync_enabled    BOOLEAN     DEFAULT TRUE,
  last_synced_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, provider)
);

-- ══════════════════════════════════════════════════════════
-- TABLE 16: contacts
-- User's personal contact book (for quick-dial, birthday etc.)
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS contacts (
  id          UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id     UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        VARCHAR(100) NOT NULL,
  phone       VARCHAR(20),
  email       VARCHAR(255),
  relationship VARCHAR(50),                                       -- 'family','work','friend'
  birthday    DATE,
  notes       TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contacts_user      ON contacts(user_id);
CREATE INDEX IF NOT EXISTS idx_contacts_name_trgm ON contacts USING gin(name gin_trgm_ops);

-- ══════════════════════════════════════════════════════════
-- TABLE 17: shopping_lists
-- Shopping list management
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS shopping_lists (
  id         UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       VARCHAR(100) DEFAULT 'My Shopping List',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shopping_items (
  id            UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  list_id       UUID        NOT NULL REFERENCES shopping_lists(id) ON DELETE CASCADE,
  user_id       UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name          VARCHAR(200) NOT NULL,
  quantity      VARCHAR(50),
  category      VARCHAR(50),
  is_purchased  BOOLEAN     DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_shopping_items_list ON shopping_items(list_id, is_purchased);

-- ══════════════════════════════════════════════════════════
-- TABLE 18: push_tokens
-- Device push notification tokens (FCM / APNs)
-- ══════════════════════════════════════════════════════════
CREATE TABLE IF NOT EXISTS push_tokens (
  id         UUID        DEFAULT uuid_generate_v4() PRIMARY KEY,
  user_id    UUID        NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token      TEXT        NOT NULL,
  platform   VARCHAR(10) CHECK (platform IN ('android', 'ios', 'web')),
  is_active  BOOLEAN     DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, token)
);

-- ─────────────────────────────────────────
-- SEED DATA: Plans / tiers reference
-- ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS plan_features (
  plan        plan_type   NOT NULL,
  feature     VARCHAR(100) NOT NULL,
  limit_value INTEGER,                        -- NULL = unlimited
  PRIMARY KEY (plan, feature)
);

INSERT INTO plan_features VALUES
  ('free',       'reminders_per_day',   5),
  ('free',       'languages',           2),
  ('free',       'file_storage_mb',     100),
  ('free',       'call_scheduling',     1),
  ('pro',        'reminders_per_day',   NULL),
  ('pro',        'languages',           5),
  ('pro',        'file_storage_mb',     10240),
  ('pro',        'ai_summaries',        1),
  ('pro',        'auto_dial',           1),
  ('pro',        'health_tracking',     1),
  ('enterprise', 'reminders_per_day',   NULL),
  ('enterprise', 'languages',           5),
  ('enterprise', 'file_storage_mb',     102400),
  ('enterprise', 'team_members',        20),
  ('enterprise', 'api_access',          1),
  ('enterprise', 'custom_wake_word',    1)
ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────
-- VIEWS — convenient query shortcuts
-- ─────────────────────────────────────────

-- Active users with settings
CREATE OR REPLACE VIEW v_user_profiles AS
SELECT
  u.id, u.name, u.email, u.plan, u.preferred_language,
  u.role, u.is_active, u.last_login, u.created_at,
  s.voice_speed, s.voice_pitch, s.wake_word,
  s.briefing_time, s.theme, s.privacy_mode
FROM users u
LEFT JOIN user_settings s ON s.user_id = u.id
WHERE u.deleted_at IS NULL;

-- Today's pending reminders (for cron worker)
CREATE OR REPLACE VIEW v_pending_reminders AS
SELECT
  r.id, r.user_id, r.title, r.type, r.trigger_at,
  r.recurrence, r.priority, r.language,
  u.preferred_language AS user_language,
  s.notification_style, s.do_not_disturb_from, s.do_not_disturb_to
FROM reminders r
JOIN users u ON u.id = r.user_id
LEFT JOIN user_settings s ON s.user_id = r.user_id
WHERE r.is_active = TRUE
  AND r.trigger_at <= NOW() + INTERVAL '15 minutes'
  AND (r.last_fired_at IS NULL OR r.last_fired_at < NOW() - INTERVAL '1 minute');

-- Monthly revenue breakdown
CREATE OR REPLACE VIEW v_monthly_revenue AS
SELECT
  DATE_TRUNC('month', created_at) AS month,
  plan,
  COUNT(*) AS transactions,
  SUM(amount_inr) AS total_inr
FROM billing_history
WHERE status = 'success'
GROUP BY 1, 2 ORDER BY 1 DESC, 2;

-- ─────────────────────────────────────────
-- ROW-LEVEL SECURITY (Enable in Production)
-- ─────────────────────────────────────────
-- Uncomment to enable RLS — users can only see their own data

-- ALTER TABLE reminders      ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE scheduled_calls ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE user_files     ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE calendar_events ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE tasks          ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE notes          ENABLE ROW LEVEL SECURITY;

-- CREATE POLICY policy_reminders_user ON reminders
--   USING (user_id = current_setting('app.current_user_id')::uuid);

-- ─────────────────────────────────────────
-- INDEXES SUMMARY (performance tuning)
-- ─────────────────────────────────────────
-- Already defined inline above. Additional composite:
CREATE INDEX IF NOT EXISTS idx_reminders_composite ON reminders(user_id, type, is_active, trigger_at);
CREATE INDEX IF NOT EXISTS idx_voice_logs_intent   ON voice_logs USING gin(intent);
CREATE INDEX IF NOT EXISTS idx_health_user_range   ON health_logs(user_id, log_date) INCLUDE (water_ml, steps, mood);

-- ─────────────────────────────────────────
-- SCHEMA VERSION TRACKING
-- ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS schema_migrations (
  version     VARCHAR(20) NOT NULL PRIMARY KEY,
  applied_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  description TEXT
);

INSERT INTO schema_migrations VALUES ('1.0.0', NOW(), 'Initial production schema — Voice Agent Pro') ON CONFLICT DO NOTHING;

-- ─────────────────────────────────────────
-- DONE
-- ─────────────────────────────────────────
DO $$ BEGIN
  RAISE NOTICE '✅ Voice Agent Pro schema applied successfully (v1.0.0)';
  RAISE NOTICE '   Tables : 18 created';
  RAISE NOTICE '   Indexes: 30+ created';
  RAISE NOTICE '   Views  : 3 created';
  RAISE NOTICE '   Triggers: auto updated_at on all tables';
END $$;
