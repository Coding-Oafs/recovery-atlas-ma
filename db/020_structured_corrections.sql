ALTER TABLE submissions ADD COLUMN IF NOT EXISTS issue text
  CHECK (issue IS NULL OR (
    kind = 'correction' AND resource_id IS NOT NULL
    AND issue IN ('wrong-time', 'wrong-address', 'joining-link', 'contact-changed')
  ));
ALTER TABLE submissions ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
CREATE INDEX IF NOT EXISTS submissions_pending_issue_idx
  ON submissions(resource_id, issue, created_at, id) WHERE status = 'pending';
