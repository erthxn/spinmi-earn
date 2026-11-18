-- SpinMi Earn Postgres schema
CREATE SEQUENCE IF NOT EXISTS payout_ref_seq AS BIGINT START WITH 1 MINVALUE 1 NO CYCLE;

CREATE TABLE IF NOT EXISTS registrations (
  telegram_id BIGINT PRIMARY KEY,
  full_name TEXT NOT NULL,
  username TEXT NOT NULL DEFAULT '',
  is_premium BOOLEAN NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'rejected')),
  acknowledged_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  decided_by BIGINT,
  ton_input TEXT NOT NULL DEFAULT '',
  ton_address TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS admin_actions (
  id BIGSERIAL PRIMARY KEY,
  admin_id BIGINT NOT NULL,
  action TEXT NOT NULL,
  telegram_id BIGINT,
  payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payouts (
  id BIGSERIAL PRIMARY KEY,
  ref TEXT NOT NULL UNIQUE,
  telegram_id BIGINT NOT NULL REFERENCES registrations (telegram_id),
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'paid', 'declined')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  decided_at TIMESTAMPTZ,
  decided_by BIGINT
);

CREATE INDEX IF NOT EXISTS payouts_telegram_id_idx ON payouts (telegram_id);
CREATE INDEX IF NOT EXISTS payouts_status_idx ON payouts (status);
CREATE INDEX IF NOT EXISTS payouts_ref_idx ON payouts (ref);

ALTER TABLE registrations ADD COLUMN IF NOT EXISTS ton_input TEXT NOT NULL DEFAULT '';
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS ton_address TEXT NOT NULL DEFAULT '';

ALTER TABLE payouts ADD COLUMN IF NOT EXISTS task_id TEXT;
ALTER TABLE payouts ADD COLUMN IF NOT EXISTS task_title TEXT;
ALTER TABLE payouts ADD COLUMN IF NOT EXISTS proof TEXT;

ALTER TABLE payouts ADD COLUMN IF NOT EXISTS details JSONB;
ALTER TABLE payouts ADD COLUMN IF NOT EXISTS decision_reason TEXT;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS tag TEXT;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS download_coins BIGINT NOT NULL DEFAULT 0;
ALTER TABLE registrations ADD COLUMN IF NOT EXISTS decision_reason TEXT;

CREATE TABLE IF NOT EXISTS member_tags (
  tag TEXT PRIMARY KEY,
  telegram_id BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS used_links (
  link_key TEXT PRIMARY KEY,
  telegram_id BIGINT NOT NULL,
  kind TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
