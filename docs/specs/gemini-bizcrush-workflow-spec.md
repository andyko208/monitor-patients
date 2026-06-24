# Gemini and BizCrush Workflow Spec

## Purpose

Define how Gemini and BizCrush interact with the backend pipeline without creating a separate general-purpose agent stack.

## Provider Roles

Gemini:

- Natural voice conversation if using Gemini Live API.
- Comprehension of each patient answer.
- Determining whether an answer is complete.
- Generating clarification questions.
- Choosing the next legal workflow action.
- Producing strict structured JSON.

BizCrush:

- Meeting-note generation.
- Conversation summary generation.
- Optional action item or topic extraction, depending on API support.

Backend:

- Owns session state.
- Owns question order and allowed branching.
- Owns database writes.
- Owns provider retries and audit logging.
- Owns all safety and access-control enforcement.

## Gemini Input Contract

Each processing call should include:

```ts
type GeminiProcessResponseInput = {
  sessionId: string;
  patientId: string;
  cadence: "daily" | "weekly" | "monthly";
  activeQuestion: {
    questionId: string;
    prompt: string;
    expectedAnswerShape: string;
    required: boolean;
    safetyRelevant: boolean;
  };
  transcriptText: string;
  recentSessionContext: Array<{
    questionId: string;
    prompt: string;
    answerText: string;
  }>;
  allowedNextActions: Array<"ask_clarification" | "advance_question" | "complete_session" | "flag_for_review">;
};
```

Keep patient history limited to the minimum context required for the current decision.

## Gemini Output Contract

Gemini must return structured JSON matching this schema:

```ts
type GeminiProcessResponseOutput = {
  answer: {
    questionId: string;
    answerText: string;
    normalizedValue?: string | number | boolean | string[] | Record<string, unknown>;
    completeness: "complete" | "needs_clarification" | "skipped" | "needs_review";
    confidence: number;
  };
  safetySignals: Array<{
    type: "symptom" | "medication" | "mood" | "adherence" | "urgent_language" | "other";
    severity: "low" | "medium" | "high" | "critical";
    label: string;
    evidence: string;
  }>;
  nextAction: {
    type: "ask_clarification" | "advance_question" | "complete_session" | "flag_for_review";
    questionId?: string;
    prompt?: string;
    reason: string;
  };
};
```

The backend must reject any output that:

- References a question not in the active question set.
- Chooses a next action not in `allowedNextActions`.
- Omits required fields.
- Includes unsupported safety severity values.
- Attempts to provide diagnosis or treatment instructions.

## Gemini Prompt Requirements

The system instruction should say:

- You are a patient check-in conversation assistant.
- Ask only the configured question or approved clarification.
- Do not diagnose, prescribe, or provide treatment plans.
- Do not invent patient facts.
- If the patient reports urgent or dangerous language, set `flag_for_review`.
- Return only JSON matching the required schema for backend processing calls.
- Use concise, calm, patient-friendly language for clarification prompts.

## Next-Question Logic

Use hybrid control:

1. Backend supplies the active question and allowed next actions.
2. Gemini evaluates response completeness and recommends next action.
3. Backend validates the recommendation.
4. Backend performs the transition.

This prevents the model from skipping required questions or calling unsupported actions.

## BizCrush Input Package

BizCrush should be called only after a session reaches `summarizing`.

```ts
type BizCrushInputPackage = {
  sessionId: string;
  patientId: string;
  cadence: "daily" | "weekly" | "monthly";
  startedAt: string;
  completedAt: string;
  transcript: Array<{
    speaker: "agent" | "patient";
    text: string;
    questionId?: string;
    timestamp?: string;
  }>;
  structuredAnswers: Array<{
    questionId: string;
    prompt: string;
    answerText: string;
    completeness: string;
  }>;
  safetySignals: Array<{
    type: string;
    severity: string;
    label: string;
  }>;
};
```

If BizCrush supports custom templates, use cadence-specific templates:

- Daily: short status note, symptoms, adherence, risks.
- Weekly: trend summary, barriers, changes, follow-ups.
- Monthly: longitudinal summary, notable changes, overall risk review.

## BizCrush Output Normalization

Normalize any BizCrush response into:

```ts
type NormalizedBizCrushSummary = {
  summaryText: string;
  meetingNotes?: string;
  actionItems?: Array<{
    description: string;
    owner?: string;
    dueDate?: string;
  }>;
  topics?: string[];
  decisions?: string[];
  providerRequestId?: string;
};
```

Store raw provider payload only if needed for debugging or compliance, and only encrypted with short retention.

## Failure Handling

Gemini failure:

- Store transcript segment.
- Mark answer as `needs_review` if processing cannot complete.
- Allow retry.
- Do not lose the conversation state.

Gemini invalid JSON:

- Retry once with a strict repair prompt.
- If still invalid, mark as `needs_review`.

BizCrush failure:

- Keep session status as `summarizing_failed` or `failed`.
- Store provider event with retry metadata.
- Allow manual or automatic retry.
- Dashboard should show transcript and structured answers even when summary is pending.

Provider timeout:

- Use bounded timeouts.
- Queue retry for BizCrush jobs.
- Avoid blocking patient-facing flow after session completion.

## Observability

Track:

- Gemini latency by operation.
- Gemini output validation failure rate.
- Clarification rate by question.
- Session completion rate.
- BizCrush job latency.
- BizCrush failure and retry rate.
- Count of high/critical safety signals.

Do not log transcript text or summary text in standard logs.
