import { afterEach, describe, expect, it, vi } from "vitest";
import {
  BizCrushArchiveClient,
  BizCrushError,
  BizCrushLiveTranscriptionSession,
} from "./client.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("BizCrushArchiveClient.archiveSession", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a meeting then sends each turn as an MT_TEXT message with sender_id", async () => {
    const calls: Array<{ url: string; body: any }> = [];
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = String(url);
      calls.push({ url: u, body: JSON.parse(String(init?.body)) });
      if (u.endsWith("/create-meeting"))
        return jsonResponse({ meeting: { id: "mtg_1", host_user_id: "host_9" } });
      if (u.endsWith("/send-meeting-message"))
        return jsonResponse({ success: true, meeting_message: { id: "mm_1" } });
      throw new Error(`unexpected url ${u}`);
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new BizCrushArchiveClient({
      apiKey: "k",
      baseUrl: "https://extapi.bizcrush.ai/v1",
      timeoutMs: 5000,
    });

    const result = await client.archiveSession({
      title: "Daily check-in",
      turns: [
        { speaker: "agent", text: "Did you take your meds?" },
        { speaker: "patient", text: "Yes, all of them." },
      ],
    });

    const paths = calls.map((c) => new URL(c.url).pathname);
    expect(paths).toEqual([
      "/v1/create-meeting",
      "/v1/send-meeting-message",
      "/v1/send-meeting-message",
    ]);
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toMatchObject({ "X-API-Key": "k" });
    expect(calls[1]?.body.meeting_message).toMatchObject({
      meeting_id: "mtg_1",
      sender_id: "host_9",
      type: "MT_TEXT",
      text: "Assistant: Did you take your meds?",
    });
    expect(calls[2]?.body.meeting_message.text).toBe("Patient: Yes, all of them.");
    expect(result).toEqual({ meetingId: "mtg_1", messageCount: 2 });
  });

  it("treats a 200 response carrying error_message as a hard failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request) => {
        const u = String(url);
        if (u.endsWith("/create-meeting"))
          return jsonResponse({ meeting: { id: "mtg_1", host_user_id: "host_9" } });
        return jsonResponse({ error_message: "message type is required" });
      }),
    );
    const client = new BizCrushArchiveClient({
      apiKey: "k",
      baseUrl: "https://extapi.bizcrush.ai/v1",
      timeoutMs: 5000,
    });

    await expect(
      client.archiveSession({ title: "t", turns: [{ speaker: "patient", text: "hi" }] }),
    ).rejects.toBeInstanceOf(BizCrushError);
  });

  it("throws a non-retryable error when no meeting id is returned", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => jsonResponse({})));
    const client = new BizCrushArchiveClient({
      apiKey: "k",
      baseUrl: "https://extapi.bizcrush.ai/v1",
      timeoutMs: 5000,
    });

    await expect(client.archiveSession({ title: "t", turns: [] })).rejects.toThrow(/meeting id/i);
  });
});

describe("BizCrushLiveTranscriptionSession", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("streams PCM to BizCrush, finalizes with EOS, then returns summary and utterances", async () => {
    const calls: Array<{ url: string; body: any }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        const u = String(url);
        calls.push({ url: u, body: JSON.parse(String(init?.body)) });
        if (u.endsWith("/create-meeting"))
          return jsonResponse({ meeting: { id: "mtg_1", host_user_id: "host_9" } });
        if (u.endsWith("/summarize-meeting")) return jsonResponse({ success: true });
        if (u.endsWith("/get-meeting-summary"))
          return jsonResponse({ summary: { markdown_body: "## Summary\nStable.", one_liner: "Stable." } });
        if (u.endsWith("/get-transcript-utterances"))
          return jsonResponse({
            utterances: [
              {
                id: "utt_1",
                transcript: "I took my medication.",
                confidence: 0.95,
                speaker: "1",
              },
            ],
          });
        throw new Error(`unexpected url ${u}`);
      }),
    );

    const sentFrames: unknown[] = [];
    const wsFactory = vi.fn((url: string) => {
      const ws = {
        readyState: 1,
        send: vi.fn((frame: unknown) => sentFrames.push(frame)),
        close: vi.fn(),
        addEventListener: vi.fn((event: string, handler: (event?: unknown) => void) => {
          if (event === "open") queueMicrotask(() => handler());
          if (event === "message")
            queueMicrotask(() =>
              handler({ data: JSON.stringify({ chunk: { text: "I took my medication.", is_final: true } }) }),
            );
          if (event === "close") queueMicrotask(() => handler());
        }),
      };
      return ws;
    });

    const session = await BizCrushLiveTranscriptionSession.start(
      {
        apiKey: "k",
        baseUrl: "https://extapi.bizcrush.ai/v1",
        timeoutMs: 5000,
      },
      "Daily check-in",
      wsFactory,
    );

    session.sendPcm(new Uint8Array([1, 2, 3, 4]).buffer);
    const result = await session.finalize();

    expect(wsFactory.mock.calls[0]?.[0]).toBe(
      "wss://extapi.bizcrush.ai/v1/stt/stream?api_key=k&format=json&reduce_noise=true",
    );
    expect(sentFrames[0]).toBe(JSON.stringify({ encoding: "pcm16", session_id: "mtg_1" }));
    expect(sentFrames[1]).toBeInstanceOf(ArrayBuffer);
    expect((sentFrames[2] as ArrayBuffer).byteLength).toBe(0);
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual([
      "/v1/create-meeting",
      "/v1/summarize-meeting",
      "/v1/get-meeting-summary",
      "/v1/get-transcript-utterances",
    ]);
    expect(result).toEqual({
      meetingId: "mtg_1",
      summaryText: "## Summary\nStable.",
      oneLiner: "Stable.",
      utterances: [
        {
          text: "I took my medication.",
          confidence: 0.95,
          speaker: "1",
        },
      ],
    });
  });
});
