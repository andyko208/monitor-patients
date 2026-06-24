import { randomUUID } from "node:crypto";
import type { Session } from "../../domain/records.js";
import type { Cadence, SessionStatus } from "../../domain/types.js";
import type { Db } from "../database.js";

type SessionRow = {
  id: string;
  patient_id: string | null;
  cadence: string;
  status: string;
  current_question_id: string | null;
  started_at: string;
  completed_at: string | null;
  failure_reason: string | null;
};

function mapRow(row: SessionRow): Session {
  return {
    id: row.id,
    patientId: row.patient_id,
    cadence: row.cadence as Cadence,
    status: row.status as SessionStatus,
    currentQuestionId: row.current_question_id,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    failureReason: row.failure_reason,
  };
}

export type SessionPatch = Partial<
  Pick<Session, "status" | "currentQuestionId" | "completedAt" | "failureReason">
>;

export function createSessionRepository(db: Db) {
  const insertStmt = db.prepare(
    `INSERT INTO sessions (id, patient_id, cadence, status, current_question_id, started_at)
     VALUES (@id, @patient_id, @cadence, @status, @current_question_id, @started_at)`,
  );
  const selectStmt = db.prepare(`SELECT * FROM sessions WHERE id = ?`);
  const updateStmt = db.prepare(
    `UPDATE sessions
        SET status = @status,
            current_question_id = @current_question_id,
            completed_at = @completed_at,
            failure_reason = @failure_reason
      WHERE id = @id`,
  );

  function findById(id: string): Session | null {
    const row = selectStmt.get(id) as SessionRow | undefined;
    return row ? mapRow(row) : null;
  }

  return {
    create(input: {
      cadence: Cadence;
      patientId?: string | null;
      currentQuestionId?: string | null;
      status?: SessionStatus;
    }): Session {
      const session: Session = {
        id: `ses_${randomUUID()}`,
        patientId: input.patientId ?? null,
        cadence: input.cadence,
        status: input.status ?? "created",
        currentQuestionId: input.currentQuestionId ?? null,
        startedAt: new Date().toISOString(),
        completedAt: null,
        failureReason: null,
      };
      insertStmt.run({
        id: session.id,
        patient_id: session.patientId,
        cadence: session.cadence,
        status: session.status,
        current_question_id: session.currentQuestionId,
        started_at: session.startedAt,
      });
      return session;
    },

    findById,

    /** Immutable update: reads current, merges the patch, writes a new row state. */
    update(id: string, patch: SessionPatch): Session {
      const current = findById(id);
      if (!current) {
        throw new Error(`Session not found: ${id}`);
      }
      const next: Session = { ...current, ...patch };
      updateStmt.run({
        id: next.id,
        status: next.status,
        current_question_id: next.currentQuestionId,
        completed_at: next.completedAt,
        failure_reason: next.failureReason,
      });
      return next;
    },
  };
}

export type SessionRepository = ReturnType<typeof createSessionRepository>;
