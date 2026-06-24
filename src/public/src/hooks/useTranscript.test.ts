import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTranscript } from "./useTranscript.js";
import * as api from "../lib/api.js";

beforeEach(() => {
  vi.spyOn(api, "recordTranscriptSegment").mockResolvedValue({});
});
afterEach(() => vi.restoreAllMocks());

describe("useTranscript", () => {
  it("shows patient fragments immediately as a single coalesced turn", () => {
    const { result } = renderHook(() => useTranscript("ses_1"));
    act(() => result.current.streamFragment("patient", "I feel short "));
    act(() => result.current.streamFragment("patient", "of breath today."));
    expect(result.current.turns).toHaveLength(1);
    expect(result.current.turns[0]).toMatchObject({ speaker: "patient", text: "I feel short of breath today." });
  });

  it("reveals agent text one character at a time at ~45ms cadence", () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useTranscript("ses_1"));
      act(() => result.current.streamFragment("agent", "Hello there."));
      expect(result.current.turns[0].text).toBe("H");

      act(() => vi.advanceTimersByTime(90));
      expect(result.current.turns[0].text).toBe("Hel");

      act(() => vi.advanceTimersByTime(500));
      expect(result.current.turns[0].text).toBe("Hello there.");
    } finally {
      vi.useRealTimers();
    }
  });

  it("finalizes and posts the previous turn when the speaker changes", () => {
    const post = vi.spyOn(api, "recordTranscriptSegment").mockResolvedValue({});
    const { result } = renderHook(() => useTranscript("ses_1"));
    act(() => result.current.streamFragment("patient", "I took my meds."));
    act(() => result.current.streamFragment("agent", "Great."));
    expect(post).toHaveBeenCalledWith("ses_1", { speaker: "patient", text: "I took my meds.", source: "gemini_live" });
  });

  it("adds a typed patient turn and posts it with source 'typed'", () => {
    const post = vi.spyOn(api, "recordTranscriptSegment").mockResolvedValue({});
    const { result } = renderHook(() => useTranscript("ses_1"));
    act(() => result.current.addTypedTurn("I am feeling fine."));
    expect(result.current.turns.at(-1)).toMatchObject({ speaker: "patient", text: "I am feeling fine." });
    expect(post).toHaveBeenCalledWith("ses_1", { speaker: "patient", text: "I am feeling fine.", source: "typed" });
  });

  it("does not post when there is no session id", () => {
    const post = vi.spyOn(api, "recordTranscriptSegment").mockResolvedValue({});
    const { result } = renderHook(() => useTranscript(null));
    act(() => result.current.addTypedTurn("hello"));
    expect(post).not.toHaveBeenCalled();
  });
});
