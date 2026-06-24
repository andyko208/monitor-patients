// Shared frontend types. These mirror the backend HTTP contracts (unchanged by
// this migration) and the dashboard read model in src/domain/dashboardReadModel.ts.

export type Speaker = "agent" | "patient";

export type Severity = "low" | "medium" | "high" | "critical";

export type CheckInCreated = {
  sessionId: string;
  questions: Array<{ id: string; sampleQuestion: string }>;
};

export type LiveToken = { token: string; model: string; expiresAt: string };

export type DashboardSessionView = {
  sessionId: string;
  patientId: string | null;
  cadence: string;
  status: string;
  startedAt: string;
  completedAt: string | null;
  questionsAndAnswers: Array<{
    questionId: string;
    prompt: string;
    answerText: string;
    completeness: string;
  }>;
  transcript: Array<{
    speaker: Speaker;
    text: string;
    createdAt?: string;
  }>;
  safetySignals: Array<{
    type: string;
    severity: Severity;
    label: string;
    evidence: string | null;
    createdAt?: string;
  }>;
  summary: {
    summaryText: string;
    shortSummary?: string | null;
    duration?: number | null;
    meetingNotes: string | null;
  } | null;
};

export type PatientProfile = {
  name: string;
  age: number;
  specialty: string;
  condition: string;
};

// The function calls Gemini Live relays to the client (record_answer, complete_session).
export type FunctionCall = { id?: string; name?: string; args?: Record<string, unknown> };
