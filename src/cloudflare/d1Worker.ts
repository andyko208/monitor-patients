import { getCheckInQuestions } from "../questions/questionSets.js";
import { issueLiveToken } from "../gemini/liveTokens.js";
import { createGeminiSummarizer } from "../gemini/summarizer.js";
import type { AppEnv } from "../config/env.js";
import type { Cadence, Completeness } from "../domain/types.js";
import type { Speaker } from "../domain/records.js";

type D1Result<T> = { results?: T[] };
type D1PreparedStatement = {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<D1Result<T>>;
  run(): Promise<unknown>;
};
type D1Database = {
  prepare(sql: string): D1PreparedStatement;
  batch<T = unknown>(statements: D1PreparedStatement[]): Promise<T[]>;
};

type Env = {
  DB: D1Database;
  ASSETS: { fetch(request: Request): Promise<Response> };
  GEMINI_API_KEY: string;
  GEMINI_MODEL: string;
  GEMINI_LIVE_MODEL: string;
  GEMINI_ENABLE_LIVE_API: string;
  GEMINI_EPHEMERAL_TOKEN_TTL_SECONDS: string;
  BIZCRUSH_API_KEY?: string;
  BIZCRUSH_BASE_URL: string;
  BIZCRUSH_TIMEOUT_MS: string;
  SESSION_SECRET: string;
  FIELD_ENCRYPTION_KEY?: string;
};

// Compatibility export for the abandoned container deploy attempt. Cloudflare
// will reject a new version if a previously migrated Durable Object class
// disappears. This class is not bound or used by the D1 Worker.
export class MonitorPatientsContainer {
  fetch(): Response {
    return new Response("Container runtime is disabled for this deployment.", { status: 410 });
  }
}

type SessionRow = {
  id: string;
  patient_id: string | null;
  cadence: Cadence;
  status: string;
  current_question_id: string | null;
  started_at: string;
  completed_at: string | null;
  failure_reason: string | null;
};

type TranscriptRow = {
  id: string;
  session_id: string;
  question_id: string | null;
  speaker: Speaker;
  text: string;
  source: string;
  confidence: number | null;
  created_at: string;
};

type AnswerRow = {
  id: string;
  session_id: string;
  question_id: string;
  answer_text: string;
  normalized_value: string | null;
  completeness: Completeness;
  created_at: string;
};

type SignalRow = {
  id: string;
  session_id: string;
  question_id: string | null;
  type: string;
  severity: "low" | "medium" | "high" | "critical";
  label: string;
  evidence: string | null;
  created_at: string;
};

type SummaryRow = {
  summary_text: string;
  meeting_notes: string | null;
};

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

function appEnv(env: Env): AppEnv {
  return {
    nodeEnv: "production",
    server: {
      port: 3000,
      baseUrl: "",
      sessionSecret: env.SESSION_SECRET,
    },
    gemini: {
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      liveModel: env.GEMINI_LIVE_MODEL,
      liveApiEnabled: env.GEMINI_ENABLE_LIVE_API === "true",
      ephemeralTokenTtlSeconds: Number(env.GEMINI_EPHEMERAL_TOKEN_TTL_SECONDS || 900),
    },
    bizcrush: {
      apiKey: env.BIZCRUSH_API_KEY ?? "",
      baseUrl: env.BIZCRUSH_BASE_URL,
      timeoutMs: Number(env.BIZCRUSH_TIMEOUT_MS || 30000),
    },
    storage: {
      databaseUrl: "d1",
      redisUrl: undefined,
      fieldEncryptionKey: env.FIELD_ENCRYPTION_KEY,
    },
  };
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

async function readJson<T>(request: Request): Promise<T> {
  try {
    return (await request.json()) as T;
  } catch {
    throw new HttpError(400, "INVALID_JSON", "Request body must be valid JSON.");
  }
}

async function requireSession(db: D1Database, sessionId: string): Promise<SessionRow> {
  const row = await db.prepare("SELECT * FROM sessions WHERE id = ?").bind(sessionId).first<SessionRow>();
  if (!row) throw new HttpError(404, "SESSION_NOT_FOUND", `Session not found: ${sessionId}`);
  return row;
}

async function createCheckIn(request: Request, env: Env): Promise<Response> {
  const body = await readJson<{ cadence?: Cadence; patientId?: string | null }>(request);
  const questions = getCheckInQuestions();
  const session = {
    id: `ses_${crypto.randomUUID()}`,
    patientId: body.patientId ?? null,
    cadence: body.cadence ?? "daily",
    status: "active",
    currentQuestionId: questions[0]?.id ?? null,
    startedAt: new Date().toISOString(),
  };

  await env.DB.prepare(
    `INSERT INTO sessions (id, patient_id, cadence, status, current_question_id, started_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      session.id,
      session.patientId,
      session.cadence,
      session.status,
      session.currentQuestionId,
      session.startedAt,
    )
    .run();

  return json({ sessionId: session.id, status: session.status, questions }, 201);
}

async function recordTranscript(request: Request, env: Env, sessionId: string): Promise<Response> {
  await requireSession(env.DB, sessionId);
  const body = await readJson<{
    speaker?: Speaker;
    text?: string;
    source?: string;
    questionId?: string | null;
    confidence?: number | null;
  }>(request);
  if (body.speaker !== "agent" && body.speaker !== "patient") {
    throw new HttpError(400, "INVALID_SPEAKER", "speaker must be agent or patient.");
  }
  const text = body.text?.trim();
  if (!text) throw new HttpError(400, "TRANSCRIPT_EMPTY", "text must not be empty.");

  const id = `trs_${crypto.randomUUID()}`;
  await env.DB.prepare(
    `INSERT INTO transcript_segments
       (id, session_id, question_id, speaker, text, source, confidence, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      sessionId,
      body.questionId ?? null,
      body.speaker,
      text,
      body.source ?? "gemini_live",
      body.confidence ?? null,
      new Date().toISOString(),
    )
    .run();
  return json({ transcriptSegmentId: id, stored: true }, 201);
}

async function recordAnswer(request: Request, env: Env, sessionId: string): Promise<Response> {
  await requireSession(env.DB, sessionId);
  const body = await readJson<{
    questionId?: string;
    answerText?: string;
    completeness?: Completeness;
    normalizedValue?: string | null;
    safetySignals?: Array<{
      type: string;
      severity: "low" | "medium" | "high" | "critical";
      label: string;
      evidence?: string | null;
    }>;
  }>(request);
  const questions = getCheckInQuestions();
  if (!body.questionId || !questions.some((q) => q.id === body.questionId)) {
    throw new HttpError(400, "QUESTION_NOT_ACTIVE", "Question is not part of the check-in set.");
  }
  const answerText = body.answerText?.trim();
  if (!answerText) throw new HttpError(400, "ANSWER_EMPTY", "answerText must not be empty.");
  if (!["complete", "incomplete", "needs_clarification"].includes(body.completeness ?? "")) {
    throw new HttpError(400, "INVALID_COMPLETENESS", "Invalid completeness value.");
  }

  const now = new Date().toISOString();
  const statements = [
    env.DB.prepare(
      `INSERT INTO structured_answers
         (id, session_id, question_id, answer_text, normalized_value, completeness, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      `ans_${crypto.randomUUID()}`,
      sessionId,
      body.questionId,
      answerText,
      body.normalizedValue ?? null,
      body.completeness,
      now,
    ),
  ];

  for (const signal of body.safetySignals ?? []) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO safety_signals
           (id, session_id, question_id, type, severity, label, evidence, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        `sig_${crypto.randomUUID()}`,
        sessionId,
        body.questionId,
        signal.type,
        signal.severity,
        signal.label,
        signal.evidence ?? null,
        now,
      ),
    );
  }

  await env.DB.batch(statements);
  const answers = await env.DB.prepare("SELECT question_id FROM structured_answers WHERE session_id = ?")
    .bind(sessionId)
    .all<{ question_id: string }>();
  const answered = new Set((answers.results ?? []).map((a) => a.question_id));
  const remaining = questions.filter((q) => q.required && !answered.has(q.id)).map((q) => q.id);
  return json({ ok: true, remaining });
}

async function completeCheckIn(env: Env, sessionId: string): Promise<Response> {
  const session = await requireSession(env.DB, sessionId);
  await env.DB.prepare("UPDATE sessions SET status = ? WHERE id = ?").bind("summarizing", sessionId).run();

  const transcripts = await env.DB.prepare(
    "SELECT * FROM transcript_segments WHERE session_id = ? ORDER BY created_at ASC",
  )
    .bind(sessionId)
    .all<TranscriptRow>();
  const answers = await env.DB.prepare(
    "SELECT * FROM structured_answers WHERE session_id = ? ORDER BY created_at ASC",
  )
    .bind(sessionId)
    .all<AnswerRow>();

  const questions = getCheckInQuestions();
  const turns = (transcripts.results ?? []).map((segment) => ({
    speaker: segment.speaker,
    text: segment.text,
  }));
  const structuredAnswers = (answers.results ?? []).map((answer) => ({
    questionId: answer.question_id,
    prompt: questions.find((q) => q.id === answer.question_id)?.sampleQuestion ?? answer.question_id,
    answerText: answer.answer_text,
    completeness: answer.completeness,
  }));
  if (turns.length === 0) {
    for (const answer of structuredAnswers) {
      turns.push({ speaker: "patient", text: answer.answerText });
    }
  }

  try {
    const summaryResult = await createGeminiSummarizer(appEnv(env))({
      cadence: session.cadence,
      turns,
      answers: structuredAnswers,
    });
    const summary = {
      id: `sum_${crypto.randomUUID()}`,
      summaryText: summaryResult.summaryText,
      createdAt: new Date().toISOString(),
    };
    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO session_summaries
           (id, session_id, provider, provider_request_id, summary_text, meeting_notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      ).bind(summary.id, sessionId, "gemini", null, summary.summaryText, null, summary.createdAt),
      env.DB.prepare("UPDATE sessions SET status = ?, completed_at = ?, failure_reason = NULL WHERE id = ?").bind(
        "completed",
        summary.createdAt,
        sessionId,
      ),
    ]);
    return json({ status: "completed", summary });
  } catch (error) {
    await env.DB.prepare("UPDATE sessions SET status = ?, failure_reason = ? WHERE id = ?")
      .bind("failed", (error as Error).message, sessionId)
      .run();
    throw new HttpError(502, "SUMMARY_UNAVAILABLE", `Summary generation failed: ${(error as Error).message}`);
  }
}

async function dashboardReadModel(env: Env, sessionId: string): Promise<Response> {
  const session = await requireSession(env.DB, sessionId);
  const [answers, transcripts, signals, summary] = await Promise.all([
    env.DB.prepare("SELECT * FROM structured_answers WHERE session_id = ? ORDER BY created_at ASC")
      .bind(sessionId)
      .all<AnswerRow>(),
    env.DB.prepare("SELECT * FROM transcript_segments WHERE session_id = ? ORDER BY created_at ASC")
      .bind(sessionId)
      .all<TranscriptRow>(),
    env.DB.prepare("SELECT * FROM safety_signals WHERE session_id = ? ORDER BY created_at ASC")
      .bind(sessionId)
      .all<SignalRow>(),
    env.DB.prepare("SELECT summary_text, meeting_notes FROM session_summaries WHERE session_id = ? ORDER BY created_at DESC LIMIT 1")
      .bind(sessionId)
      .first<SummaryRow>(),
  ]);
  const questions = getCheckInQuestions();
  const promptById = new Map(questions.map((q) => [q.id, q.sampleQuestion]));

  return json({
    sessionId: session.id,
    patientId: session.patient_id,
    cadence: session.cadence,
    status: session.status,
    startedAt: session.started_at,
    completedAt: session.completed_at,
    questionsAndAnswers: (answers.results ?? []).map((answer) => ({
      questionId: answer.question_id,
      prompt: promptById.get(answer.question_id) ?? answer.question_id,
      answerText: answer.answer_text,
      completeness: answer.completeness,
    })),
    transcript: (transcripts.results ?? []).map((segment) => ({
      id: segment.id,
      sessionId: segment.session_id,
      questionId: segment.question_id,
      speaker: segment.speaker,
      text: segment.text,
      source: segment.source,
      confidence: segment.confidence,
      createdAt: segment.created_at,
    })),
    safetySignals: (signals.results ?? []).map((signal) => ({
      id: signal.id,
      sessionId: signal.session_id,
      questionId: signal.question_id,
      type: signal.type,
      severity: signal.severity,
      label: signal.label,
      evidence: signal.evidence,
      createdAt: signal.created_at,
    })),
    summary: summary ? { summaryText: summary.summary_text, meetingNotes: summary.meeting_notes } : null,
  });
}

async function api(request: Request, env: Env): Promise<Response | null> {
  const url = new URL(request.url);
  const path = url.pathname;
  if (request.method === "GET" && path === "/healthz") return json({ status: "ok", version: "0.1.0" });
  if (request.method === "POST" && path === "/api/check-ins") return createCheckIn(request, env);

  const checkInMatch = path.match(/^\/api\/check-ins\/([^/]+)(?:\/(.+))?$/);
  if (checkInMatch) {
    const sessionId = checkInMatch[1];
    const action = checkInMatch[2];
    if (request.method === "GET" && !action) return json(await requireSession(env.DB, sessionId));
    if (request.method === "POST" && action === "transcript-segments") return recordTranscript(request, env, sessionId);
    if (request.method === "POST" && action === "answers") return recordAnswer(request, env, sessionId);
    if (request.method === "POST" && action === "complete") return completeCheckIn(env, sessionId);
    if (request.method === "GET" && action === "dashboard-read-model") return dashboardReadModel(env, sessionId);
    if (
      request.method === "POST" &&
      (action === "bizcrush-transcription/start" || action === "bizcrush-transcription/audio")
    ) {
      throw new HttpError(501, "BIZCRUSH_STT_UNAVAILABLE", "BizCrush live transcription is not configured on Cloudflare Workers.");
    }
  }

  if (request.method === "POST" && path === "/api/voice/gemini-live-token") {
    const body = await readJson<{ sessionId?: string }>(request);
    if (!body.sessionId) throw new HttpError(400, "SESSION_ID_REQUIRED", "sessionId is required.");
    const session = await requireSession(env.DB, body.sessionId);
    return json(
      await issueLiveToken(appEnv(env), {
        cadence: session.cadence,
        questions: getCheckInQuestions(),
      }),
    );
  }

  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const apiResponse = await api(request, env);
      if (apiResponse) return apiResponse;
      return env.ASSETS.fetch(request);
    } catch (error) {
      if (error instanceof HttpError) {
        return json({ error: { code: error.code, message: error.message } }, error.status);
      }
      return json(
        { error: { code: "INTERNAL_ERROR", message: (error as Error).message, retryable: true } },
        500,
      );
    }
  },
};
