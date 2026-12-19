CREATE TABLE IF NOT EXISTS schedule_checks (
  cid TEXT NOT NULL REFERENCES cases(id),
  doc_version INTEGER NOT NULL,
  kind TEXT NOT NULL,
  checked_at TEXT NOT NULL,
  PRIMARY KEY (cid,doc_version,kind)
);
CREATE TABLE IF NOT EXISTS sign_failures (
  id TEXT PRIMARY KEY, cid TEXT NOT NULL REFERENCES cases(id),
  occurred TEXT NOT NULL, actor TEXT NOT NULL, revision INTEGER NOT NULL,
  cause TEXT NOT NULL, resolved TEXT
);
CREATE INDEX IF NOT EXISTS failure_by_case ON sign_failures(cid,resolved);
CREATE INDEX IF NOT EXISTS events_by_case ON events(cid);
CREATE INDEX IF NOT EXISTS cases_by_owner ON cases(org,owner);
CREATE TABLE IF NOT EXISTS grants (
 cid TEXT PRIMARY KEY REFERENCES cases(id), org INTEGER NOT NULL,
 patient TEXT NOT NULL, scenario TEXT NOT NULL, issued TEXT NOT NULL
);
INSERT INTO migrations VALUES(2) ON CONFLICT DO NOTHING;
