CREATE TABLE IF NOT EXISTS official_complaint_dismissals (
  official_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  record_id uuid NOT NULL REFERENCES civic_records(record_id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('RESOLVED','REJECTED')),
  dismissed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (official_id,record_id)
);
