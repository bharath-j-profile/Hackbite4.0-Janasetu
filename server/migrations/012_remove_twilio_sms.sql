-- Remove the optional Twilio integration and its SMS-only data.
DROP TABLE IF EXISTS sms_delivery_log;
DROP TABLE IF EXISTS sms_login_challenges;
DROP TABLE IF EXISTS meeting_sms_subscribers;
ALTER TABLE IF EXISTS public_meeting_registrations DROP COLUMN IF EXISTS sms_opt_in;
ALTER TABLE IF EXISTS citizen_profiles DROP COLUMN IF EXISTS sms_notifications_enabled;
