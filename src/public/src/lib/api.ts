import type { CheckInCreated, DashboardSessionView, LiveToken, Speaker } from "../types.js";

// Same-origin HTTP client. Paths are relative so the frontend works unchanged
// whether served by Fastify (dev) or the Cloudflare Worker (prod).

export async function postJson<T = unknown>(url: string, body?: unknown): Promise<T> {
  // Omit the JSON content-type when there is no body — sending an empty body with
  // application/json makes Fastify reject the request with a 400.
  const init: RequestInit =
    body === undefined
      ? { method: "POST" }
      : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export const createCheckIn = (patientId: string): Promise<CheckInCreated> =>
  postJson<CheckInCreated>("/api/check-ins", { patientId });

export const issueLiveToken = (sessionId: string): Promise<LiveToken> =>
  postJson<LiveToken>("/api/voice/gemini-live-token", { sessionId });

export const recordAnswer = (sessionId: string, args: Record<string, unknown>): Promise<{ remaining?: unknown }> =>
  postJson(`/api/check-ins/${sessionId}/answers`, args);

export const recordTranscriptSegment = (
  sessionId: string,
  segment: { speaker: Speaker; text: string; source: string },
): Promise<unknown> => postJson(`/api/check-ins/${sessionId}/transcript-segments`, segment);

export const completeCheckIn = (sessionId: string): Promise<unknown> =>
  postJson(`/api/check-ins/${sessionId}/complete`);

export const getDashboard = (sessionId: string): Promise<DashboardSessionView> =>
  getJson<DashboardSessionView>(`/api/check-ins/${sessionId}/dashboard-read-model`);

export const startBizCrushTranscription = (sessionId: string): Promise<unknown> =>
  postJson(`/api/check-ins/${sessionId}/bizcrush-transcription/start`);

// Raw PCM upload (application/octet-stream). Returns the fetch promise so callers
// can track it without it rejecting the caller's flow.
export function postBizCrushAudio(sessionId: string, bytes: Uint8Array): Promise<unknown> {
  const body = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(body).set(bytes);
  return fetch(`/api/check-ins/${sessionId}/bizcrush-transcription/audio`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body,
  });
}
