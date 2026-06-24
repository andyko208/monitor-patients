import { describe, expect, it } from "vitest";
import type { LiveServerMessage } from "@google/genai";
import { audioChunks, functionCalls, hasModelTurn, inputText, isTurnComplete, outputText } from "./messages.js";

const msg = (m: unknown): LiveServerMessage => m as LiveServerMessage;

describe("live message extractors", () => {
  it("detects a model turn", () => {
    expect(hasModelTurn(msg({ serverContent: { modelTurn: { parts: [] } } }))).toBe(true);
    expect(hasModelTurn(msg({ serverContent: {} }))).toBe(false);
  });

  it("collects base64 audio chunks from modelTurn parts", () => {
    const m = msg({
      serverContent: { modelTurn: { parts: [{ inlineData: { data: "aaa" } }, { text: "x" }, { inlineData: { data: "bbb" } }] } },
    });
    expect(audioChunks(m)).toEqual(["aaa", "bbb"]);
    expect(audioChunks(msg({ serverContent: {} }))).toEqual([]);
  });

  it("reads input and output transcription text", () => {
    expect(inputText(msg({ serverContent: { inputTranscription: { text: "patient" } } }))).toBe("patient");
    expect(outputText(msg({ serverContent: { outputTranscription: { text: "agent" } } }))).toBe("agent");
    expect(inputText(msg({ serverContent: {} }))).toBeUndefined();
  });

  it("detects turn completion", () => {
    expect(isTurnComplete(msg({ serverContent: { turnComplete: true } }))).toBe(true);
    expect(isTurnComplete(msg({ serverContent: {} }))).toBe(false);
  });

  it("returns function calls or an empty list", () => {
    const calls = [{ id: "1", name: "record_answer", args: {} }];
    expect(functionCalls(msg({ toolCall: { functionCalls: calls } }))).toEqual(calls);
    expect(functionCalls(msg({}))).toEqual([]);
  });
});
