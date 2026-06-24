import { useState } from "react";
import type { DashboardViewModel } from "../../lib/dashboard/mapReadModel.js";
import { ClinicalSummary } from "./ClinicalSummary.js";
import { TranscriptDialog } from "./TranscriptDialog.js";

function HospitalHero({ model }: { model: DashboardViewModel | null }) {
  return (
    <header className="hospital-hero">
      <div className="hospital-avatar" aria-hidden="true">
        <svg viewBox="0 0 24 24">
          <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />
          <path d="M4 21a8 8 0 0 1 16 0" />
        </svg>
      </div>
      <div>
        <h1 id="hospitalPatientName">{model ? model.profile.name : "Patient dashboard"}</h1>
        <p id="hospitalPatientMeta">{model ? model.patientMeta : ""}</p>
        <p id="hospitalPatientCondition">{model ? model.profile.condition : ""}</p>
        <p id="hospitalSessionMeta">{model ? model.sessionMeta : ""}</p>
      </div>
    </header>
  );
}

export function HospitalView({
  model,
  error,
  hidden,
}: {
  model: DashboardViewModel | null;
  error: string | null;
  hidden?: boolean;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);

  return (
    <section className="hospital-shell" id="hospitalView" hidden={hidden}>
      <div className="hospital-inner">
        <HospitalHero model={model} />

        <div className="hospital-error" id="hospitalError" role="status">
          {error ?? ""}
        </div>

        {model ? (
          <div className="hospital-dashboard-content">
            <article className="checkin-card" id="checkinCard">
              <div className="card-meta">
                <div className="duration-pill">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
                    <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z" />
                  </svg>
                  <span id="cardDuration">{model.cardDuration}</span>
                </div>
                <span className="card-timestamp" id="cardTimestamp">
                  {model.timeAgo}
                </span>
              </div>

              <h2 className="card-title">SUMMARY</h2>
              <ClinicalSummary className="card-body" html={model.cardSummaryHtml} />

              <button
                className="view-transcript-btn"
                id="viewTranscriptBtn"
                type="button"
                onClick={() => setDialogOpen(true)}
              >
                View transcript
              </button>
            </article>
          </div>
        ) : null}

        {model ? <TranscriptDialog open={dialogOpen} model={model} onClose={() => setDialogOpen(false)} /> : null}
      </div>
    </section>
  );
}
