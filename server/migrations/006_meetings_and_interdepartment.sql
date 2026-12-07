CREATE TABLE IF NOT EXISTS interdepartment_messages (
  message_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES users(user_id),
  posting_department text NOT NULL,
  work_department text NOT NULL,
  area text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS interdepartment_replies (
  reply_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES interdepartment_messages(message_id) ON DELETE CASCADE,
  replier_id uuid NOT NULL REFERENCES users(user_id),
  department text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interdepartment_messages_created_idx ON interdepartment_messages(created_at DESC);
CREATE INDEX IF NOT EXISTS interdepartment_replies_message_idx ON interdepartment_replies(message_id, created_at);

CREATE TABLE IF NOT EXISTS public_meetings (
  meeting_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid NOT NULL REFERENCES users(user_id),
  title text NOT NULL,
  description text NOT NULL,
  meeting_date date NOT NULL,
  day_of_week text NOT NULL,
  participating_departments text NOT NULL,
  status text NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED','CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS public_meetings_date_idx ON public_meetings(meeting_date, created_at DESC);
CREATE TABLE IF NOT EXISTS public_meeting_registrations (
  meeting_id uuid NOT NULL REFERENCES public_meetings(meeting_id) ON DELETE CASCADE,
  citizen_id uuid NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (meeting_id, citizen_id)
);
