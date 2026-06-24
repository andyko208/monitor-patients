import { afterEach, describe, expect, it, vi } from "vitest";
import {
  completeCheckIn,
  createCheckIn,
  getDashboard,
  issueLiveToken,
  postBizCrushAudio,
  postJson,
  recordAnswer,
  recordTranscriptSegment,
} from "./api.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

afterEach(() => vi.unstubAllGlobals());

const fetchFn = (response: () => Response) =>
  vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => response());

describe("postJson", () => {
  it("omits the content-type when there is no body", async () => {
    const fetchMock = fetchFn(() => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await postJson("/api/x");
    expect(fetchMock).toHaveBeenCalledWith("/api/x", { method: "POST" });
  });

  it("sends a JSON body with content-type when provided", async () => {
    const fetchMock = fetchFn(() => jsonResponse({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    await postJson("/api/x", { a: 1 });
    expect(fetchMock).toHaveBeenCalledWith("/api/x", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ a: 1 }),
    });
  });

  it("throws on a non-ok response", async () => {
    vi.stubGlobal("fetch", fetchFn(() => jsonResponse({}, 500)));
    await expect(postJson("/api/x")).rejects.toThrow("/api/x -> 500");
  });
});

describe("typed endpoint wrappers", () => {
  it("hit the correct paths and shapes", async () => {
    const fetchMock = fetchFn(() => jsonResponse({ ok: true, remaining: [] }));
    vi.stubGlobal("fetch", fetchMock);

    await createCheckIn("pat_1");
    await issueLiveToken("ses_1");
    await recordAnswer("ses_1", { questionId: "q1" });
    await recordTranscriptSegment("ses_1", { speaker: "patient", text: "hi", source: "typed" });
    await completeCheckIn("ses_1");
    await getDashboard("ses_1");

    const calls = fetchMock.mock.calls.map((c) => c[0]);
    expect(calls).toEqual([
      "/api/check-ins",
      "/api/voice/gemini-live-token",
      "/api/check-ins/ses_1/answers",
      "/api/check-ins/ses_1/transcript-segments",
      "/api/check-ins/ses_1/complete",
      "/api/check-ins/ses_1/dashboard-read-model",
    ]);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ body: JSON.stringify({ patientId: "pat_1" }) });
    expect(fetchMock.mock.calls[4][1]).toEqual({ method: "POST" }); // complete: no body
    expect(fetchMock.mock.calls[5][1]).toBeUndefined(); // GET dashboard
  });

  it("posts raw octet-stream audio to BizCrush", async () => {
    const fetchMock = fetchFn(() => new Response(null, { status: 202 }));
    vi.stubGlobal("fetch", fetchMock);
    await postBizCrushAudio("ses_1", new Uint8Array([1, 2, 3]));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/check-ins/ses_1/bizcrush-transcription/audio");
    expect(init?.headers).toEqual({ "Content-Type": "application/octet-stream" });
    expect(init?.body).toBeInstanceOf(ArrayBuffer);
  });
});
