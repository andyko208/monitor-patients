import { randomUUID } from "node:crypto";
import type { SafetySignal, Severity, StructuredAnswer } from "../../domain/records.js";
import type { Completeness } from "../../domain/types.js";
import type { Db } from "../database.js";

type AnswerRow = {
  id: string;
  session_id: string;
  question_id: string;
  answer_text: string;
  normalized_value: string | null;
  completeness: string;
  created_at: string;
};

type SignalRow = {
  id: string;
  session_id: string;
  question_id: string | null;
  type: string;
  severity: string;
  label: string;
  evidence: string | null;
  created_at: string;
};

function mapAnswer(row: AnswerRow): StructuredAnswer {
  return {
    id: row.id,
    sessionId: row.session_id,
    questionId: row.question_id,
    answerText: row.answer_text,
    normalizedValue: row.normalized_value,
    completeness: row.completeness as Completeness,
    createdAt: row.created_at,
  };
}

function mapSignal(row: SignalRow): SafetySignal {
  return {
    id: row.id,
    sessionId: row.session_id,
    questionId: row.question_id,
    type: row.type,
    severity: row.severity as Severity,
    label: row.label,
    evidence: row.evidence,
    createdAt: row.created_at,
  };
}

export type SafetySignalInput = {
  type: string;
  severity: Severity;
  label: string;
  evidence?: string | null;
};

export function createAnswerRepository(db: Db) {
  const insertAnswer = db.prepare(
    `INSERT INTO structured_answers
       (id, session_id, question_id, answer_text, normalized_value, completeness, created_at)
     VALUES (@id, @session_id, @question_id, @answer_text, @normalized_value, @completeness, @created_at)`,
  );
  const insertSignal = db.prepare(
    `INSERT INTO safety_signals
       (id, session_id, question_id, type, severity, label, evidence, created_at)
     VALUES (@id, @session_id, @question_id, @type, @severity, @label, @evidence, @created_at)`,
  );
  const listAnswers = db.prepare(
    `SELECT * FROM structured_answers WHERE session_id = ? ORDER BY created_at ASC`,
  );
  const listSignals = db.prepare(
    `SELECT * FROM safety_signals WHERE session_id = ? ORDER BY created_at ASC`,
  );

  return {
    /** Records an answer and any safety signals atomically. */
    record(input: {
      sessionId: string;
      questionId: string;
      answerText: string;
      completeness: Completeness;
      normalizedValue?: string | null;
      safetySignals?: SafetySignalInput[];
    }): StructuredAnswer {
      const now = new Date().toISOString();
      const answer: StructuredAnswer = {
        id: `ans_${randomUUID()}`,
        sessionId: input.sessionId,
        questionId: input.questionId,
        answerText: input.answerText,
        normalizedValue: input.normalizedValue ?? null,
        completeness: input.completeness,
        createdAt: now,
      };

      const persist = db.transaction(() => {
        insertAnswer.run({
          id: answer.id,
          session_id: answer.sessionId,
          question_id: answer.questionId,
          answer_text: answer.answerText,
          normalized_value: answer.normalizedValue,
          completeness: answer.completeness,
          created_at: answer.createdAt,
        });
        for (const signal of input.safetySignals ?? []) {
          insertSignal.run({
            id: `sig_${randomUUID()}`,
            session_id: input.sessionId,
            question_id: input.questionId,
            type: signal.type,
            severity: signal.severity,
            label: signal.label,
            evidence: signal.evidence ?? null,
            created_at: now,
          });
        }
      });
      persist();

      return answer;
    },

    listBySession(sessionId: string): StructuredAnswer[] {
      return (listAnswers.all(sessionId) as AnswerRow[]).map(mapAnswer);
    },

    listSignalsBySession(sessionId: string): SafetySignal[] {
      return (listSignals.all(sessionId) as SignalRow[]).map(mapSignal);
    },
  };
}

export type AnswerRepository = ReturnType<typeof createAnswerRepository>;
