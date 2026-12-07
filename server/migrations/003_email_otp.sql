CREATE TABLE IF NOT EXISTS otp_challenges (
  challenge_id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  portal text NOT NULL CHECK (portal IN ('CITIZEN','GOVERNMENT')),
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en','hi','kn')),
  otp_hash char(64) NOT NULL,
  attempts_used smallint NOT NULL DEFAULT 0 CHECK (attempts_used BETWEEN 0 AND 5),
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS otp_challenges_user_idx ON otp_challenges(user_id,portal,created_at DESC);
ALTER TABLE email_delivery_records DROP CONSTRAINT IF EXISTS email_delivery_records_notification_type_check;
ALTER TABLE email_delivery_records ADD CONSTRAINT email_delivery_records_notification_type_check CHECK (notification_type IN ('VERIFY','REGISTRATION_CONFIRMATION','PASSWORD_RESET','LOGIN_OTP'));
