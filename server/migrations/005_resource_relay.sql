ALTER TABLE civic_records DROP CONSTRAINT IF EXISTS civic_records_module_key_check;
ALTER TABLE civic_records ADD CONSTRAINT civic_records_module_key_check CHECK (module_key IN ('publicpulse','crossroad','impactmap','publicvoice','accessable','complaint','resourcerelay'));
ALTER TABLE civic_records DROP CONSTRAINT IF EXISTS civic_records_status_check;
ALTER TABLE civic_records ADD CONSTRAINT civic_records_status_check CHECK (status IN ('SUBMITTED','UNDER_REVIEW','CONSIDERED','APPROVED','ACCEPTED','PUBLISHED','IN_PROGRESS','RESOLVED','REJECTED','CLOSED'));

CREATE TABLE IF NOT EXISTS shared_resources (
  resource_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES users(user_id),
  department_id uuid NOT NULL REFERENCES departments(department_id),
  name text NOT NULL CHECK (length(name) BETWEEN 2 AND 160),
  resource_type text NOT NULL CHECK (length(resource_type) BETWEEN 2 AND 80),
  location text NOT NULL CHECK (length(location) BETWEEN 2 AND 200),
  quantity integer NOT NULL CHECK (quantity > 0 AND quantity <= 100000),
  condition text NOT NULL DEFAULT 'GOOD' CHECK (condition IN ('NEW','GOOD','FAIR','NEEDS_REPAIR')),
  available_from date NOT NULL,
  available_until date NOT NULL,
  status text NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE','UNAVAILABLE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (available_until >= available_from)
);
CREATE INDEX IF NOT EXISTS shared_resources_department_idx ON shared_resources(department_id,status);

CREATE TABLE IF NOT EXISTS resource_requests (
  request_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  resource_id uuid NOT NULL REFERENCES shared_resources(resource_id),
  requester_id uuid NOT NULL REFERENCES users(user_id),
  department_id uuid NOT NULL REFERENCES departments(department_id),
  quantity integer NOT NULL CHECK (quantity > 0),
  start_date date NOT NULL,
  end_date date NOT NULL,
  note text NOT NULL DEFAULT '',
  decision_note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'REQUESTED' CHECK (status IN ('REQUESTED','APPROVED','REJECTED','BORROWED','RETURNED','CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS resource_requests_resource_dates_idx ON resource_requests(resource_id,start_date,end_date,status);
CREATE INDEX IF NOT EXISTS resource_requests_department_idx ON resource_requests(department_id,status,created_at DESC);

CREATE TABLE IF NOT EXISTS resource_events (
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES resource_requests(request_id) ON DELETE CASCADE,
  actor_id uuid NOT NULL REFERENCES users(user_id),
  action text NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
