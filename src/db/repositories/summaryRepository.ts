import { randomUUID } from "node:crypto";
import type { SessionSummary } from "../../domain/records.js";
import type { Db } from "../database.js";

type SummaryRow = {
  id: string;
  session_id: string;
  provider: string;
  provider_request_id: string | null;
  summary_text: string;
  meeting_notes: string | null;
  duration: number | null;
  short_summary: string | null;
  created_at: string;
};

function mapRow(row: SummaryRow): SessionSummary {
  return {
    id: row.id,
    sessionId: row.session_id,
    provider: row.provider,
    providerRequestId: row.provider_request_id,
    summaryText: row.summary_text,
    meetingNotes: row.meeting_notes,
    duration: row.duration,
    shortSummary: row.short_summary,
    createdAt: row.created_at,
  };
}

export function createSummaryRepository(db: Db) {
  const insertStmt = db.prepare(
    `INSERT INTO session_summaries
       (id, session_id, provider, provider_request_id, summary_text, meeting_notes, duration, short_summary, created_at)
     VALUES (@id, @session_id, @provider, @provider_request_id, @summary_text, @meeting_notes, @duration, @short_summary, @created_at)`,
  );
  const selectStmt = db.prepare(
    `SELECT * FROM session_summaries WHERE session_id = ? ORDER BY created_at DESC LIMIT 1`,
  );

  return {
    create(input: {
      sessionId: string;
      provider: string;
      summaryText: string;
      meetingNotes?: string | null;
      providerRequestId?: string | null;
      duration?: number | null;
      shortSummary?: string | null;
    }): SessionSummary {
      const summary: SessionSummary = {
        id: `sum_${randomUUID()}`,
        sessionId: input.sessionId,
        provider: input.provider,
        providerRequestId: input.providerRequestId ?? null,
        summaryText: input.summaryText,
        meetingNotes: input.meetingNotes ?? null,
        duration: input.duration ?? null,
        shortSummary: input.shortSummary ?? null,
        createdAt: new Date().toISOString(),
      };
      insertStmt.run({
        id: summary.id,
        session_id: summary.sessionId,
        provider: summary.provider,
        provider_request_id: summary.providerRequestId,
        summary_text: summary.summaryText,
        meeting_notes: summary.meetingNotes,
        duration: summary.duration,
        short_summary: summary.shortSummary,
        created_at: summary.createdAt,
      });
      return summary;
    },

    findBySession(sessionId: string): SessionSummary | null {
      const row = selectStmt.get(sessionId) as SummaryRow | undefined;
      return row ? mapRow(row) : null;
    },
  };
}

export type SummaryRepository = ReturnType<typeof createSummaryRepository>;
