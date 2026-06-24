import { randomUUID } from "node:crypto";
import type { Speaker, TranscriptSegment } from "../../domain/records.js";
import type { Db } from "../database.js";

type TranscriptRow = {
  id: string;
  session_id: string;
  question_id: string | null;
  speaker: string;
  text: string;
  source: string;
  confidence: number | null;
  created_at: string;
};

function mapRow(row: TranscriptRow): TranscriptSegment {
  return {
    id: row.id,
    sessionId: row.session_id,
    questionId: row.question_id,
    speaker: row.speaker as Speaker,
    text: row.text,
    source: row.source,
    confidence: row.confidence,
    createdAt: row.created_at,
  };
}

export function createTranscriptRepository(db: Db) {
  const insertStmt = db.prepare(
    `INSERT INTO transcript_segments
       (id, session_id, question_id, speaker, text, source, confidence, created_at)
     VALUES (@id, @session_id, @question_id, @speaker, @text, @source, @confidence, @created_at)`,
  );
  const listStmt = db.prepare(
    `SELECT * FROM transcript_segments WHERE session_id = ? ORDER BY created_at ASC`,
  );

  return {
    append(input: {
      sessionId: string;
      speaker: Speaker;
      text: string;
      source: string;
      questionId?: string | null;
      confidence?: number | null;
    }): TranscriptSegment {
      const segment: TranscriptSegment = {
        id: `trs_${randomUUID()}`,
        sessionId: input.sessionId,
        questionId: input.questionId ?? null,
        speaker: input.speaker,
        text: input.text,
        source: input.source,
        confidence: input.confidence ?? null,
        createdAt: new Date().toISOString(),
      };
      insertStmt.run({
        id: segment.id,
        session_id: segment.sessionId,
        question_id: segment.questionId,
        speaker: segment.speaker,
        text: segment.text,
        source: segment.source,
        confidence: segment.confidence,
        created_at: segment.createdAt,
      });
      return segment;
    },

    listBySession(sessionId: string): TranscriptSegment[] {
      return (listStmt.all(sessionId) as TranscriptRow[]).map(mapRow);
    },
  };
}

export type TranscriptRepository = ReturnType<typeof createTranscriptRepository>;
