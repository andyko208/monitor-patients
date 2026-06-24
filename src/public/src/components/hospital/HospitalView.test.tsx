import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { HospitalView } from "./HospitalView.js";
import { mapDashboard } from "../../lib/dashboard/mapReadModel.js";
import type { DashboardSessionView } from "../../types.js";

const NOW = Date.parse("2026-06-20T18:10:00.000Z");

const sampleView: DashboardSessionView = {
  sessionId: "ses_1",
  patientId: "pat_cardiac_demo",
  cadence: "daily",
  status: "completed",
  startedAt: "2026-06-20T18:00:00.000Z",
  completedAt: "2026-06-20T18:04:30.000Z",
  questionsAndAnswers: [],
  transcript: [
    { speaker: "agent", text: "Hello patient." },
    { speaker: "patient", text: "Hello AI." },
  ],
  safetySignals: [],
  summary: { summaryText: "Full summary.", shortSummary: "Brief patient check-in summary.", duration: 270, meetingNotes: null },
};

describe("HospitalView", () => {
  it("renders the hero and check-in card from the model", () => {
    render(<HospitalView model={mapDashboard(sampleView, NOW)} error={null} />);
    expect(screen.getByRole("heading", { name: "Jordan Lee" })).toBeInTheDocument();
    expect(screen.getByText("Age 58 · Cardiology")).toBeInTheDocument();
    expect(screen.getByText("4:30")).toBeInTheDocument(); // duration pill (seconds-based)
    expect(screen.getByText("Brief patient check-in summary.")).toBeInTheDocument();
  });

  it("opens and closes the transcript dialog with chat bubbles", async () => {
    render(<HospitalView model={mapDashboard(sampleView, NOW)} error={null} />);
    const dialog = document.getElementById("transcriptDialog") as HTMLDialogElement;
    expect(dialog.open).toBe(false);

    await userEvent.click(screen.getByRole("button", { name: "View transcript" }));
    expect(dialog.open).toBe(true);
    expect(screen.getByText("Hello patient.")).toBeInTheDocument();
    expect(screen.getByText("Hello AI.")).toBeInTheDocument();
    expect(screen.getByText("AI")).toBeInTheDocument();
    expect(screen.getByText("PATIENT")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Close transcript" }));
    expect(dialog.open).toBe(false);
  });

  it("shows an error and a placeholder hero when there is no model", () => {
    render(<HospitalView model={null} error="Missing sessionId." />);
    expect(screen.getByRole("heading", { name: "Patient dashboard" })).toBeInTheDocument();
    expect(screen.getByText("Missing sessionId.")).toBeInTheDocument();
    expect(document.getElementById("checkinCard")).toBeNull();
  });
});
