import type { DashboardSessionView, PatientProfile, Speaker } from "../../types.js";
import { getProfile } from "../../data/patientProfiles.js";
import { formatDate, formatDuration, formatRelativeTime, formatSeconds } from "../format/time.js";
import { formatSummaryMarkdown } from "../format/markdown.js";

const NO_SUMMARY_HTML = "<p>No clinical summary is available for this check-in yet.</p>";
const REVIEW_REASON = "High-priority risk evidence was detected in the patient check-in.";

export interface DashboardViewModel {
  profile: PatientProfile;
  patientMeta: string;
  sessionMeta: string;
  needsReview: boolean;
  reviewReason: string;
  cardDuration: string;
  dialogDuration: string;
  timeAgo: string;
  summaryHtml: string;
  cardSummaryHtml: string;
  risks: string[];
  qa: string[];
  transcriptLines: string[];
  transcript: Array<{ speaker: Speaker; label: string; text: string }>;
}

// Whether a clinician-review banner should show: any high/critical safety signal,
// or risk language in the summary text. Ported verbatim from the prototype.
export function hasReviewSignal(view: DashboardSessionView): boolean {
  const severeSignal = view.safetySignals.some((s) => s.severity === "critical" || s.severity === "high");
  const summaryText = view.summary?.summaryText.toLowerCase() ?? "";
  return severeSignal || /\b(critical|severe chest pain|chest pain|urgent|emergency)\b/.test(summaryText);
}

export function mapDashboard(view: DashboardSessionView, now: number = Date.now()): DashboardViewModel {
  const profile = getProfile(view.patientId);
  const completedOrStarted = view.completedAt ?? view.startedAt;
  const needsReview = hasReviewSignal(view);

  const cardDuration =
    view.summary && typeof view.summary.duration === "number"
      ? formatSeconds(view.summary.duration)
      : formatDuration(view.startedAt, view.completedAt);

  const summaryText = view.summary?.summaryText;
  const cardSource = view.summary?.shortSummary || view.summary?.summaryText;

  return {
    profile,
    patientMeta: `Age ${profile.age} · ${profile.specialty}`,
    sessionMeta: `Last check-in ${formatDate(completedOrStarted)}`,
    needsReview,
    reviewReason: needsReview ? REVIEW_REASON : "",
    cardDuration,
    dialogDuration: formatDuration(view.startedAt, view.completedAt),
    timeAgo: formatRelativeTime(view.completedAt, view.startedAt, now),
    summaryHtml: summaryText ? formatSummaryMarkdown(summaryText) : NO_SUMMARY_HTML,
    cardSummaryHtml: cardSource ? formatSummaryMarkdown(cardSource) : NO_SUMMARY_HTML,
    risks: view.safetySignals.map((s) => `${s.severity.toUpperCase()}: ${s.label}${s.evidence ? ` — ${s.evidence}` : ""}`),
    qa: view.questionsAndAnswers.map((a) => `${a.prompt}\n${a.answerText} (${a.completeness})`),
    transcriptLines: view.transcript.map((s) => `${s.speaker === "patient" ? "Patient" : "Assistant"}: ${s.text}`),
    transcript: view.transcript.map((s) => ({
      speaker: s.speaker,
      label: s.speaker === "patient" ? "PATIENT" : "AI",
      text: s.text,
    })),
  };
}
