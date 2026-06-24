import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LiveServerMessage } from "@google/genai";
import { useLiveSession, type LiveSessionDeps } from "./useLiveSession.js";
import { PcmPlayer } from "../lib/audio/playback.js";
import { BizCrushRelay } from "../lib/live/bizcrush.js";
import * as api from "../lib/api.js";

type Callbacks = {
  onopen: () => void;
  onmessage: (m: LiveServerMessage) => void;
  onerror: (e: { message: string }) => void;
  onclose: () => void;
};

// Build a LiveServerMessage from a partial literal for terse test messages.
const lsm = (m: unknown): LiveServerMessage => m as LiveServerMessage;

function buildHarness(options: { bizcrushStart?: () => Promise<boolean> } = {}) {
  const session = { sendRealtimeInput: vi.fn(), sendToolResponse: vi.fn(), close: vi.fn() };
  const captured: { callbacks?: Callbacks; onPcm?: (b: Uint8Array) => void } = {};
  const connect = vi.fn(async (args: { model: string; callbacks: Callbacks }) => {
    captured.callbacks = args.callbacks;
    args.callbacks.onopen();
    return session;
  });
  const captureHandle = { stop: vi.fn() };
  const player = { play: vi.fn(), tailDelayMs: () => 0, close: vi.fn() } as unknown as PcmPlayer;
  const relay = {
    start: options.bizcrushStart ?? (async () => true),
    queue: vi.fn(),
    flush: vi.fn(async () => undefined),
  } as unknown as BizCrushRelay;

  const deps: LiveSessionDeps = {
    createLiveClient: vi.fn(() => ({ live: { connect } })),
    startCapture: vi.fn(async (onPcm: (b: Uint8Array) => void) => {
      captured.onPcm = onPcm;
      return captureHandle;
    }) as unknown as LiveSessionDeps["startCapture"],
    createPlayer: () => player,
    createBizCrush: () => relay,
  };
  return { deps, session, connect, captured, captureHandle, player };
}

function stubApi() {
  vi.spyOn(api, "createCheckIn").mockResolvedValue({ sessionId: "ses_1", questions: [] });
  vi.spyOn(api, "issueLiveToken").mockResolvedValue({ token: "live_token", model: "gemini-live", expiresAt: "x" });
  vi.spyOn(api, "recordAnswer").mockResolvedValue({ ok: true, remaining: [] } as never);
  vi.spyOn(api, "recordTranscriptSegment").mockResolvedValue({});
  vi.spyOn(api, "completeCheckIn").mockResolvedValue({});
  vi.spyOn(api, "getDashboard").mockResolvedValue({ summary: { summaryText: "Done" } } as never);
}

async function startSession(harness: ReturnType<typeof buildHarness>) {
  const hook = renderHook(() => useLiveSession(harness.deps));
  await act(async () => {
    hook.result.current.toggle();
  });
  await waitFor(() => expect(harness.connect).toHaveBeenCalled());
  return hook;
}

// The captured live callbacks (stable across renders since connect ran once).
const callbacks = (h: ReturnType<typeof buildHarness>): Callbacks => h.captured.callbacks!;

afterEach(() => vi.restoreAllMocks());

describe("useLiveSession", () => {
  it("connects Gemini Live even when BizCrush startup fails", async () => {
    stubApi();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const h = buildHarness({ bizcrushStart: async () => false });
    await startSession(h);
    expect(h.connect).toHaveBeenCalledWith(expect.objectContaining({ model: "gemini-live" }));
    warn.mockRestore();
  });

  it("prompts Gemini Live to speak first after the check-in starts", async () => {
    stubApi();
    const h = buildHarness();
    await startSession(h);
    expect(h.session.sendRealtimeInput).toHaveBeenCalledWith({ text: expect.stringContaining("Start the check-in") });
  });

  it("renders patient speech transcription on the board", async () => {
    stubApi();
    const h = buildHarness();
    const hook = await startSession(h);
    act(() => callbacks(h).onmessage(lsm({ serverContent: { inputTranscription: { text: "I feel short of breath." } } })));
    expect(hook.result.current.turns.at(-1)).toMatchObject({ speaker: "patient", text: "I feel short of breath." });
  });

  it("streams mic PCM to the live session and BizCrush", async () => {
    stubApi();
    const h = buildHarness();
    await startSession(h);
    act(() => h.captured.onPcm!(new Uint8Array([1, 2, 3, 4])));
    expect(h.session.sendRealtimeInput).toHaveBeenCalledWith({
      audio: { data: expect.any(String), mimeType: "audio/pcm;rate=16000" },
    });
  });

  it("stops the mic, sends audioStreamEnd, and closes on stop", async () => {
    stubApi();
    const h = buildHarness();
    const hook = await startSession(h);
    await act(async () => {
      await hook.result.current.stop();
    });
    expect(h.session.sendRealtimeInput).toHaveBeenCalledWith({ audioStreamEnd: true });
    expect(h.captureHandle.stop).toHaveBeenCalled();
    expect(h.session.close).toHaveBeenCalled();
  });

  it("sends typed input through Gemini realtime input", async () => {
    stubApi();
    const h = buildHarness();
    const hook = await startSession(h);
    act(() => hook.result.current.sendTyped("I took my medication."));
    expect(h.session.sendRealtimeInput).toHaveBeenCalledWith({ text: "I took my medication." });
  });

  it("answers complete_session immediately but defers completion until the final turn", async () => {
    stubApi();
    const h = buildHarness();
    const hook = await startSession(h);

    act(() => callbacks(h).onmessage(lsm({ toolCall: { functionCalls: [{ id: "c1", name: "complete_session", args: {} }] } })));
    await waitFor(() => expect(h.session.sendToolResponse).toHaveBeenCalled());
    expect(h.session.sendToolResponse).toHaveBeenCalledWith({
      functionResponses: [{ id: "c1", name: "complete_session", response: { ok: true } }],
    });
    expect(api.completeCheckIn).not.toHaveBeenCalled();

    act(() => callbacks(h).onmessage(lsm({ serverContent: { outputTranscription: { text: "All done." }, turnComplete: true } })));
    await waitFor(() => expect(api.completeCheckIn).toHaveBeenCalledWith("ses_1"));
    await waitFor(() => expect(hook.result.current.summaryVisible).toBe(true));
    expect(h.session.close).toHaveBeenCalled();
  });

  it("completes after the final required answer even without complete_session", async () => {
    stubApi();
    const h = buildHarness();
    const hook = await startSession(h);

    act(() =>
      callbacks(h).onmessage(
        lsm({ toolCall: { functionCalls: [{ id: "a1", name: "record_answer", args: { questionId: "mobility" } }] } }),
      ),
    );
    await waitFor(() => expect(api.recordAnswer).toHaveBeenCalled());

    act(() => callbacks(h).onmessage(lsm({ serverContent: { outputTranscription: { text: "Thanks!" }, turnComplete: true } })));
    await waitFor(() => expect(api.completeCheckIn).toHaveBeenCalledWith("ses_1"));
    expect(hook.result.current.stateLabel).toBe("finished");
  });

  it("exposes a hospital dashboard link after completion", async () => {
    stubApi();
    const h = buildHarness();
    const hook = await startSession(h);
    await act(async () => {
      await hook.result.current.stop();
    });
    await waitFor(() => expect(hook.result.current.dashboardHref).toContain("?view=hospital&sessionId=ses_1"));
  });
});
