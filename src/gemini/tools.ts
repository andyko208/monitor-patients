import { type FunctionDeclaration, Type } from "@google/genai";

/**
 * Tools the Live model uses to report results back to the backend. The model
 * runs the conversation; these calls are how the backend stays the source of
 * truth for validation and storage. The browser relays each call to the API.
 */

export const recordAnswerFunction: FunctionDeclaration = {
  name: "record_answer",
  description:
    "Record the patient's answer to the current question. Call this once per question after the patient has answered.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      questionId: {
        type: Type.STRING,
        description: "The id of the configured question being answered.",
      },
      answerText: {
        type: Type.STRING,
        description: "A concise, faithful summary of the patient's answer in their own meaning.",
      },
      completeness: {
        type: Type.STRING,
        enum: ["complete", "needs_clarification", "skipped", "needs_review"],
        description: "Whether the answer sufficiently addresses the question.",
      },
      normalizedValue: {
        type: Type.STRING,
        description:
          "Optional normalized value (e.g. 'yes', 'no', a number, or a short structured string).",
      },
      safetySignals: {
        type: Type.ARRAY,
        description: "Risk flags detected in the answer. Empty if none.",
        items: {
          type: Type.OBJECT,
          properties: {
            type: {
              type: Type.STRING,
              enum: ["symptom", "medication", "mood", "adherence", "urgent_language", "other"],
            },
            severity: {
              type: Type.STRING,
              enum: ["low", "medium", "high", "critical"],
            },
            label: { type: Type.STRING },
            evidence: { type: Type.STRING },
          },
          required: ["type", "severity", "label"],
        },
      },
    },
    required: ["questionId", "answerText", "completeness"],
  },
};

export const completeSessionFunction: FunctionDeclaration = {
  name: "complete_session",
  description:
    "Call this once every required question has been answered to finish the check-in. After the tool response, briefly acknowledge the patient's final answer and give a short, warm closing. Takes no arguments.",
  parameters: {
    type: Type.OBJECT,
    properties: {},
  },
};

export const checkInTools = [
  { functionDeclarations: [recordAnswerFunction, completeSessionFunction] },
];
