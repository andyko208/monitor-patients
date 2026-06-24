import { describe, expect, it } from "vitest";
import type { DashboardSessionView } from "../../types.js";
import { hasReviewSignal, mapDashboard } from "./mapReadModel.js";

const NOW = Date.parse("2026-06-20T18:10:00.000Z");

function view(overrides: Partial<DashboardSessionView> = {}): DashboardSessionView {
  return {
    sessionId: "ses_1",
    patientId: "pat_cardiac_demo",
    cadence: "daily",
    status: "completed",
    startedAt: "2026-06-20T18:00:00.000Z",
    completedAt: "2026-06-20T18:04:30.000Z",
    questionsAndAnswers: [],
    transcript: [],
    safetySignals: [],
    summary: null,
    ...overrides,
  };
}

describe("hasReviewSignal", () => {
  it("flags high/critical safety signals", () => {
    expect(
      hasReviewSignal(view({ safetySignals: [{ type: "symptom", severity: "critical", label: "x", evidence: null }] })),
    ).toBe(true);
  });
  it("flags risk language in the summary", () => {
    expect(hasReviewSignal(view({ summary: { summaryText: "Patient has chest pain.", meetingNotes: null } }))).toBe(true);
  });
  it("returns false for stable check-ins", () => {
    expect(hasReviewSignal(view({ summary: { summaryText: "Stable and well.", meetingNotes: null } }))).toBe(false);
  });
});

describe("mapDashboard", () => {
  it("derives patient + session metadata from the profile", () => {
    const vm = mapDashboard(view(), NOW);
    expect(vm.profile.name).toBe("Jordan Lee");
    expect(vm.patientMeta).toBe("Age 58 · Cardiology");
    expect(vm.sessionMeta).toBe("Last check-in 2026-06-20");
    expect(vm.timeAgo).toBe("5m ago");
  });

  it("prefers summary.duration seconds for the card, formatDuration for the dialog", () => {
    const vm = mapDashboard(view({ summary: { summaryText: "ok", shortSummary: "short", duration: 270, meetingNotes: null } }), NOW);
    expect(vm.cardDuration).toBe("4:30");
    expect(vm.dialogDuration).toBe("4:30");
    expect(vm.cardSummaryHtml).toContain("short");
  });

  it("escapes unsafe summary HTML and surfaces a review banner", () => {
    const vm = mapDashboard(
      view({
        safetySignals: [{ type: "symptom", severity: "critical", label: "severe chest pain", evidence: "reports pain" }],
        summary: { summaryText: "**Risk** <img src=x onerror=alert(1)>", meetingNotes: null },
      }),
      NOW,
    );
    expect(vm.needsReview).toBe(true);
    expect(vm.reviewReason).toContain("High-priority risk evidence");
    expect(vm.risks[0]).toBe("CRITICAL: severe chest pain — reports pain");
    expect(vm.summaryHtml).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(vm.summaryHtml).not.toContain("<img");
  });

  it("maps transcript turns into chat-bubble descriptors", () => {
    const vm = mapDashboard(
      view({
        transcript: [
          { speaker: "agent", text: "Hello patient." },
          { speaker: "patient", text: "Hello AI." },
        ],
      }),
      NOW,
    );
    expect(vm.transcript).toEqual([
      { speaker: "agent", label: "AI", text: "Hello patient." },
      { speaker: "patient", label: "PATIENT", text: "Hello AI." },
    ]);
    expect(vm.transcriptLines).toEqual(["Assistant: Hello patient.", "Patient: Hello AI."]);
  });

  it("falls back to a placeholder when no summary exists", () => {
    const vm = mapDashboard(view(), NOW);
    expect(vm.cardSummaryHtml).toContain("No clinical summary is available");
  });
});
