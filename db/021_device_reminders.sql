CREATE TABLE IF NOT EXISTS atlas_device_reminders (
  device text PRIMARY KEY, owner_hash text NOT NULL, sealed_endpoint text NOT NULL,
  revision uuid NOT NULL, due_at timestamptz NOT NULL, available_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS atlas_reminder_due ON atlas_device_reminders(available_at);
