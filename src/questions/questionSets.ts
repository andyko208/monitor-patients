import { z } from "zod";
import { type Question, questionSchema } from "../domain/types.js";

/**
 * The questions asked in a single patient check-in conversation, configured as
 * data (not hardcoded in the Gemini prompt). Each question carries its clinical
 * `cadence` as a label; the "Start conversation" flow asks all of them in
 * `order`. Extend this list without touching agent logic.
 */
export const checkInQuestions: Question[] = [
  {
    id: "daily_chest_pain_or_arrhythmia",
    cadence: "daily",
    order: 1,
    category:
      "Ask whether the patient has chest pain/pressure or an irregular or racing heartbeat today.",
    sampleQuestion:
      "Do you have any chest pain or tightness today? Has your heart been racing or beating irregularly?",
    answerType: "yes_no_detail",
    required: true,
    safetyRelevant: true,
  },
  {
    id: "daily_medications_taken",
    cadence: "daily",
    order: 2,
    category:
      "Ask whether the patient took all of today's medications (esp. aspirin/antiplatelet and heart meds).",
    sampleQuestion:
      "Have you taken all of today's medications, especially your aspirin and heart medication?",
    answerType: "yes_no_detail",
    required: true,
    safetyRelevant: true,
  },
  {
    id: "daily_shortness_of_breath",
    cadence: "daily",
    order: 3,
    category:
      "Ask whether the patient is more short of breath than usual (including lying down or at night).",
    sampleQuestion:
      "Are you more short of breath than usual? Have you had trouble breathing when lying down or woken up gasping at night?",
    answerType: "yes_no_detail",
    required: true,
    safetyRelevant: true,
  },
  {
    id: "weekly_wound_check",
    cadence: "weekly",
    order: 4,
    category: "Ask about the condition of the surgical wounds or any signs of infection.",
    sampleQuestion:
      "How do your surgical wounds look? Any redness, swelling, discharge, or increased pain?",
    answerType: "yes_no_detail",
    required: true,
    safetyRelevant: true,
  },
  {
    id: "monthly_mobility_change",
    cadence: "monthly",
    order: 5,
    category: "Ask whether the patient's mobility/activity has improved or worsened since last month.",
    sampleQuestion: "Compared to last month, is moving around or walking easier or harder for you?",
    answerType: "scale",
    required: true,
    safetyRelevant: false,
  },
];

/**
 * Validates a question list: rejects duplicate ids and duplicate order values,
 * then returns a new array sorted by `order`. Never mutates input.
 */
export function validateQuestionSet(questions: Question[]): Question[] {
  const parsedQuestions = z.array(questionSchema).parse(questions);
  const seenIds = new Set<string>();
  const seenOrders = new Set<number>();

  for (const question of parsedQuestions) {
    if (seenIds.has(question.id)) {
      throw new Error(`Duplicate question id: ${question.id}`);
    }

    if (seenOrders.has(question.order)) {
      throw new Error(`Duplicate question order: ${question.order}`);
    }

    seenIds.add(question.id);
    seenOrders.add(question.order);
  }

  return [...parsedQuestions].sort((a, b) => a.order - b.order);
}

/** Returns the validated, ordered set of check-in questions. */
export function getCheckInQuestions(): Question[] {
  return validateQuestionSet(checkInQuestions);
}
