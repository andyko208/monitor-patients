import { describe, expect, it } from "vitest";
import { buildLiveSystemInstruction } from "./promptBuilder.js";
import { completeSessionFunction, recordAnswerFunction } from "./tools.js";
import { getCheckInQuestions } from "../questions/questionSets.js";

describe("check-in tools", () => {
  it("declares record_answer with the required answer fields", () => {
    expect(recordAnswerFunction.name).toBe("record_answer");
    const required = recordAnswerFunction.parameters?.required ?? [];
    expect(required).toEqual(expect.arrayContaining(["questionId", "answerText", "completeness"]));
  });

  it("declares complete_session", () => {
    expect(completeSessionFunction.name).toBe("complete_session");
    expect(completeSessionFunction.description).toContain("After the tool response");
  });
});

describe("buildLiveSystemInstruction", () => {
  it("embeds the check-in questions and the core safety rules", () => {
    const instruction = buildLiveSystemInstruction({
      cadence: "daily",
      questions: getCheckInQuestions(),
    });

    expect(instruction).toContain("daily_medications_taken");
    expect(instruction).toContain("Do not diagnose");
    expect(instruction).toContain("record_answer");
    expect(instruction).toContain("complete_session");
  });
});
