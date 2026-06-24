/**
 * SQLite schema for the prototype. Plaintext columns: field-level encryption is
 * a production gate (see the plan), so the structure mirrors
 * data-storage-security-spec.md minus the ciphertext wrapping.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  patient_id TEXT,
  cadence TEXT NOT NULL,
  status TEXT NOT NULL,
  current_question_id TEXT,
  started_at TEXT NOT NULL,
  completed_at TEXT,
  failure_reason TEXT
);

CREATE TABLE IF NOT EXISTS transcript_segments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  question_id TEXT,
  speaker TEXT NOT NULL,
  text TEXT NOT NULL,
  source TEXT NOT NULL,
  confidence REAL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_transcripts_session ON transcript_segments(session_id);

CREATE TABLE IF NOT EXISTS structured_answers (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  question_id TEXT NOT NULL,
  answer_text TEXT NOT NULL,
  normalized_value TEXT,
  completeness TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_answers_session ON structured_answers(session_id);

CREATE TABLE IF NOT EXISTS safety_signals (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  question_id TEXT,
  type TEXT NOT NULL,
  severity TEXT NOT NULL,
  label TEXT NOT NULL,
  evidence TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_signals_session ON safety_signals(session_id);

CREATE TABLE IF NOT EXISTS session_summaries (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  provider TEXT NOT NULL,
  provider_request_id TEXT,
  summary_text TEXT NOT NULL,
  meeting_notes TEXT,
  duration INTEGER,
  short_summary TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_summaries_session ON session_summaries(session_id);
`;
