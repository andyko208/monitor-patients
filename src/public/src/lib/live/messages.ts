import type { LiveServerMessage } from "@google/genai";
import type { FunctionCall } from "../../types.js";

// Pure extractors over a Gemini Live server message. Centralizing these keeps the
// message-routing logic in useLiveSession thin and unit-testable.

export function hasModelTurn(message: LiveServerMessage): boolean {
  return Boolean(message.serverContent?.modelTurn);
}

// Base64 PCM audio chunks carried in modelTurn parts (24kHz output audio).
export function audioChunks(message: LiveServerMessage): string[] {
  const parts = message.serverContent?.modelTurn?.parts ?? [];
  const chunks: string[] = [];
  for (const part of parts) {
    const data = part.inlineData?.data;
    if (data) chunks.push(data);
  }
  return chunks;
}

export function inputText(message: LiveServerMessage): string | undefined {
  return message.serverContent?.inputTranscription?.text;
}

export function outputText(message: LiveServerMessage): string | undefined {
  return message.serverContent?.outputTranscription?.text;
}

export function isTurnComplete(message: LiveServerMessage): boolean {
  return Boolean(message.serverContent?.turnComplete);
}

export function functionCalls(message: LiveServerMessage): FunctionCall[] {
  return message.toolCall?.functionCalls ?? [];
}
