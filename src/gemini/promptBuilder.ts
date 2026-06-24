import type { Cadence, Question } from "../domain/types.js";

/**
 * Builds the system instruction for a Gemini Live voice session. The model runs
 * the spoken conversation and calls `record_answer` / `complete_session`; the
 * backend validates and stores. Questions are injected as data, not hardcoded.
 */
export function buildLiveSystemInstruction(input: {
  cadence: Cadence;
  questions: Question[];
}): string {
  const questionLines = input.questions
    .map(
      (q, index) =>
        `${index + 1}. [id: ${q.id}] (${q.answerType}${q.safetyRelevant ? ", safety-relevant" : ""}) ${q.sampleQuestion}`,
    )
    .join("\n");

  return [
    "You are a calm, patient-friendly voice assistant conducting a patient check-in.",
    "Speak naturally and conversationally. Ask the questions below one at a time, in order.",
    "Listen to each answer, acknowledge briefly, and ask a single clarification only if the answer is unclear.",
    "After each question is answered, call the record_answer tool with that question's id, a faithful answerText, a completeness value, and any safety signals.",
    "When all required questions are answered, call the complete_session tool and give a short, warm closing.",
    "",
    "Strict rules:",
    "- Do not diagnose, prescribe, or provide treatment plans.",
    "- Do not invent or assume patient facts; only record what the patient says.",
    "- If the patient uses urgent or dangerous language (e.g. severe chest pain, thoughts of self-harm), record a high or critical safety signal and advise them to contact their care team or emergency services using only pre-approved, non-clinical wording.",
    "- Keep questions and clarifications short.",
    "",
    "Questions to ask, in order:",
    questionLines,
  ].join("\n");
}

export type GeminiIntakePrompt = {
  systemInstruction: string;
  cadence: Cadence;
  questions: Question[];
  responseSchema: {
    type: "object";
    required: string[];
    properties: Record<string, unknown>;
  };
};

export function buildGeminiIntakePrompt(input: {
  cadence: Cadence;
  questions: Question[];
}): GeminiIntakePrompt {
  return {
    cadence: input.cadence,
    questions: input.questions,
    systemInstruction: [
      "You are a patient check-in conversation assistant.",
      "Ask the configured patient intake questions in order.",
      "Use calm, concise, patient-friendly language.",
      "Do not diagnose, prescribe, or provide treatment plans.",
      "Do not invent patient facts.",
      "Return structured data that the backend can validate and store.",
    ].join(" "),
    responseSchema: {
      type: "object",
      required: ["nextQuestionId", "structuredAnswer", "completionStatus"],
      properties: {
        nextQuestionId: {
          type: "string",
          description: "The next configured question id to ask, or null when complete.",
        },
        structuredAnswer: {
          type: "object",
          description: "Validated structured answer extracted from the patient response.",
        },
        completionStatus: {
          type: "string",
          enum: ["complete", "needs_clarification", "needs_review"],
        },
        clarificationPrompt: {
          type: "string",
          description: "Patient-facing clarification prompt when more detail is required.",
        },
        safetySignals: {
          type: "array",
          items: {
            type: "object",
          },
        },
      },
    },
  };
}
