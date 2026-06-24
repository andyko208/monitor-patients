# Backend API Contract Spec

## Purpose

Define the HTTP and realtime backend contracts required for the first AI patient voice check-in pipeline. These contracts are backend-facing and UI-ready, but they do not require the dashboard UI to exist yet.

## API Principles

- All provider calls happen server-side or through provider-approved ephemeral tokens.
- All request bodies are validated with Zod or equivalent runtime schemas.
- Every mutation writes an audit event.
- The API returns internal normalized records, not Gemini or BizCrush raw response shapes.
- Patient-facing endpoints must be scoped by authenticated patient identity.

## Session Endpoints

### `POST /api/check-ins`

Creates a check-in session.

Request:

```json
{
  "patientId": "pat_123",
  "cadence": "daily",
  "timezone": "America/Los_Angeles",
  "startedFrom": "web"
}
```

Response:

```json
{
  "sessionId": "chk_123",
  "status": "created",
  "cadence": "daily",
  "currentQuestion": {
    "questionId": "daily_symptoms",
    "prompt": "How are you feeling today?"
  }
}
```

### `GET /api/check-ins/:sessionId`

Returns session state.

Response:

```json
{
  "sessionId": "chk_123",
  "patientId": "pat_123",
  "status": "awaiting_user_response",
  "cadence": "daily",
  "currentQuestionId": "daily_symptoms",
  "startedAt": "2026-06-20T19:00:00.000Z",
  "completedAt": null
}
```

### `POST /api/check-ins/:sessionId/transcript-segments`

Stores a transcript segment from the patient or agent.

Request:

```json
{
  "questionId": "daily_symptoms",
  "speaker": "patient",
  "text": "My headache is better today but I felt dizzy in the morning.",
  "source": "gemini_live",
  "startedAt": "2026-06-20T19:01:10.000Z",
  "endedAt": "2026-06-20T19:01:18.000Z",
  "confidence": 0.91
}
```

Response:

```json
{
  "transcriptSegmentId": "trs_123",
  "stored": true
}
```

### `POST /api/check-ins/:sessionId/process-response`

Processes the latest patient response through Gemini and advances the workflow if valid.

Request:

```json
{
  "questionId": "daily_symptoms",
  "transcriptSegmentIds": ["trs_123"]
}
```

Response:

```json
{
  "status": "awaiting_user_response",
  "answer": {
    "questionId": "daily_symptoms",
    "answerText": "Headache improved; dizziness occurred in the morning.",
    "completeness": "complete",
    "riskSignals": [
      {
        "type": "symptom",
        "severity": "low",
        "label": "dizziness"
      }
    ]
  },
  "nextQuestion": {
    "questionId": "daily_medication",
    "prompt": "Did you take your medications as prescribed today?"
  }
}
```

### `POST /api/check-ins/:sessionId/complete`

Completes a session and queues BizCrush summarization.

Response:

```json
{
  "sessionId": "chk_123",
  "status": "summarizing",
  "summaryJobId": "job_123"
}
```

### `GET /api/check-ins/:sessionId/dashboard-read-model`

Returns the normalized payload the future dashboard can render.

Response:

```json
{
  "sessionId": "chk_123",
  "patientId": "pat_123",
  "cadence": "daily",
  "status": "completed",
  "startedAt": "2026-06-20T19:00:00.000Z",
  "completedAt": "2026-06-20T19:08:00.000Z",
  "questionsAndAnswers": [
    {
      "questionId": "daily_symptoms",
      "prompt": "How are you feeling today?",
      "answerText": "Headache improved; dizziness occurred in the morning.",
      "completeness": "complete"
    }
  ],
  "summary": {
    "summaryText": "Patient reports improvement in headache with mild morning dizziness.",
    "meetingNotes": "Daily check-in notes...",
    "riskSignals": []
  }
}
```

## Voice Token Endpoint

### `POST /api/voice/gemini-live-token`

Creates an ephemeral token for direct browser-to-Gemini Live API sessions if that architecture is chosen.

Request:

```json
{
  "sessionId": "chk_123"
}
```

Response:

```json
{
  "token": "ephemeral_token_value",
  "expiresAt": "2026-06-20T19:15:00.000Z",
  "model": "gemini-live-model-name"
}
```

The browser must never receive `GEMINI_API_KEY`.

## Internal Worker Contracts

### `BizCrushSummaryJob`

```ts
type BizCrushSummaryJob = {
  jobId: string;
  sessionId: string;
  patientId: string;
  cadence: "daily" | "weekly" | "monthly";
  transcriptSegmentIds: string[];
  structuredAnswerIds: string[];
  requestedAt: string;
};
```

### `BizCrushSummaryResult`

```ts
type BizCrushSummaryResult = {
  provider: "bizcrush";
  providerRequestId?: string;
  summaryText: string;
  meetingNotes?: string;
  actionItems?: Array<{
    description: string;
    owner?: string;
    dueDate?: string;
  }>;
  decisions?: string[];
  topics?: string[];
  rawProviderPayloadRef?: string;
};
```

## Error Responses

Use stable error codes:

```json
{
  "error": {
    "code": "GEMINI_OUTPUT_VALIDATION_FAILED",
    "message": "The model response could not be validated.",
    "requestId": "req_123",
    "retryable": true
  }
}
```

Recommended codes:

- `SESSION_NOT_FOUND`
- `QUESTION_NOT_ACTIVE`
- `TRANSCRIPT_EMPTY`
- `GEMINI_UNAVAILABLE`
- `GEMINI_OUTPUT_VALIDATION_FAILED`
- `BIZCRUSH_UNAVAILABLE`
- `SUMMARY_NOT_READY`
- `UNAUTHORIZED_PATIENT_ACCESS`
- `VOICE_TOKEN_CREATION_FAILED`
