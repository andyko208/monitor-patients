import { useEffect } from "react";
import { useLiveSession } from "../../hooks/useLiveSession.js";
import { Transcript } from "./Transcript.js";
import { TypedInput } from "./TypedInput.js";

const BUSY_STATUSES = new Set(["creating session", "requesting voice token", "summarizing"]);

function formatTimer(seconds: number): string {
  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

function ButtonIcon({ status, isListening }: { status: string; isListening: boolean }) {
  if (BUSY_STATUSES.has(status)) {
    return (
      <svg
        className="spinner"
        viewBox="0 0 24 24"
        style={{ width: 24, height: 24, fill: "none", stroke: "currentColor", strokeWidth: 3 }}
      >
        <circle cx="12" cy="12" r="10" strokeDasharray="40 20" strokeDashoffset="0" />
      </svg>
    );
  }
  if (isListening) {
    return (
      <svg viewBox="0 0 24 24">
        <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24">
      <path d="M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z" />
    </svg>
  );
}

export function PatientView({ hidden }: { hidden?: boolean }) {
  const live = useLiveSession();
  const busy = BUSY_STATUSES.has(live.status);
  const typedEnabled = live.isListening || live.status.startsWith("mic unavailable");

  // Drive the pulse-ring animation via the body class the original CSS targets.
  useEffect(() => {
    document.body.classList.toggle("listening-active", live.isListening);
    return () => document.body.classList.remove("listening-active");
  }, [live.isListening]);

  return (
    <section id="patientView" hidden={hidden}>
      <div className="app-container">
        <div className="glass-card">
          <div className="card-header">
            <h1>Patient Check-In</h1>
            <div className="status-container">
              <span id="status">{live.status}</span>
            </div>
          </div>

          <Transcript turns={live.turns} />

          <div className="action-controls">
            <button id="start" type="button" aria-label="Start Conversation" disabled={busy} onClick={live.toggle}>
              <ButtonIcon status={live.status} isListening={live.isListening} />
            </button>

            <div className="timer-display" id="timer">
              {formatTimer(live.seconds)}
            </div>

            <div className="state-label" id="state-label">
              {live.stateLabel}
            </div>
          </div>

          <TypedInput disabled={!typedEnabled} onSend={live.sendTyped} />

          <div className="summary-overlay" id="summaryPanel" hidden={!live.summaryVisible}>
            <h2>Thank you</h2>
            <div className="summary-content">
              <pre id="summary">{live.summaryMessage}</pre>
            </div>
            {live.dashboardHref ? (
              <a className="dashboard-link" id="dashboardLink" href={live.dashboardHref}>
                View hospital dashboard
              </a>
            ) : null}
            <button className="restart-btn" type="button" onClick={() => window.location.reload()}>
              New Check-In
            </button>
          </div>
        </div>
      </div>

      <p className="consent">
        This is a prototype check-in. By starting, you consent to mic transcribing. Audio is not stored. Not medical
        advice. In an emergency, call your local emergency number.
      </p>
    </section>
  );
}
