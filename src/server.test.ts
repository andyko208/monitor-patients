import { afterEach, describe, expect, it, vi } from "vitest";
import { BizCrushArchiveClient } from "./bizcrush/client.js";
import type { AppEnv } from "./config/env.js";
import { createDatabase } from "./db/database.js";
import { createRepositories } from "./db/repositories/index.js";
import type { ConversationSummarizer } from "./gemini/summarizer.js";
import { buildServer } from "./server.js";
import { createCheckInService } from "./services/checkInService.js";

function buildTestApp(
  summarize?: ConversationSummarizer,
  postSessionNotes?: Parameters<typeof createCheckInService>[0]["postSessionNotes"],
) {
  const db = createDatabase(":memory:");
  const repos = createRepositories(db);
  const archive = new BizCrushArchiveClient({
    apiKey: "k",
    baseUrl: "https://extapi.bizcrush.ai/v1",
    timeoutMs: 5000,
  });
  const service = createCheckInService({
    repos,
    archive,
    summarize:
      summarize ?? (async () => ({ summaryText: "Stable.", shortSummary: "Short stable.", model: "gemini-2.5-flash" })),
    postSessionNotes,
  });
  const env = { gemini: { liveModel: "gemini-3.1-flash-live-preview" } } as unknown as AppEnv;
  return buildServer({ env, repos, service });
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

describe("check-in API", () => {
  afterEach(() => vi.restoreAllMocks());

  it("healthz returns ok", async () => {
    const app = buildTestApp();
    const res = await app.inject({ method: "GET", url: "/healthz" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ status: "ok" });
  });

  it("runs create -> answer -> complete -> dashboard end to end", async () => {
    // BizCrush archive (best-effort) — create then accept each MT_TEXT message.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith("/create-meeting"))
          return jsonResponse({ meeting: { id: "mtg_1", host_user_id: "host_9" } });
        return jsonResponse({ success: true, meeting_message: { id: "mm_1" } });
      }),
    );

    const app = buildTestApp();

    const created = await app.inject({
      method: "POST",
      url: "/api/check-ins",
      payload: { cadence: "daily" },
    });
    expect(created.statusCode).toBe(201);
    const sessionId = created.json().sessionId as string;
    expect(created.json().questions).toHaveLength(5);

    const answer = await app.inject({
      method: "POST",
      url: `/api/check-ins/${sessionId}/answers`,
      payload: {
        questionId: "daily_medications_taken",
        answerText: "Took everything including aspirin.",
        completeness: "complete",
        safetySignals: [{ type: "adherence", severity: "low", label: "meds_taken" }],
      },
    });
    expect(answer.statusCode).toBe(200);
    expect(answer.json().remaining).toContain("daily_chest_pain_or_arrhythmia");

    const complete = await app.inject({ method: "POST", url: `/api/check-ins/${sessionId}/complete` });
    expect(complete.statusCode).toBe(200);
    expect(complete.json().status).toBe("completed");

    const dashboard = await app.inject({
      method: "GET",
      url: `/api/check-ins/${sessionId}/dashboard-read-model`,
    });
    expect(dashboard.statusCode).toBe(200);
    const view = dashboard.json();
    expect(view.questionsAndAnswers).toHaveLength(1);
    expect(view.safetySignals).toHaveLength(1);
    expect(view.summary.summaryText).toBe("Stable.");
  });

  it("relays audio to BizCrush and uses BizCrush transcript and summary on completion", async () => {
    const postSessionNotes = {
      start: vi.fn(async () => undefined),
      sendPcm: vi.fn(() => undefined),
      finalize: vi.fn(async () => ({
        meetingId: "mtg_1",
        summaryText: "BizCrush summary.",
        oneLiner: "BizCrush one liner.",
        utterances: [{ text: "I took my medication.", confidence: 0.95, speaker: "1" }],
      })),
    };
    const app = buildTestApp(undefined, postSessionNotes);

    const created = await app.inject({
      method: "POST",
      url: "/api/check-ins",
      payload: { cadence: "daily" },
    });
    const sessionId = created.json().sessionId as string;

    const start = await app.inject({
      method: "POST",
      url: `/api/check-ins/${sessionId}/bizcrush-transcription/start`,
    });
    expect(start.statusCode).toBe(200);
    expect(postSessionNotes.start).toHaveBeenCalledWith(sessionId, expect.stringContaining(sessionId));

    const audio = await app.inject({
      method: "POST",
      url: `/api/check-ins/${sessionId}/bizcrush-transcription/audio`,
      headers: { "content-type": "application/octet-stream" },
      payload: Buffer.from([1, 2, 3, 4]),
    });
    expect(audio.statusCode).toBe(202);
    expect(postSessionNotes.sendPcm).toHaveBeenCalledWith(sessionId, expect.any(ArrayBuffer));

    const complete = await app.inject({ method: "POST", url: `/api/check-ins/${sessionId}/complete` });
    expect(complete.statusCode).toBe(200);
    expect(postSessionNotes.finalize).toHaveBeenCalledWith(sessionId);

    const dashboard = await app.inject({
      method: "GET",
      url: `/api/check-ins/${sessionId}/dashboard-read-model`,
    });
    const view = dashboard.json();
    expect(view.summary.summaryText).toBe("BizCrush summary.");
    expect(view.transcript).toEqual([
      expect.objectContaining({
        speaker: "patient",
        source: "bizcrush_live",
        text: "I took my medication.",
        confidence: 0.95,
      }),
    ]);
  });

  it("falls back to Gemini completion when the BizCrush stream is missing", async () => {
    const postSessionNotes = {
      start: vi.fn(async () => undefined),
      sendPcm: vi.fn(() => undefined),
      finalize: vi.fn(async () => {
        throw new Error("No BizCrush transcription stream for session ses_missing");
      }),
    };
    const app = buildTestApp(async () => ({ summaryText: "Gemini fallback summary.", shortSummary: "Fallback short.", model: "gemini-2.5-flash" }), postSessionNotes);

    const created = await app.inject({
      method: "POST",
      url: "/api/check-ins",
      payload: { cadence: "daily" },
    });
    const sessionId = created.json().sessionId as string;

    const complete = await app.inject({ method: "POST", url: `/api/check-ins/${sessionId}/complete` });

    expect(complete.statusCode).toBe(200);
    const dashboard = await app.inject({
      method: "GET",
      url: `/api/check-ins/${sessionId}/dashboard-read-model`,
    });
    expect(dashboard.json().summary.summaryText).toBe("Gemini fallback summary.");
  });

  it("falls back to Gemini completion when BizCrush finalization fails", async () => {
    const postSessionNotes = {
      start: vi.fn(async () => undefined),
      sendPcm: vi.fn(() => undefined),
      finalize: vi.fn(async () => {
        throw new Error("BizCrush /summarize-meeting failed with 500: transcription unavailable");
      }),
    };
    const app = buildTestApp(async () => ({ summaryText: "Gemini fallback summary.", shortSummary: "Fallback short.", model: "gemini-2.5-flash" }), postSessionNotes);

    const created = await app.inject({
      method: "POST",
      url: "/api/check-ins",
      payload: { cadence: "daily" },
    });
    const sessionId = created.json().sessionId as string;

    const complete = await app.inject({ method: "POST", url: `/api/check-ins/${sessionId}/complete` });

    expect(complete.statusCode).toBe(200);
    const dashboard = await app.inject({
      method: "GET",
      url: `/api/check-ins/${sessionId}/dashboard-read-model`,
    });
    expect(dashboard.json().summary.summaryText).toBe("Gemini fallback summary.");
  });

  it("rejects an answer for a question not in the cadence set", async () => {
    const app = buildTestApp();
    const created = await app.inject({
      method: "POST",
      url: "/api/check-ins",
      payload: { cadence: "daily" },
    });
    const sessionId = created.json().sessionId as string;

    const bad = await app.inject({
      method: "POST",
      url: `/api/check-ins/${sessionId}/answers`,
      payload: { questionId: "weekly_sleep_and_anxiety", answerText: "x", completeness: "complete" },
    });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().error.code).toBe("QUESTION_NOT_ACTIVE");
  });
});
