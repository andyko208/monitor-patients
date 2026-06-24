# Daily, Weekly, and Monthly Question Cadence Spec

## Purpose

Define how the backend selects and runs recurring patient question sets without creating separate agents for each cadence.

## Core Principle

Use one conversation engine and separate versioned question sets. Cadence is configuration, not a separate agent runtime.

## Cadence Types

### Daily Check-In

Goal: capture short, current-state signals.

Recommended questions:

1. `daily_overall_status`: "How are you feeling today?"
2. `daily_symptoms`: "Are you experiencing any symptoms or changes since your last check-in?"
3. `daily_medication`: "Did you take your medications as prescribed today?"
4. `daily_barriers`: "Was anything difficult about following your care plan today?"
5. `daily_safety`: "Is there anything urgent or concerning you want your care team to know?"

Completion target: under 3 minutes.

### Weekly Review

Goal: capture trends, blockers, and progress.

Recommended questions:

1. `weekly_trend`: "Looking back over the past week, what changed in your health or routine?"
2. `weekly_symptom_pattern`: "Did you notice any symptom patterns or recurring issues?"
3. `weekly_adherence`: "How consistently were you able to follow your care plan this week?"
4. `weekly_side_effects`: "Did you notice any medication side effects or concerns?"
5. `weekly_support`: "What support would help you most next week?"
6. `weekly_safety`: "Is there anything your care team should review soon?"

Completion target: under 7 minutes.

### Monthly Review

Goal: capture longitudinal summary material.

Recommended questions:

1. `monthly_overall`: "How would you summarize your health over the past month?"
2. `monthly_major_changes`: "Were there any major changes in symptoms, medication, appointments, or routine?"
3. `monthly_goals`: "What progress did you make toward your health goals?"
4. `monthly_challenges`: "What were the biggest challenges this month?"
5. `monthly_care_team_questions`: "What questions or topics should your care team review?"
6. `monthly_priorities`: "What should be the priority for the next month?"

Completion target: under 12 minutes.

## Question Definition Schema

```ts
type QuestionDefinition = {
  id: string;
  cadence: "daily" | "weekly" | "monthly";
  version: number;
  order: number;
  prompt: string;
  expectedAnswerShape: "short_text" | "long_text" | "number" | "yes_no" | "choice" | "multi_choice";
  required: boolean;
  safetyRelevant: boolean;
  allowClarification: boolean;
  maxClarifications: number;
  completionRules: {
    minWords?: number;
    requiresDirectAnswer?: boolean;
    allowSkip?: boolean;
  };
};
```

## Clarification Policy

For each question:

- Ask at most one clarification in V1 unless the question is safety-critical.
- Do not repeatedly pressure the patient.
- If the patient declines to answer, mark `skipped` when allowed.
- If a required answer remains unclear, mark `needs_review` and continue when safe.

## Safety Policy

Any question can produce a safety signal. Safety-relevant questions should be checked more strictly.

For V1, safety handling should be limited to:

- Detecting concerning language.
- Flagging severity.
- Storing evidence.
- Marking for review.

The AI agent should not provide emergency medical instructions beyond pre-approved static copy configured by the product/compliance team.

## Scheduling Model

```ts
type CheckInSchedule = {
  patientId: string;
  cadence: "daily" | "weekly" | "monthly";
  timezone: string;
  active: boolean;
  preferredLocalTime?: string;
  nextDueAt: string;
  lastCompletedAt?: string;
};
```

MVP can create sessions on demand. Scheduled reminders can be added later through a job queue or workflow engine.

## Versioning

Question sets must be versioned. A session should always reference the exact `questionSetId` and version used when the session began. Do not mutate completed session context when questions change later.

## Acceptance Criteria

- Backend can load active questions by cadence.
- Backend can preserve question-set version per session.
- Backend can advance through questions in configured order.
- Backend can ask a bounded clarification.
- Backend can complete even when optional questions are skipped.
- Backend can mark required unclear answers as `needs_review`.
