CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS departments (
  department_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  department_name text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE'))
);

CREATE TABLE IF NOT EXISTS users (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role = 'CITIZEN' OR role IN ('DEPARTMENT_OFFICIAL', 'DEPARTMENT_ADMIN', 'SYSTEM_ADMIN')),
  account_status text NOT NULL CHECK (account_status IN ('PENDING_VERIFICATION', 'ACTIVE', 'INACTIVE')),
  email_verified_at timestamptz,
  department_id uuid REFERENCES departments(department_id),
  preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'kn')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((role = 'CITIZEN' AND department_id IS NULL) OR (role <> 'CITIZEN' AND department_id IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS users_role_status_idx ON users(role, account_status);

CREATE TABLE IF NOT EXISTS citizen_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  date_of_birth date NOT NULL,
  gender text NOT NULL CHECK (gender IN ('MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY')),
  mobile_number text NOT NULL,
  residential_address text NOT NULL,
  locality text NOT NULL,
  district text NOT NULL,
  state text NOT NULL,
  pin_code char(6) NOT NULL CHECK (pin_code ~ '^[0-9]{6}$'),
  privacy_acknowledgement_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS government_allowlist (
  email text PRIMARY KEY,
  assigned_role text NOT NULL CHECK (assigned_role IN ('DEPARTMENT_OFFICIAL', 'DEPARTMENT_ADMIN', 'SYSTEM_ADMIN')),
  department_id uuid NOT NULL REFERENCES departments(department_id),
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_verification_user_idx ON email_verification_tokens(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS email_delivery_records (
  notification_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email text NOT NULL,
  notification_type text NOT NULL CHECK (notification_type IN ('VERIFY', 'REGISTRATION_CONFIRMATION', 'PASSWORD_RESET')),
  delivery_status text NOT NULL CHECK (delivery_status IN ('SENT', 'FAILED')),
  retry_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS session (
  sid varchar NOT NULL PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp(6) NOT NULL
);
CREATE INDEX IF NOT EXISTS session_expire_idx ON session(expire);
