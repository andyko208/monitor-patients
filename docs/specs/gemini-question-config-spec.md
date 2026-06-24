# Gemini Question Configuration Spec

## Purpose

Define the initial configuration layer that lets the backend talk to Gemini and send a controlled set of patient-facing prompts. This is the first executable configuration surface before the full conversation pipeline is implemented.

## Implemented Files

- `src/config/env.ts`: validates required runtime environment variables.
- `src/questions/intakeQuestions.ts`: defines the initial structured patient intake question set.
- `src/gemini/promptBuilder.ts`: builds the Gemini prompt contract and structured response schema.
- `src/gemini/client.ts`: creates the Gemini SDK client from validated environment config.

## Initial Intake Question Shape

```ts
type IntakeQuestion = {
  id: string;
  order: number;
  category: string;
  answerType: "structured" | "free_text" | "yes_no" | "numeric";
  purpose: string;
  required: boolean;
};
```

The current initial questions are:

1. Establish diagnosis and date of surgery.
2. Establish full medication list and refill timing/source.
3. Establish home equipment, baseline weight, and emergency contact.

## Gemini Prompt Contract

The backend builds a Gemini prompt package with:

- `systemInstruction`: stable behavior rules for the patient check-in assistant.
- `cadence`: currently `initial_intake`, later `daily`, `weekly`, or `monthly`.
- `questions`: validated ordered question config.
- `responseSchema`: the backend-side schema Gemini output should satisfy.

Gemini should return:

- `nextQuestionId`
- `structuredAnswer`
- `completionStatus`
- optional `clarificationPrompt`
- optional `safetySignals`

## Environment Variables

Required:

- `GEMINI_API_KEY`
- `GEMINI_MODEL`
- `BIZCRUSH_API_KEY`
- `BIZCRUSH_BASE_URL`
- `SESSION_SECRET`

Optional:

- `GEMINI_LIVE_MODEL`
- `GEMINI_ENABLE_LIVE_API`
- `GEMINI_EPHEMERAL_TOKEN_TTL_SECONDS`

## Validation Rules

- Question IDs must be unique.
- Question order values must be unique.
- Questions are sorted by `order` before use.
- Missing `GEMINI_API_KEY` fails startup.
- Invalid `BIZCRUSH_BASE_URL` fails startup.

## Verification

Run:

```bash
npm test
npm run typecheck
```

Expected:

- Question config tests pass.
- Env validation tests pass.
- Prompt builder tests pass.
- TypeScript compiles with no errors.
