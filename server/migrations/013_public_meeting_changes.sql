ALTER TABLE public_meetings
  ADD COLUMN IF NOT EXISTS last_rescheduled_from date,
  ADD COLUMN IF NOT EXISTS change_reason text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();
