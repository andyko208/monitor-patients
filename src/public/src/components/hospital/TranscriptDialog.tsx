import { useEffect, useRef } from "react";
import type { DashboardViewModel } from "../../lib/dashboard/mapReadModel.js";

// Native <dialog> transcript modal with chat bubbles, controlled by `open`.
export function TranscriptDialog({
  open,
  model,
  onClose,
}: {
  open: boolean;
  model: DashboardViewModel;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    else if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog id="transcriptDialog" className="transcript-dialog" ref={dialog} onClose={onClose}>
      <div className="dialog-header">
        <div>
          <h2>Full transcript</h2>
          <p className="dialog-subtitle" id="dialogSubtitle">
            {`${model.dialogDuration} · ${model.timeAgo}`}
          </p>
        </div>
        <button className="dialog-close-btn" type="button" aria-label="Close transcript" onClick={onClose}>
          <svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
      <div className="dialog-body" id="dialogTranscriptBody">
        {model.transcript.length === 0 ? (
          <div style={{ textAlign: "center", padding: "2rem", color: "var(--text-secondary)" }}>
            No transcript segments recorded.
          </div>
        ) : (
          model.transcript.map((turn, i) => (
            <div key={i} className={`chat-row ${turn.speaker}`}>
              <div className="chat-bubble">
                <span className="bubble-label">{turn.label}</span>
                <p className="bubble-text">{turn.text}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </dialog>
  );
}
