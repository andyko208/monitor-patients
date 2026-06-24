# AI Voice Agent Flow Spec Sheet

## Purpose

Create an end-to-end voice-driven AI agent that asks a fixed set of questions in a controlled order, captures the user's spoken answers, stores the transcript and structured answers, summarizes the session, and makes the result available for a future dashboard UI.

This first setup focuses on the backbone, data contract, environment variables, integration boundaries, and implementation sequence. The dashboard is intentionally out of scope except for the read model it will consume later.

## Confirmed Technology Choices

- Runtime: Node.js with TypeScript.
- Voice input: browser-based capture for the prototype, with server-side transcript persistence.
- Primary question orchestration: deterministic app state machine.
- LLM reasoning and answer normalization: Gemini API through `@google/genai`.
- Agent backbone and tool/session orchestration: deterministic backend workflow with Gemini-powered decision points. A separate general-purpose agent SDK is not required for V1.
- Meeting notes and summary provider: BizCrush API through a local adapter.
- Secrets: manually entered in `.env`.
- Prototype persistence: SQLite or another local database can be introduced in implementation. The env key is already reserved as `DATABASE_URL`.

Sources checked on June 20, 2026:

- Google Gemini API docs recommend the Google GenAI SDK and list JavaScript/TypeScript installation as `npm install @google/genai`.
- Public BizCrush API documentation was not confirmed from primary sources during this setup, so BizCrush is modeled behind an adapter with configurable base URL and endpoints.

## User Flow

1. User starts a new voice session.
2. App creates a `VoiceInterviewSession` with status `created`.
3. Agent loads the configured ordered question set.
4. App prompts the first question through voice and visible text.
5. User answers by voice.
6. Client transcribes the voice response.
7. Server stores the raw transcript segment.
8. Gemini normalizes the response into a structured answer for that question.
9. Agent decides whether the answer is sufficient.
10. If insufficient, the app asks a follow-up clarification question.
11. If sufficient, the app advances to the next configured question.
12. After the final question, server sends the full transcript to BizCrush for meeting notes and summary.
13. Server stores the summary, extracted action items, and final transcript.
14. Future dashboard reads session status, transcript, normalized answers, notes, and summary.

## Question Ordering Model

Questions should be configured as data, not hardcoded in the agent prompt.

```ts
type QuestionDefinition = {
  id: string;
  order: number;
  prompt: string;
  required: boolean;
  expectedAnswerShape: "short_text" | "long_text" | "number" | "yes_no" | "choice" | "multi_choice";
  choices?: string[];
  clarificationPrompt?: string;
  validationRules?: {
    minWords?: number;
    maxWords?: number;
    requiredKeywords?: string[];
  };
};
```

Recommended initial question set:

1. `context`: "What would you like to discuss or document today?"
2. `goal`: "What outcome do you want from this conversation?"
3. `background`: "What background should I know before summarizing this?"
4. `details`: "Walk me through the key details in order."
5. `constraints`: "Are there any constraints, deadlines, risks, or dependencies?"
6. `decisions`: "Were any decisions made or preferences stated?"
7. `actions`: "What follow-up actions should be captured?"
8. `review`: "Is there anything important I missed?"

The first implementation should allow this list to be changed from a config file without changing agent logic.

## Agent Responsibilities

The agent should not own every part of the system. Keep deterministic workflow in app code and reserve AI calls for judgment-heavy work.

App-owned responsibilities:

- Load question set.
- Track session state.
- Enforce question order.
- Store transcript segments.
- Decide when all required questions are complete.
- Call BizCrush adapter after completion.

Gemini-owned responsibilities:

- Convert messy transcript text into structured answer fields.
- Detect whether an answer appears incomplete.
- Generate optional clarification phrasing when needed.
- Extract entities, dates, tasks, and risks from answers.

Backend workflow responsibilities:

- Coordinate tool-like provider calls around session context.
- Enforce legal state transitions.
- Keep session continuity in the database.
- Provide future extension points for operations such as `storeTranscript`, `summarizeWithBizCrush`, and `generateDashboardReadModel`.

BizCrush-owned responsibilities:

- Produce meeting-style notes.
- Produce summary text.
- Optionally return action items, decisions, topics, or timestamps if the API supports them.

## Voice and Transcription

Prototype transcription strategy:

- Use browser speech recognition if available.
- Store the final transcript text for each answer.
- Store interim transcript only in memory unless debugging is enabled.
- Allow a user to edit the transcript before submitting an answer.

Production-ready path:

- Add server-side audio upload and transcription if browser transcription quality is insufficient.
- Store audio only if explicitly required. Default should be transcript-only to reduce privacy risk.

## Data Model

```ts
type VoiceInterviewSession = {
  id: string;
  status: "created" | "in_progress" | "summarizing" | "complete" | "failed";
  currentQuestionId: string | null;
  startedAt: string;
  completedAt?: string;
  metadata?: Record<string, unknown>;
};

type TranscriptSegment = {
  id: string;
  sessionId: string;
  questionId: string;
  speaker: "agent" | "user";
  text: string;
  startedAt?: string;
  endedAt?: string;
  confidence?: number;
};

type StructuredAnswer = {
  id: string;
  sessionId: string;
  questionId: string;
  rawTranscriptSegmentIds: string[];
  answerText: string;
  normalizedValue?: string | number | boolean | string[];
  completeness: "complete" | "needs_clarification" | "skipped";
  extractedEntities?: Record<string, unknown>;
};

type SessionSummary = {
  id: string;
  sessionId: string;
  provider: "bizcrush";
  summaryText: string;
  meetingNotes?: string;
  decisions?: string[];
  actionItems?: Array<{
    description: string;
    owner?: string;
    dueDate?: string;
  }>;
  createdAt: string;
};
```

## API Boundaries

Initial internal endpoints:

- `POST /api/sessions`: create a session.
- `GET /api/sessions/:id`: retrieve session state.
- `GET /api/sessions/:id/next-question`: retrieve the next question prompt.
- `POST /api/sessions/:id/transcript-segments`: store an answer transcript.
- `POST /api/sessions/:id/advance`: normalize answer and move to next question or clarification.
- `POST /api/sessions/:id/summarize`: call BizCrush and store the result.
- `GET /api/sessions/:id/dashboard-read-model`: future dashboard payload.

Provider adapters:

- `GeminiConversationService`
- `QuestionFlowEngine`
- `BizCrushNotesClient`
- `SessionRepository`

## Environment Variables

See `.env.example`.

Required for local development:

- `GEMINI_API_KEY`
- `BIZCRUSH_API_KEY`
- `BIZCRUSH_BASE_URL`
- `SESSION_SECRET`

Required after BizCrush endpoint details are confirmed:

- `BIZCRUSH_MEETING_NOTES_ENDPOINT`
- `BIZCRUSH_SUMMARY_ENDPOINT`

## Privacy and Safety Requirements

- Do not commit `.env` or raw secret values.
- Treat voice transcripts as sensitive user data.
- Avoid storing audio files unless the product explicitly needs them.
- Provide a future deletion path by `sessionId`.
- Log provider request IDs and statuses, not full transcripts, in production logs.
- Add consent text before voice capture in the UI implementation.

## Error Handling

- If browser voice capture fails, allow typed answer fallback.
- If Gemini normalization fails, store raw transcript and mark answer `needs_review`.
- If BizCrush fails, keep session status `failed` with retry metadata and preserve transcripts.
- If the user skips a required question, ask one clarification before allowing a typed skip reason.

## Future Dashboard Read Model

The dashboard should not reconstruct state from raw provider responses. It should read one normalized payload:

```ts
type DashboardSessionView = {
  sessionId: string;
  status: VoiceInterviewSession["status"];
  startedAt: string;
  completedAt?: string;
  questionsAndAnswers: Array<{
    questionId: string;
    prompt: string;
    answerText: string;
    completeness: StructuredAnswer["completeness"];
  }>;
  transcript: TranscriptSegment[];
  summary?: SessionSummary;
};
```

## Open Decisions

- Exact BizCrush endpoint URLs, request bodies, and response schema.
- Whether audio files should ever be retained.
- Whether the first dashboard should be admin-only or user-facing.
- Whether question sets are global, per organization, or per session.
- Whether Gemini Live API should be the default voice path or an upgraded production path after browser-transcript MVP.

## Acceptance Criteria for the First Build

- Developer can copy `.env.example` to `.env` and provide keys.
- App can run locally.
- A configured ordered question set drives the interview.
- Voice input produces transcript text, with typed fallback.
- Each answer is stored with the matching question ID.
- Gemini returns a structured answer and completeness status.
- Session advances through the configured order.
- Completion triggers BizCrush summary call through an adapter.
- Stored data can be rendered by a future dashboard endpoint.
