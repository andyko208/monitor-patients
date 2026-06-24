import type { BizCrushArchiveClient, ConversationTurn } from "../bizcrush/client.js";
import type { Repositories } from "../db/repositories/index.js";
import type { SafetySignalInput } from "../db/repositories/answerRepository.js";
import type { Session } from "../domain/records.js";
import type { Cadence, Completeness, Question } from "../domain/types.js";
import type { ConversationSummarizer, StructuredAnswerInput } from "../gemini/summarizer.js";
import { getCheckInQuestions } from "../questions/questionSets.js";

export class CheckInError extends Error {
  readonly code: string;
  readonly statusCode: number;
  readonly retryable: boolean;
  constructor(code: string, message: string, statusCode = 400, retryable = false) {
    super(message);
    this.name = "CheckInError";
    this.code = code;
    this.statusCode = statusCode;
    this.retryable = retryable;
  }
}

export type CheckInServiceDeps = {
  repos: Repositories;
  summarize: ConversationSummarizer;
  archive: BizCrushArchiveClient;
  postSessionNotes?: {
    start(sessionId: string, title: string): Promise<void>;
    sendPcm(sessionId: string, chunk: ArrayBuffer): void;
    finalize(sessionId: string): Promise<{
      meetingId: string;
      summaryText: string;
      oneLiner: string;
      utterances: Array<{ text: string; confidence: number | null; speaker: string | null }>;
    }>;
  };
  /** Optional sink for non-fatal archive failures (defaults to no-op). */
  onArchiveError?: (error: Error) => void;
};

export function createCheckInService({
  repos,
  summarize,
  archive,
  postSessionNotes,
  onArchiveError,
}: CheckInServiceDeps) {
  function requireSession(sessionId: string): Session {
    const session = repos.sessions.findById(sessionId);
    if (!session) {
      throw new CheckInError("SESSION_NOT_FOUND", `Session not found: ${sessionId}`, 404);
    }
    return session;
  }

  return {
    create(input: { cadence?: Cadence; patientId?: string | null }): {
      session: Session;
      questions: Question[];
    } {
      const questions = getCheckInQuestions();
      const session = repos.sessions.create({
        cadence: input.cadence ?? "daily",
        patientId: input.patientId ?? null,
        currentQuestionId: questions[0]?.id ?? null,
        status: "active",
      });
      return { session, questions };
    },

    get(sessionId: string): Session {
      return requireSession(sessionId);
    },

    async startPostSessionNotes(sessionId: string): Promise<{ ok: true }> {
      const session = requireSession(sessionId);
      if (!postSessionNotes) {
        throw new CheckInError("BIZCRUSH_STT_UNAVAILABLE", "BizCrush transcription is not configured", 501);
      }
      await postSessionNotes.start(sessionId, `${session.cadence} check-in ${session.id}`);
      return { ok: true };
    },

    sendPostSessionAudio(sessionId: string, chunk: ArrayBuffer): { accepted: true } {
      requireSession(sessionId);
      if (!postSessionNotes) {
        throw new CheckInError("BIZCRUSH_STT_UNAVAILABLE", "BizCrush transcription is not configured", 501);
      }
      postSessionNotes.sendPcm(sessionId, chunk);
      return { accepted: true };
    },

    recordAnswer(
      sessionId: string,
      input: {
        questionId: string;
        answerText: string;
        completeness: Completeness;
        normalizedValue?: string | null;
        safetySignals?: SafetySignalInput[];
      },
    ): { ok: true; remaining: string[] } {
      requireSession(sessionId);
      const questions = getCheckInQuestions();
      const question = questions.find((q) => q.id === input.questionId);
      if (!question) {
        throw new CheckInError(
          "QUESTION_NOT_ACTIVE",
          `Question ${input.questionId} is not part of the check-in set`,
        );
      }
      if (!input.answerText.trim()) {
        throw new CheckInError("TRANSCRIPT_EMPTY", "answerText must not be empty");
      }

      repos.answers.record({
        sessionId,
        questionId: input.questionId,
        answerText: input.answerText,
        completeness: input.completeness,
        normalizedValue: input.normalizedValue ?? null,
        safetySignals: input.safetySignals,
      });

      const answered = new Set(repos.answers.listBySession(sessionId).map((a) => a.questionId));
      const remaining = questions
        .filter((q) => q.required && !answered.has(q.id))
        .map((q) => q.id);

      return { ok: true, remaining };
    },

    /**
     * Completes a session: prefer BizCrush post-session notes when its live STT
     * stream finalized cleanly, otherwise fall back to the Gemini summary path.
     * Marks the session `failed` only if the Gemini fallback also fails.
     */
    async complete(sessionId: string): Promise<{ status: Session["status"]; summary: unknown }> {
      const session = requireSession(sessionId);
      const questions = getCheckInQuestions();
      repos.sessions.update(sessionId, { status: "summarizing" });

      const turns: ConversationTurn[] = repos.transcripts
        .listBySession(sessionId)
        .map((segment) => ({
          speaker: segment.speaker,
          text: segment.text,
        }));

      const answers: StructuredAnswerInput[] = repos.answers
        .listBySession(sessionId)
        .map((answer) => ({
          questionId: answer.questionId,
          prompt: questions.find((q) => q.id === answer.questionId)?.sampleQuestion ?? answer.questionId,
          answerText: answer.answerText,
          completeness: answer.completeness,
        }));

      // Fall back to structured answers as the transcript if no segments stored.
      if (turns.length === 0) {
        for (const answer of answers) {
          turns.push({ speaker: "patient", text: answer.answerText });
        }
      }

      const completedAtStr = new Date().toISOString();
      const durationSecs = Math.max(0, Math.floor(
        (new Date(completedAtStr).getTime() - new Date(session.startedAt).getTime()) / 1000
      ));

      let summaryResult;
      if (postSessionNotes) {
        try {
          const postSession = await postSessionNotes.finalize(sessionId);
          for (const utterance of postSession.utterances) {
            repos.transcripts.append({
              sessionId,
              speaker: "patient",
              text: utterance.text,
              source: "bizcrush_live",
              confidence: utterance.confidence,
            });
          }
          const summary = repos.summaries.create({
            sessionId,
            provider: "bizcrush",
            summaryText: postSession.summaryText,
            shortSummary: postSession.oneLiner,
            duration: durationSecs,
            meetingNotes: null,
            providerRequestId: postSession.meetingId,
          });
          repos.sessions.update(sessionId, {
            status: "completed",
            completedAt: completedAtStr,
          });
          return { status: "completed", summary };
        } catch (error) {
          onArchiveError?.(error as Error);
        }
      }

      try {
        summaryResult = await summarize({ cadence: session.cadence, turns, answers });
      } catch (error) {
        repos.sessions.update(sessionId, {
          status: "failed",
          failureReason: (error as Error).message,
        });
        throw new CheckInError(
          "SUMMARY_UNAVAILABLE",
          `Summary generation failed: ${(error as Error).message}`,
          502,
          true,
        );
      }

      // Best-effort archival to BizCrush — failure here must not fail the check-in.
      let archiveRef: string | null = null;
      try {
        const archived = await archive.archiveSession({
          title: `${session.cadence} check-in ${session.id}`,
          turns,
        });
        archiveRef = archived.meetingId;
      } catch (error) {
        onArchiveError?.(error as Error);
      }

      const summary = repos.summaries.create({
        sessionId,
        provider: "gemini",
        summaryText: summaryResult.summaryText,
        shortSummary: summaryResult.shortSummary,
        duration: durationSecs,
        meetingNotes: null,
        providerRequestId: archiveRef,
      });

      repos.sessions.update(sessionId, {
        status: "completed",
        completedAt: completedAtStr,
      });

      return { status: "completed", summary };
    },
  };
}

export type CheckInService = ReturnType<typeof createCheckInService>;
