import type { Repositories } from "../db/repositories/index.js";
import { getCheckInQuestions } from "../questions/questionSets.js";
import type { SafetySignal, Session, TranscriptSegment } from "./records.js";
import type { Completeness } from "./types.js";

export type DashboardSessionView = {
  sessionId: string;
  patientId: string | null;
  cadence: Session["cadence"];
  status: Session["status"];
  startedAt: string;
  completedAt: string | null;
  questionsAndAnswers: Array<{
    questionId: string;
    prompt: string;
    answerText: string;
    completeness: Completeness;
  }>;
  transcript: TranscriptSegment[];
  safetySignals: SafetySignal[];
  summary: {
    summaryText: string;
    shortSummary: string | null;
    duration: number | null;
    meetingNotes: string | null;
  } | null;
};

/**
 * Composes the normalized, UI-facing payload from internal records only — no
 * Gemini or BizCrush response shapes leak through.
 */
export function composeDashboardReadModel(
  repos: Repositories,
  sessionId: string,
): DashboardSessionView | null {
  const session = repos.sessions.findById(sessionId);
  if (!session) {
    return null;
  }

  const questions = getCheckInQuestions();
  const promptById = new Map(questions.map((q) => [q.id, q.sampleQuestion]));
  const answers = repos.answers.listBySession(sessionId);
  const summary = repos.summaries.findBySession(sessionId);

  return {
    sessionId: session.id,
    patientId: session.patientId,
    cadence: session.cadence,
    status: session.status,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    questionsAndAnswers: answers.map((answer) => ({
      questionId: answer.questionId,
      prompt: promptById.get(answer.questionId) ?? answer.questionId,
      answerText: answer.answerText,
      completeness: answer.completeness,
    })),
    transcript: repos.transcripts.listBySession(sessionId),
    safetySignals: repos.answers.listSignalsBySession(sessionId),
    summary: summary
      ? {
          summaryText: summary.summaryText,
          shortSummary: summary.shortSummary,
          duration: summary.duration,
          meetingNotes: summary.meetingNotes,
        }
      : null,
  };
}
