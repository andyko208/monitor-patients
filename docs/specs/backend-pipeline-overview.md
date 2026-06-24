# Backend Pipeline Spec: AI Patient Voice Check-In

## Scope

This spec defines the initial backend pipeline for a website-based AI voice agent that conducts recurring patient check-ins, asks daily/weekly/monthly questions, uses Gemini to understand the conversation and decide the next prompt, sends completed conversation material to BizCrush for meeting-note and summary generation, stores all resulting data securely, and exposes normalized records for a later dashboard view.

This document intentionally does not implement database migrations, production infrastructure, or real API credentials. Those will be configured separately.

## Product Goal

Patients should be able to open a website, grant microphone access, and have a natural spoken conversation with the AI agent. The agent should ask the right set of questions based on the check-in cadence, listen to the patient response, understand whether the answer is complete, ask relevant follow-ups when needed, continue through the flow, and finalize the session into safely stored transcript, structured answers, and BizCrush-generated notes.

## Non-Goals for V1

- No clinician dashboard UI implementation.
- No autonomous clinical diagnosis or treatment recommendations.
- No open-ended medical decision-making by the model.
- No separate Anthropic Agent SDK dependency for V1 orchestration.
- No raw audio retention unless explicitly enabled later.
- No direct client exposure of provider API keys.

## Primary Architecture

Use a deterministic backend workflow with Gemini-powered decision points:

```txt
Patient Browser
  -> microphone capture
  -> Gemini Live voice session or browser transcript stream
  -> Backend Conversation API
  -> ConversationSessionService
      -> QuestionSetService
      -> GeminiConversationService
      -> TranscriptRepository
      -> StructuredAnswerRepository
      -> SafetySignalService
      -> BizCrushSummaryJobQueue
  -> BizCrushSummaryWorker
      -> BizCrush API
      -> SummaryRepository
  -> Dashboard Read API
```

Gemini is the conversation intelligence layer. It should understand patient responses, determine completeness, propose the next prompt, and return strict structured output. BizCrush is the notes and summarization provider for completed sessions.

## Recommended Backend Stack

- Runtime: Node.js with TypeScript.
- API framework: Fastify for the MVP, or NestJS if the team wants a heavier module system.
- LLM SDK: `@google/genai`.
- Validation: Zod.
- Database: Postgres.
- ORM/query layer: Drizzle or Prisma.
- Job queue: BullMQ with Redis for MVP; Temporal later if recurring schedule workflows become complex.
- Auth/session: secure server-managed sessions or existing auth provider.
- Logging: structured JSON logs with PHI redaction.
- Secret management: `.env` locally, managed secrets in production.

## Why No Separate Agent Stack in V1

The first version should not use a separate general-purpose agent framework. The domain requires predictable ordering, auditable state transitions, and strict storage controls. A deterministic workflow engine with Gemini decision calls is easier to test, easier to monitor, and safer for patient data.

Add a separate agent framework only when the product needs dynamic multi-tool planning, long-running autonomous workflows, or external clinical/admin tool selection. For the current goal, those are premature.

## Gemini Responsibilities

Gemini should handle:

- Realtime voice interaction if using Gemini Live API.
- Transcript understanding.
- Answer normalization.
- Completeness checks.
- Next-question or clarification decision.
- Safety/risk signal extraction.
- Structured JSON output for backend validation.

Gemini should not be the source of truth for session state. The backend owns state.

Relevant Google docs checked on June 20, 2026:

- Gemini Live API: `https://ai.google.dev/gemini-api/docs/live-api`
- Gemini structured outputs: `https://ai.google.dev/gemini-api/docs/structured-output`
- Gemini function calling: `https://ai.google.dev/gemini-api/docs/function-calling`

## BizCrush Responsibilities

BizCrush should handle:

- Meeting-note generation.
- Session-level summary generation.
- Optional action items, decisions, topics, or timestamps if the API supports them.

BizCrush should receive a completed transcript package and structured context from the backend. The dashboard should never depend directly on raw BizCrush response shape; always normalize the result into internal tables.

Public BizCrush API documentation was not confirmed during this setup, so all BizCrush details should be isolated behind `BizCrushNotesClient`.

## V1 Session Lifecycle

1. Patient starts a check-in session from the website.
2. Backend creates a `conversation_session` record.
3. Backend loads the relevant cadence question set: daily, weekly, or monthly.
4. Frontend starts voice capture.
5. Agent asks the first question.
6. Patient speaks.
7. Transcript is captured and sent to the backend.
8. Backend stores transcript segment.
9. Backend sends transcript segment, question context, cadence context, and patient-safe recent context to Gemini.
10. Gemini returns structured answer, completeness, safety signals, and next action.
11. Backend validates Gemini output with Zod.
12. Backend stores structured answer and safety signal records.
13. Backend either asks a clarification, advances to the next configured question, or completes the session.
14. On completion, backend queues a BizCrush summary job.
15. Worker calls BizCrush and stores normalized notes/summary output.
16. Later dashboard reads the normalized session view.

## Core Backend Services

```txt
ConversationSessionService
  Owns session creation, status transitions, and completion.

QuestionSetService
  Loads daily/weekly/monthly question definitions and branching rules.

GeminiConversationService
  Calls Gemini for answer comprehension and next-prompt decisions.

VoiceTokenService
  Issues ephemeral Gemini Live tokens if frontend connects directly to Gemini.

TranscriptIngestionService
  Accepts transcript segments and stores normalized transcript records.

SafetySignalService
  Extracts and stores risk flags for later review and escalation workflows.

BizCrushSummaryService
  Packages completed sessions and calls BizCrush through an adapter.

DashboardReadModelService
  Produces stable UI-facing session payloads without provider-specific shapes.

AuditLogService
  Records access, writes, provider calls, retries, and admin activity.
```

## Voice Implementation Options

### Recommended MVP

Use Gemini Live API for spoken interaction if latency and natural turn-taking matter immediately. The Live API supports realtime voice interactions, audio transcription, tool use, and WebSocket sessions. For production client-to-Gemini connections, use ephemeral tokens rather than exposing API keys.

### Simpler Fallback

Use browser speech recognition for transcript capture and backend text-to-speech or browser speech synthesis for spoken questions. This is easier to prototype but less consistent across browsers and less natural for turn-taking.

### Backend Requirement Either Way

Regardless of voice transport, the backend must receive final transcript segments and own all persistence and state transitions.

## Conversation Control Model

The backend should maintain a strict state machine:

```txt
created
  -> active
  -> awaiting_user_response
  -> processing_response
  -> asking_clarification
  -> summarizing
  -> completed
  -> failed
```

The model can recommend the next action, but the backend must verify it is legal for the current state.

## Cadence Strategy

Use one conversation engine with three cadence-specific question sets:

- Daily: brief status, symptoms, adherence, barriers, safety flags.
- Weekly: trend reflection, side effects, progress, care-plan barriers.
- Monthly: longitudinal review, goals, major changes, clinician-facing summary.

Do not create three separate agents. Keep the cadence as configuration.

## Acceptance Criteria

- Backend can create a patient check-in session.
- Backend can select the correct daily/weekly/monthly question set.
- Backend can ingest transcript segments from the website.
- Backend can call Gemini and validate strict structured output.
- Backend can progress to the next question or clarification.
- Backend stores raw transcript text, normalized answers, safety flags, and state changes.
- Backend queues BizCrush summary generation when the session completes.
- Backend stores normalized BizCrush summary output.
- Backend exposes a future dashboard read payload by session ID and patient ID.
- Provider API keys are never exposed to the browser.
- Raw audio is not retained by default.
