import { useCallback, useEffect, useRef, useState } from "react";
import type { Speaker } from "../types.js";
import { recordTranscriptSegment } from "../lib/api.js";
import { AGENT_TRANSCRIPT_REVEAL_MS } from "../data/constants.js";

export interface Turn {
  id: string;
  speaker: Speaker;
  text: string;
}

// Coalesces streaming transcription into per-speaker turns and reveals agent text
// at a speech-like pace. A speaker change is a turn boundary that finalizes the
// other speaker's open turn and POSTs it. Ported from the prototype's DOM logic.
export function useTranscript(sessionId: string | null) {
  const [turns, setTurns] = useState<Turn[]>([]);

  const sessionRef = useRef(sessionId);
  useEffect(() => {
    sessionRef.current = sessionId;
  }, [sessionId]);

  const agentBuffer = useRef("");
  const patientBuffer = useRef("");
  const visibleAgent = useRef("");
  const pendingAgent = useRef("");
  const revealTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const agentTurnId = useRef<string | null>(null);
  const patientTurnId = useRef<string | null>(null);
  const idCounter = useRef(0);
  const inflight = useRef<Array<Promise<unknown>>>([]);

  const newId = () => `turn_${idCounter.current++}`;

  const setTurnText = useCallback((id: string, text: string) => {
    setTurns((prev) => prev.map((t) => (t.id === id ? { ...t, text } : t)));
  }, []);

  const appendTurn = useCallback((speaker: Speaker, text: string): string => {
    const id = newId();
    setTurns((prev) => [...prev, { id, speaker, text }]);
    return id;
  }, []);

  const postSegment = useCallback((speaker: Speaker, text: string, source: string) => {
    const clean = text.trim();
    const id = sessionRef.current;
    if (!clean || !id) return;
    inflight.current.push(recordTranscriptSegment(id, { speaker, text: clean, source }).catch(() => undefined));
  }, []);

  const stopRevealTimer = useCallback(() => {
    if (!revealTimer.current) return;
    clearInterval(revealTimer.current);
    revealTimer.current = null;
  }, []);

  const closeAgentTurnIfIdle = useCallback(() => {
    if (agentBuffer.current.trim() || pendingAgent.current || revealTimer.current) return;
    agentTurnId.current = null;
    visibleAgent.current = "";
  }, []);

  const revealNextChar = useCallback(() => {
    if (!pendingAgent.current) {
      stopRevealTimer();
      closeAgentTurnIfIdle();
      return;
    }
    visibleAgent.current += pendingAgent.current[0];
    pendingAgent.current = pendingAgent.current.slice(1);
    if (agentTurnId.current) setTurnText(agentTurnId.current, visibleAgent.current);
    if (!pendingAgent.current) {
      stopRevealTimer();
      closeAgentTurnIfIdle();
    }
  }, [closeAgentTurnIfIdle, setTurnText, stopRevealTimer]);

  const startRevealTimer = useCallback(() => {
    if (!pendingAgent.current || revealTimer.current) return;
    revealTimer.current = setInterval(revealNextChar, AGENT_TRANSCRIPT_REVEAL_MS);
  }, [revealNextChar]);

  const completeAgentReveal = useCallback(() => {
    if (pendingAgent.current) {
      visibleAgent.current += pendingAgent.current;
      pendingAgent.current = "";
      if (agentTurnId.current) setTurnText(agentTurnId.current, visibleAgent.current);
    }
    stopRevealTimer();
    closeAgentTurnIfIdle();
  }, [closeAgentTurnIfIdle, setTurnText, stopRevealTimer]);

  const flushAgent = useCallback(() => {
    if (agentBuffer.current.trim()) postSegment("agent", agentBuffer.current, "gemini_live");
    agentBuffer.current = "";
    closeAgentTurnIfIdle();
  }, [closeAgentTurnIfIdle, postSegment]);

  const flushPatient = useCallback(() => {
    if (patientBuffer.current.trim()) postSegment("patient", patientBuffer.current, "gemini_live");
    patientBuffer.current = "";
    patientTurnId.current = null;
  }, [postSegment]);

  const streamFragment = useCallback(
    (speaker: Speaker, text: string) => {
      if (speaker === "agent") {
        if (!agentTurnId.current) {
          flushPatient();
          agentTurnId.current = appendTurn("agent", "");
          visibleAgent.current = "";
        }
        agentBuffer.current += text;
        pendingAgent.current += text;
        revealNextChar();
        startRevealTimer();
      } else {
        if (!patientTurnId.current) {
          flushAgent();
          completeAgentReveal();
          patientTurnId.current = appendTurn("patient", "");
        }
        patientBuffer.current += text;
        if (patientTurnId.current) setTurnText(patientTurnId.current, patientBuffer.current);
      }
    },
    [appendTurn, completeAgentReveal, flushAgent, flushPatient, revealNextChar, setTurnText, startRevealTimer],
  );

  const flushAll = useCallback(() => {
    flushPatient();
    flushAgent();
  }, [flushAgent, flushPatient]);

  // A typed patient message is a fully-formed, closed turn (source "typed").
  const addTypedTurn = useCallback(
    (text: string) => {
      flushAgent();
      appendTurn("patient", text);
      postSegment("patient", text, "typed");
    },
    [appendTurn, flushAgent, postSegment],
  );

  const waitForPending = useCallback(async () => {
    await Promise.allSettled(inflight.current.splice(0));
  }, []);

  const reset = useCallback(() => {
    stopRevealTimer();
    agentBuffer.current = "";
    patientBuffer.current = "";
    visibleAgent.current = "";
    pendingAgent.current = "";
    agentTurnId.current = null;
    patientTurnId.current = null;
    inflight.current = [];
    setTurns([]);
  }, [stopRevealTimer]);

  useEffect(() => () => stopRevealTimer(), [stopRevealTimer]);

  return { turns, streamFragment, flushAll, addTypedTurn, waitForPending, reset };
}
