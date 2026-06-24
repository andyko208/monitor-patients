import { GoogleGenAI } from "@google/genai";
import type { AppEnv } from "../config/env.js";
import type { ConversationTurn } from "../bizcrush/client.js";
import type { Cadence } from "../domain/types.js";

export type StructuredAnswerInput = {
  questionId: string;
  prompt: string;
  answerText: string;
  completeness: string;
};

export type ConversationSummary = {
  summaryText: string;
  shortSummary: string;
  model: string;
};

export type ConversationSummarizer = (input: {
  cadence: Cadence;
  turns: ConversationTurn[];
  answers: StructuredAnswerInput[];
}) => Promise<ConversationSummary>;

const CHECKIN_FOCUS =
  "Summarize this post-surgical cardiac patient check-in as a brief clinical status note covering: " +
  "cardiac symptoms (chest pain/pressure, irregular or racing heartbeat), medication adherence " +
  "(especially aspirin/antiplatelet and heart meds), respiratory status (shortness of breath, " +
  "orthopnea), surgical wound healing and any signs of infection, and mobility/activity change.";

function buildSummaryPrompt(input: {
  cadence: Cadence;
  turns: ConversationTurn[];
  answers: StructuredAnswerInput[];
}): string {
  const transcript = input.turns
    .map((t) => `${t.speaker === "patient" ? "Patient" : "Assistant"}: ${t.text}`)
    .join("\n");
  const answers = input.answers
    .map((a) => `- ${a.prompt}\n  Answer (${a.completeness}): ${a.answerText}`)
    .join("\n");

  return [
    CHECKIN_FOCUS,
    "",
    "Write for the care team. Be concise and factual. Use short labeled lines or bullets.",
    "Explicitly flag any risk signals (e.g. chest pain, arrhythmia, missed critical medication, self-harm language).",
    "Do not diagnose, prescribe, or invent facts not present below. If a field is unknown, say 'not reported'.",
    "",
    "Structured answers recorded during the check-in:",
    answers || "(none recorded)",
    "",
    "Full conversation transcript:",
    transcript || "(no transcript captured)",
  ].join("\n");
}

/**
 * Produces the authoritative clinical summary locally with Gemini from the stored
 * transcript and structured answers. This replaces BizCrush summarization, which
 * cannot summarize text-only conversations.
 */
export function createGeminiSummarizer(env: AppEnv): ConversationSummarizer {
  const ai = new GoogleGenAI({ apiKey: env.gemini.apiKey });
  const model = env.gemini.model;

  return async (input) => {
    const response = await ai.models.generateContent({
      model,
      contents: buildSummaryPrompt(input),
      config: {
        systemInstruction:
          "You are a clinical scribe summarizing a patient check-in for the care team. " +
          "You never diagnose, prescribe, or invent facts. " +
          "You must return a JSON object containing both 'summaryText' (the detailed clinical status note) " +
          "and 'shortSummary' (a 1-2 sentence brief summary of the check-in process).",
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: {
          type: "object",
          required: ["summaryText", "shortSummary"],
          properties: {
            summaryText: {
              type: "string",
              description: "Detailed clinical status note.",
            },
            shortSummary: {
              type: "string",
              description: "A brief 1-2 sentence summary of the check-in process.",
            },
          },
        },
      },
    });

    const responseText = (response.text ?? "").trim();
    if (!responseText) {
      throw new Error("Gemini returned an empty summary response");
    }

    try {
      const parsed = JSON.parse(responseText) as { summaryText: string; shortSummary: string };
      if (typeof parsed.summaryText !== "string" || typeof parsed.shortSummary !== "string") {
        throw new Error("Gemini returned invalid summary fields");
      }
      return {
        summaryText: parsed.summaryText.trim(),
        shortSummary: parsed.shortSummary.trim(),
        model,
      };
    } catch (e) {
      throw new Error(`Failed to parse Gemini summary JSON: ${(e as Error).message}`);
    }
  };
}
