# Data Storage and Security Spec

## Purpose

Define the secure storage model for patient voice check-in data, transcripts, structured answers, Gemini decision output, BizCrush summaries, and future dashboard read models.

This is a technical privacy and security spec, not legal advice. Any production use involving protected health information should be reviewed against HIPAA and vendor BAA requirements.

## Data Classification

Treat the following as sensitive patient data:

- Patient identifiers.
- Transcript text.
- Structured answers.
- Symptoms, medication, adherence, mood, and risk signals.
- BizCrush summaries and notes.
- Provider request payloads and responses.
- Audit records that identify patient activity.

Do not store raw audio in V1 unless there is a defined clinical, compliance, or product requirement.

## Recommended Tables

### `patients`

```ts
type Patient = {
  id: string;
  externalUserId?: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
};
```

### `question_sets`

```ts
type QuestionSet = {
  id: string;
  cadence: "daily" | "weekly" | "monthly";
  version: number;
  status: "draft" | "active" | "archived";
  createdAt: string;
};
```

### `question_definitions`

```ts
type QuestionDefinition = {
  id: string;
  questionSetId: string;
  order: number;
  prompt: string;
  expectedAnswerShape: "short_text" | "long_text" | "number" | "yes_no" | "choice" | "multi_choice";
  required: boolean;
  safetyRelevant: boolean;
  createdAt: string;
};
```

### `conversation_sessions`

```ts
type ConversationSession = {
  id: string;
  patientId: string;
  questionSetId: string;
  cadence: "daily" | "weekly" | "monthly";
  status: "created" | "active" | "awaiting_user_response" | "processing_response" | "asking_clarification" | "summarizing" | "completed" | "failed";
  currentQuestionId?: string;
  startedAt: string;
  completedAt?: string;
  failureReason?: string;
};
```

### `transcript_segments`

```ts
type TranscriptSegment = {
  id: string;
  sessionId: string;
  patientId: string;
  questionId?: string;
  speaker: "agent" | "patient";
  textCiphertext: string;
  source: "gemini_live" | "browser_speech" | "typed_fallback" | "server";
  confidence?: number;
  startedAt?: string;
  endedAt?: string;
  createdAt: string;
};
```

### `structured_answers`

```ts
type StructuredAnswer = {
  id: string;
  sessionId: string;
  patientId: string;
  questionId: string;
  answerTextCiphertext: string;
  normalizedJsonCiphertext: string;
  completeness: "complete" | "needs_clarification" | "skipped" | "needs_review";
  geminiRequestId?: string;
  createdAt: string;
};
```

### `safety_signals`

```ts
type SafetySignal = {
  id: string;
  sessionId: string;
  patientId: string;
  questionId?: string;
  type: "symptom" | "medication" | "mood" | "adherence" | "urgent_language" | "other";
  severity: "low" | "medium" | "high" | "critical";
  label: string;
  evidenceSegmentId?: string;
  reviewStatus: "new" | "reviewed" | "dismissed" | "escalated";
  createdAt: string;
};
```

### `session_summaries`

```ts
type SessionSummary = {
  id: string;
  sessionId: string;
  patientId: string;
  provider: "bizcrush";
  providerRequestId?: string;
  summaryTextCiphertext: string;
  meetingNotesCiphertext?: string;
  actionItemsJsonCiphertext?: string;
  topicsJsonCiphertext?: string;
  createdAt: string;
};
```

### `provider_events`

```ts
type ProviderEvent = {
  id: string;
  sessionId?: string;
  provider: "gemini" | "bizcrush";
  operation: string;
  requestId?: string;
  status: "started" | "succeeded" | "failed";
  retryCount: number;
  errorCode?: string;
  createdAt: string;
};
```

### `audit_events`

```ts
type AuditEvent = {
  id: string;
  actorType: "patient" | "clinician" | "system" | "admin";
  actorId?: string;
  patientId?: string;
  sessionId?: string;
  action: string;
  ipHash?: string;
  userAgentHash?: string;
  createdAt: string;
};
```

## Encryption Requirements

- Encrypt sensitive text fields at the application layer before database write.
- Use managed key storage in production.
- Keep encryption keys outside the database.
- Do not log decrypted transcript, notes, summaries, or normalized JSON.
- Use TLS for every network hop.

Fields that should be encrypted:

- `transcript_segments.text`
- `structured_answers.answerText`
- `structured_answers.normalizedJson`
- `session_summaries.summaryText`
- `session_summaries.meetingNotes`
- provider raw payloads if stored

## Retention Requirements

Define retention by data type:

- Transcript text: retain only as long as clinically/product necessary.
- Raw audio: disabled by default.
- Provider raw payloads: avoid storing; if required, store encrypted with short retention.
- Audit logs: retain longer than transcript where required for compliance.
- Deleted patient data: use hard delete or cryptographic erase according to compliance policy.

## Access Control

- Patients can access only their own sessions.
- Clinicians/admin users require explicit patient or organization scope.
- Backend workers can access only the fields required for their job.
- Use row-level authorization checks in service code even if the database also has policies.

## Provider Data Handling

Before production, confirm:

- Gemini deployment and account terms are acceptable for patient data.
- BizCrush terms, security posture, and BAA availability are acceptable for patient data.
- Data retention and training policies are acceptable for both providers.
- Provider logs do not retain PHI beyond approved settings.

## Dashboard Read Model

The future dashboard should read from normalized internal tables only. It should not query Gemini or BizCrush directly.

```ts
type PatientTimelineEntry = {
  sessionId: string;
  patientId: string;
  cadence: "daily" | "weekly" | "monthly";
  status: "completed" | "summarizing" | "failed";
  completedAt?: string;
  summaryText?: string;
  riskSignals: SafetySignal[];
  questionAnswerPreview: Array<{
    questionId: string;
    prompt: string;
    answerText: string;
  }>;
};
```
