import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";
import * as api from "./lib/api.js";
import type { DashboardSessionView } from "./types.js";

const view: DashboardSessionView = {
  sessionId: "ses_latest",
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

beforeEach(() => {
  localStorage.clear();
  document.body.className = "";
});
afterEach(() => vi.restoreAllMocks());

describe("App", () => {
  it("starts on the patient portal with the hospital view hidden", () => {
    render(<App />);
    expect(document.getElementById("patientView")).not.toHaveAttribute("hidden");
    expect(document.getElementById("hospitalView")).toHaveAttribute("hidden");
  });

  it("swaps to the hospital portal using the latest session id", async () => {
    const get = vi.spyOn(api, "getDashboard").mockResolvedValue(view);
    localStorage.setItem("latestSessionId", "ses_latest");
    render(<App />);

    await userEvent.click(screen.getByRole("button", { name: "Hospital" }));

    await waitFor(() => expect(screen.getByRole("heading", { name: "Jordan Lee" })).toBeInTheDocument());
    expect(get).toHaveBeenCalledWith("ses_latest");
    expect(document.body).toHaveClass("hospital-mode");
    expect(document.getElementById("patientView")).toHaveAttribute("hidden");

    await userEvent.click(screen.getByRole("button", { name: "Patient" }));
    expect(document.getElementById("patientView")).not.toHaveAttribute("hidden");
    expect(document.body).not.toHaveClass("hospital-mode");
  });
});
