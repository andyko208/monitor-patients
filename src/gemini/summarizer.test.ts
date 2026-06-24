import { afterEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();
vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent };
  },
}));

import type { AppEnv } from "../config/env.js";
import { createGeminiSummarizer } from "./summarizer.js";

const env = { gemini: { apiKey: "k", model: "gemini-2.5-flash" } } as unknown as AppEnv;

const input = {
  cadence: "daily" as const,
  turns: [
    { speaker: "patient" as const, text: "Took all my meds." },
    { speaker: "agent" as const, text: "Any chest pain?" },
  ],
  answers: [
    {
      questionId: "daily_medications_taken",
      prompt: "Did you take your meds?",
      answerText: "Yes, all of them.",
      completeness: "complete",
    },
  ],
};

describe("createGeminiSummarizer", () => {
  afterEach(() => {
    generateContent.mockReset();
  });

  it("builds a prompt from transcript + answers and returns the summary text", async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({ summaryText: "Patient stable.", shortSummary: "Patient is doing fine." }) });
    const summarize = createGeminiSummarizer(env);

    const result = await summarize(input);

    expect(result).toEqual({ summaryText: "Patient stable.", shortSummary: "Patient is doing fine.", model: "gemini-2.5-flash" });
    const call = generateContent.mock.calls[0][0];
    expect(call.model).toBe("gemini-2.5-flash");
    expect(call.contents).toContain("Patient: Took all my meds.");
    expect(call.contents).toContain("Did you take your meds?");
    expect(call.config.systemInstruction).toMatch(/clinical scribe/i);
  });

  it("throws when the model returns an empty summary", async () => {
    generateContent.mockResolvedValue({ text: "   " });
    const summarize = createGeminiSummarizer(env);
    await expect(summarize(input)).rejects.toThrow(/empty summary/i);
  });
});
