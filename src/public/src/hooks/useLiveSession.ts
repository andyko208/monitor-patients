import { useCallback, useEffect, useRef, useState } from "react";
import { GoogleGenAI, type LiveServerMessage } from "@google/genai";
import type { FunctionCall } from "../types.js";
import { useTranscript } from "./useTranscript.js";
import { BizCrushRelay } from "../lib/live/bizcrush.js";
import { PcmPlayer } from "../lib/audio/playback.js";
import { bytesToBase64 } from "../lib/audio/pcm.js";
import { startCapture as defaultStartCapture, type MicCapture } from "../lib/audio/capture.js";
import { audioChunks, functionCalls, hasModelTurn, inputText, isTurnComplete, outputText } from "../lib/live/messages.js";
import * as api from "../lib/api.js";
import {
  COMPLETION_MESSAGE,
  DEFAULT_PATIENT_ID,
  INITIAL_CHECK_IN_PROMPT,
  PLAYBACK_TAIL_MARGIN_MS,
} from "../data/constants.js";

// Minimal view of the Gemini Live session the hook drives.
interface LiveSessionHandle {
  sendRealtimeInput(input: unknown): void;
  sendToolResponse(response: { functionResponses: unknown[] }): void;
  close(): void;
}
interface LiveConnectArgs {
  model: string;
  callbacks: {
    onopen: () => void;
    onmessage: (message: LiveServerMessage) => void;
    onerror: (event: { message: string }) => void;
    onclose: () => void;
  };
  config: Record<string, unknown>;
}
interface LiveClient {
  live: { connect(args: LiveConnectArgs): Promise<LiveSessionHandle> };
}

export interface LiveSessionDeps {
  createLiveClient: (token: string) => LiveClient;
  startCapture: typeof defaultStartCapture;
  createPlayer: () => PcmPlayer;
  createBizCrush: (sessionId: string) => BizCrushRelay;
}

const defaultDeps: LiveSessionDeps = {
  createLiveClient: (token) =>
    new GoogleGenAI({ apiKey: token, httpOptions: { apiVersion: "v1alpha" } }) as unknown as LiveClient,
  startCapture: defaultStartCapture,
  createPlayer: () => new PcmPlayer(),
  createBizCrush: (sessionId) => new BizCrushRelay(sessionId),
};

function deriveStateLabel(status: string): string {
  if (status === "listening" || status === "connected") return "talk";
  if (status === "creating session" || status === "requesting voice token") return "connecting";
  if (status === "summarizing") return "analyzing";
  if (status === "completed") return "finished";
  return "ready";
}

function hasNoRemainingQuestions(result: { remaining?: unknown }): boolean {
  return Array.isArray(result.remaining) && result.remaining.length === 0;
}

// Orchestrates the full check-in: create session -> mint token -> connect Gemini
// Live -> capture mic -> relay tool calls -> finalize. Ported from the prototype's
// module-scope logic into a hook; behavior and sequencing are preserved exactly.
export function useLiveSession(deps: LiveSessionDeps = defaultDeps) {
  const [sessionIdValue, setSessionIdValue] = useState<string | null>(null);
  const transcript = useTranscript(sessionIdValue);
  const [status, setStatusState] = useState("idle");
  const [stateLabel, setStateLabel] = useState("ready");
  const [seconds, setSeconds] = useState(0);
  const [summaryVisible, setSummaryVisible] = useState(false);
  const [dashboardHref, setDashboardHref] = useState<string | null>(null);

  const statusRef = useRef("idle");
  const sessionId = useRef<string | null>(null);
  const session = useRef<LiveSessionHandle | null>(null);
  const player = useRef<PcmPlayer | null>(null);
  const capture = useRef<MicCapture | null>(null);
  const bizcrush = useRef<BizCrushRelay | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const closingPending = useRef(false);
  const finalizeScheduled = useRef(false);
  const inProgress = useRef(false);

  // transcript.streamFragment etc. are stable; keep a ref so callbacks below
  // never capture a stale closure.
  const transcriptRef = useRef(transcript);
  transcriptRef.current = transcript;

  const stopTimer = useCallback(() => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  }, []);

  const setStatus = useCallback(
    (text: string) => {
      statusRef.current = text;
      setStatusState(text);
      setStateLabel(deriveStateLabel(text));
      const listening = text === "listening" || text === "connected";
      if (listening) {
        if (!timer.current) {
          setSeconds(0);
          timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
        }
      } else {
        stopTimer();
      }
    },
    [stopTimer],
  );

  const armCompletionClosing = useCallback(() => {
    if (inProgress.current || finalizeScheduled.current) return;
    closingPending.current = true;
  }, []);

  const stopMic = useCallback(() => {
    try {
      session.current?.sendRealtimeInput({ audioStreamEnd: true });
    } catch {
      // The Live socket may already be closing; local mic cleanup still matters.
    }
    capture.current?.stop();
    capture.current = null;
  }, []);

  const closeLiveSession = useCallback(() => {
    session.current?.close();
    session.current = null;
  }, []);

  const finishSession = useCallback(async () => {
    const id = sessionId.current;
    if (!id) return;
    stopMic();
    transcriptRef.current.flushAll();
    await bizcrush.current?.flush();
    await transcriptRef.current.waitForPending();
    setStatus("summarizing");
    await api.completeCheckIn(id);
    await api.getDashboard(id);
    setSummaryVisible(true);
    setDashboardHref(`?view=hospital&sessionId=${encodeURIComponent(id)}`);
    setStatus("completed");
  }, [setStatus, stopMic]);

  const finishSessionAndClose = useCallback(async () => {
    if (inProgress.current) return;
    inProgress.current = true;
    try {
      await finishSession();
      closeLiveSession();
    } finally {
      closingPending.current = false;
      finalizeScheduled.current = false;
      inProgress.current = false;
    }
  }, [closeLiveSession, finishSession]);

  const finishAfterCompletionClosing = useCallback(() => {
    if ((!closingPending.current && !finalizeScheduled.current) || inProgress.current) return;
    if (finalizeScheduled.current) return;
    closingPending.current = false;
    finalizeScheduled.current = true;
    const delayMs = player.current?.tailDelayMs(PLAYBACK_TAIL_MARGIN_MS) ?? 0;
    const finish = () => {
      void finishSessionAndClose().catch((e) => setStatus(`error: ${(e as Error).message}`));
    };
    if (delayMs > 0) {
      setTimeout(finish, delayMs);
      return;
    }
    finish();
  }, [finishSessionAndClose, setStatus]);

  const handleToolCall = useCallback(
    async (calls: FunctionCall[]) => {
      const responses: Array<{ id?: string; name?: string; response: unknown }> = [];
      for (const call of calls) {
        try {
          if (call.name === "record_answer") {
            const result = await api.recordAnswer(sessionId.current ?? "", call.args ?? {});
            if (hasNoRemainingQuestions(result)) armCompletionClosing();
            responses.push({ id: call.id, name: call.name, response: result });
          } else if (call.name === "complete_session") {
            armCompletionClosing();
            responses.push({ id: call.id, name: call.name, response: { ok: true } });
          }
        } catch (error) {
          responses.push({ id: call.id, name: call.name, response: { error: (error as Error).message } });
        }
      }
      if (responses.length > 0) session.current?.sendToolResponse({ functionResponses: responses });
    },
    [armCompletionClosing],
  );

  const handleMessage = useCallback(
    (message: LiveServerMessage) => {
      if (hasModelTurn(message)) setStateLabel("listen");
      for (const chunk of audioChunks(message)) player.current?.play(chunk);

      const patient = inputText(message);
      if (patient) transcriptRef.current.streamFragment("patient", patient);
      const agent = outputText(message);
      if (agent) transcriptRef.current.streamFragment("agent", agent);

      if (isTurnComplete(message)) {
        transcriptRef.current.flushAll();
        if (statusRef.current === "listening" || statusRef.current === "connected") setStateLabel("talk");
        finishAfterCompletionClosing();
      }

      const calls = functionCalls(message);
      if (calls.length > 0) void handleToolCall(calls);
    },
    [finishAfterCompletionClosing, handleToolCall],
  );

  const handleLiveClose = useCallback(() => {
    if (closingPending.current || finalizeScheduled.current || inProgress.current) {
      finishAfterCompletionClosing();
      return;
    }
    setStatus("closed");
  }, [finishAfterCompletionClosing, setStatus]);

  const startMic = useCallback(async () => {
    try {
      capture.current = await deps.startCapture((bytes) => {
        session.current?.sendRealtimeInput({ audio: { data: bytesToBase64(bytes), mimeType: "audio/pcm;rate=16000" } });
        bizcrush.current?.queue(bytes);
      });
      setStatus("listening");
    } catch (error) {
      setStatus(`mic unavailable — type instead (${(error as Error).message})`);
    }
  }, [deps, setStatus]);

  const start = useCallback(async () => {
    setStatus("creating session");
    closingPending.current = false;
    finalizeScheduled.current = false;
    inProgress.current = false;
    setSummaryVisible(false);
    setDashboardHref(null);
    transcriptRef.current.reset();
    player.current = deps.createPlayer();

    const created = await api.createCheckIn(DEFAULT_PATIENT_ID);
    sessionId.current = created.sessionId;
    setSessionIdValue(created.sessionId);
    localStorage.setItem("latestSessionId", created.sessionId);

    setStatus("requesting voice token");
    const token = await api.issueLiveToken(created.sessionId);
    bizcrush.current = deps.createBizCrush(created.sessionId);
    void bizcrush.current.start();

    const client = deps.createLiveClient(token.token);
    session.current = await client.live.connect({
      model: token.model,
      callbacks: {
        onopen: () => setStatus("connected"),
        onmessage: handleMessage,
        onerror: (event) => setStatus(`error: ${event.message}`),
        onclose: handleLiveClose,
      },
      config: {},
    });

    session.current.sendRealtimeInput({ text: INITIAL_CHECK_IN_PROMPT });
    await startMic();
  }, [deps, handleLiveClose, handleMessage, setStatus, startMic]);

  const stop = useCallback(async () => {
    await finishSession();
    closeLiveSession();
  }, [closeLiveSession, finishSession]);

  const sendTyped = useCallback((text: string) => {
    const clean = text.trim();
    if (!clean || !session.current) return;
    transcriptRef.current.addTypedTurn(clean);
    session.current.sendRealtimeInput({ text: clean });
  }, []);

  // The primary button toggles start/stop based on whether a session is live.
  const toggle = useCallback(() => {
    if (statusRef.current === "listening" || statusRef.current === "connected") {
      stop().catch((e) => setStatus(`error: ${(e as Error).message}`));
    } else {
      start().catch((e) => setStatus(`error: ${(e as Error).message}`));
    }
  }, [setStatus, start, stop]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  return {
    status,
    stateLabel,
    seconds,
    summaryVisible,
    summaryMessage: COMPLETION_MESSAGE,
    dashboardHref,
    isListening: status === "listening" || status === "connected",
    turns: transcript.turns,
    toggle,
    stop,
    sendTyped,
  };
}
