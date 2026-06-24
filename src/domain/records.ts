import type { Cadence, Completeness, SessionStatus } from "./types.js";

/** Persisted record shapes (camelCase mirrors of the SQLite rows). */

export type Speaker = "agent" | "patient";
export type Severity = "low" | "medium" | "high" | "critical";

export type Session = {
  id: string;
  patientId: string | null;
  cadence: Cadence;
  status: SessionStatus;
  currentQuestionId: string | null;
  startedAt: string;
  completedAt: string | null;
  failureReason: string | null;
};

export type TranscriptSegment = {
  id: string;
  sessionId: string;
  questionId: string | null;
  speaker: Speaker;
  text: string;
  source: string;
  confidence: number | null;
  createdAt: string;
};

export type StructuredAnswer = {
  id: string;
  sessionId: string;
  questionId: string;
  answerText: string;
  normalizedValue: string | null;
  completeness: Completeness;
  createdAt: string;
};

export type SafetySignal = {
  id: string;
  sessionId: string;
  questionId: string | null;
  type: string;
  severity: Severity;
  label: string;
  evidence: string | null;
  createdAt: string;
};

export type SessionSummary = {
  id: string;
  sessionId: string;
  provider: string;
  providerRequestId: string | null;
  summaryText: string;
  meetingNotes: string | null;
  duration: number | null;
  shortSummary: string | null;
  createdAt: string;
};
