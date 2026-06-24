import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useDashboard } from "./useDashboard.js";
import * as api from "../lib/api.js";
import type { DashboardSessionView } from "../types.js";

afterEach(() => vi.restoreAllMocks());

const view: DashboardSessionView = {
  sessionId: "ses_1",
  patientId: "pat_cardiac_demo",
  cadence: "daily",
  status: "completed",
  startedAt: "2026-06-20T18:00:00.000Z",
  completedAt: "2026-06-20T18:04:00.000Z",
  questionsAndAnswers: [],
  transcript: [],
  safetySignals: [],
  summary: { summaryText: "Stable.", meetingNotes: null },
};

describe("useDashboard", () => {
  it("loads and maps a dashboard view", async () => {
    vi.spyOn(api, "getDashboard").mockResolvedValue(view);
    const { result } = renderHook(() => useDashboard());
    await act(async () => {
      await result.current.load("ses_1");
    });
    expect(result.current.model?.profile.name).toBe("Jordan Lee");
    expect(result.current.error).toBeNull();
  });

  it("reports a missing-session error without fetching", async () => {
    const get = vi.spyOn(api, "getDashboard");
    const { result } = renderHook(() => useDashboard());
    await act(async () => {
      await result.current.load(null);
    });
    expect(result.current.error).toContain("Missing sessionId");
    expect(get).not.toHaveBeenCalled();
  });

  it("surfaces fetch errors", async () => {
    vi.spyOn(api, "getDashboard").mockRejectedValue(new Error("boom"));
    const { result } = renderHook(() => useDashboard());
    await act(async () => {
      await result.current.load("ses_1");
    });
    await waitFor(() => expect(result.current.error).toContain("Unable to load dashboard: boom"));
  });
});
