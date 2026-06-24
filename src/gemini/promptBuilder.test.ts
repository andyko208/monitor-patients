import { describe, expect, it } from "vitest";
import { getCheckInQuestions } from "../questions/questionSets.js";
import { buildGeminiIntakePrompt } from "./promptBuilder.js";

describe("buildGeminiIntakePrompt", () => {
  it("builds a Gemini prompt contract with questions and structured output instructions", () => {
    const questions = getCheckInQuestions();
    const prompt = buildGeminiIntakePrompt({
      cadence: "daily",
      questions,
    });

    expect(prompt.systemInstruction).toContain("patient check-in conversation assistant");
    expect(prompt.systemInstruction).toContain("Do not diagnose");
    expect(prompt.questions).toEqual(questions);
    expect(prompt.responseSchema.required).toContain("nextQuestionId");
    expect(prompt.responseSchema.required).toContain("structuredAnswer");
  });
});
