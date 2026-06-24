import { GoogleGenAI, Modality } from "@google/genai";
import type { AppEnv } from "../config/env.js";
import type { Cadence, Question } from "../domain/types.js";
import { buildLiveSystemInstruction } from "./promptBuilder.js";
import { checkInTools } from "./tools.js";

export type LiveTokenResult = {
  token: string;
  expiresAt: string;
  model: string;
};

/**
 * Issues a short-lived, single-use ephemeral token for the browser to connect
 * directly to the Gemini Live API. The system instruction and tools are LOCKED
 * into the token server-side, so the browser cannot change the agent's behavior.
 * The browser never receives GEMINI_API_KEY.
 */
export async function issueLiveToken(
  env: AppEnv,
  conversation: { cadence: Cadence; questions: Question[] },
): Promise<LiveTokenResult> {
  const ai = new GoogleGenAI({
    apiKey: env.gemini.apiKey,
    httpOptions: { apiVersion: "v1alpha" },
  });

  const ttlMs = env.gemini.ephemeralTokenTtlSeconds * 1000;
  const newSessionExpireAt = new Date(Date.now() + 60_000).toISOString();
  const expireAt = new Date(Date.now() + ttlMs).toISOString();

  const authToken = await ai.authTokens.create({
    config: {
      uses: 1,
      expireTime: expireAt,
      newSessionExpireTime: newSessionExpireAt,
      liveConnectConstraints: {
        model: env.gemini.liveModel,
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: buildLiveSystemInstruction(conversation),
          tools: checkInTools,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
      },
      // NOTE: `lockAdditionalFields` is intentionally omitted. Setting it (even to
      // `[]`) makes the SDK build a constraint field mask, and `tools` /
      // transcription fields are rejected by the server with
      // "field_mask is invalid for BidiGenerateContentSetup". Omitting it still
      // applies our system instruction + tools as the locked session config
      // (verified: the model obeys the server-issued persona). Defense-in-depth
      // against client override remains a production gate — the backend already
      // validates every relayed tool call against the cadence's question set.
    },
  });

  if (!authToken.name) {
    throw new Error("Gemini did not return an ephemeral token name");
  }

  return {
    token: authToken.name,
    expiresAt: expireAt,
    model: env.gemini.liveModel,
  };
}
