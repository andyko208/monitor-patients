import { z } from "zod";

/**
 * Canonical domain vocabulary for the patient voice check-in pipeline.
 *
 * Zod schemas are the single source of truth; TypeScript types are inferred so
 * the runtime contract and the compile-time contract can never drift apart.
 */

export const cadenceSchema = z.enum(["onboarding", "daily", "weekly", "monthly"]);
export type Cadence = z.infer<typeof cadenceSchema>;

export const answerTypeSchema = z.enum(["structured", "yes_no_detail", "open", "scale"]);
export type AnswerType = z.infer<typeof answerTypeSchema>;

export const completenessSchema = z.enum([
  "complete",
  "needs_clarification",
  "skipped",
  "needs_review",
]);
export type Completeness = z.infer<typeof completenessSchema>;

/**
 * Backend session status. Gemini Live owns conversational turn-taking, so the
 * granular per-turn states from the early specs collapse into this set.
 */
export const sessionStatusSchema = z.enum([
  "created",
  "active",
  "summarizing",
  "completed",
  "failed",
]);
export type SessionStatus = z.infer<typeof sessionStatusSchema>;

export const questionSchema = z.object({
  id: z.string().min(1),
  cadence: cadenceSchema,
  order: z.number().int().positive(),
  category: z.string().min(1),
  sampleQuestion: z.string().min(1),
  answerType: answerTypeSchema,
  required: z.boolean().default(true),
  safetyRelevant: z.boolean().default(false),
});
export type Question = z.infer<typeof questionSchema>;
