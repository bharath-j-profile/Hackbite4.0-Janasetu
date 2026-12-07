CREATE TABLE IF NOT EXISTS impactmap_road_statuses (
  road_id text PRIMARY KEY CHECK (road_id ~ '^r([1-9]|1[0-9]|2[01])$'),
  blocked boolean NOT NULL,
  updated_by uuid NOT NULL REFERENCES users(user_id),
  updated_at timestamptz NOT NULL DEFAULT now()
);
