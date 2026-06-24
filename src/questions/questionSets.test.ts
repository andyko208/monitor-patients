import { describe, expect, it } from "vitest";
import { checkInQuestions, getCheckInQuestions, validateQuestionSet } from "./questionSets.js";

describe("checkInQuestions", () => {
  it("defines a non-empty, contiguously ordered set", () => {
    const questions = getCheckInQuestions();
    expect(questions.length).toBe(5);
    expect(questions.map((q) => q.order)).toEqual([1, 2, 3, 4, 5]);
  });

  it("asks all five questions in clinical order across cadences", () => {
    const ids = getCheckInQuestions().map((q) => q.id);
    expect(ids).toEqual([
      "daily_chest_pain_or_arrhythmia",
      "daily_medications_taken",
      "daily_shortness_of_breath",
      "weekly_wound_check",
      "monthly_mobility_change",
    ]);
  });

  it("flags the clinical-symptom questions as safety relevant", () => {
    const safety = getCheckInQuestions()
      .filter((q) => q.safetyRelevant)
      .map((q) => q.id);
    expect(safety).toContain("daily_chest_pain_or_arrhythmia");
    expect(safety).toContain("daily_shortness_of_breath");
    expect(safety).toContain("weekly_wound_check");
    expect(safety).not.toContain("monthly_mobility_change");
  });
});

describe("validateQuestionSet", () => {
  it("rejects duplicate question order values", () => {
    expect(() =>
      validateQuestionSet([
        checkInQuestions[0],
        { ...checkInQuestions[1], order: checkInQuestions[0].order },
      ]),
    ).toThrow(/duplicate question order/i);
  });

  it("rejects duplicate question ids", () => {
    expect(() =>
      validateQuestionSet([
        checkInQuestions[0],
        { ...checkInQuestions[1], id: checkInQuestions[0].id },
      ]),
    ).toThrow(/duplicate question id/i);
  });
});
