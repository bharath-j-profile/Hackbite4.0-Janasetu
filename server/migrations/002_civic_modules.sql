CREATE TABLE IF NOT EXISTS civic_records (
  record_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  module_key text NOT NULL CHECK (module_key IN ('publicpulse','crossroad','impactmap','publicvoice','accessable','complaint')),
  owner_id uuid NOT NULL REFERENCES users(user_id),
  department_id uuid REFERENCES departments(department_id),
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED','UNDER_REVIEW','APPROVED','PUBLISHED','IN_PROGRESS','RESOLVED','REJECTED','CLOSED')),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS civic_records_module_status_idx ON civic_records(module_key,status,created_at DESC);
CREATE INDEX IF NOT EXISTS civic_records_owner_idx ON civic_records(owner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS civic_notifications (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  record_id uuid REFERENCES civic_records(record_id) ON DELETE CASCADE,
  title text NOT NULL,
  body text NOT NULL,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS civic_notifications_recipient_idx ON civic_notifications(recipient_id,created_at DESC);
CREATE TABLE IF NOT EXISTS civic_audit_log (
  audit_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES users(user_id),
  record_id uuid NOT NULL REFERENCES civic_records(record_id) ON DELETE CASCADE,
  action text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
