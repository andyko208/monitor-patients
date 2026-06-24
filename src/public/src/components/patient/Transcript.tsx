import { useEffect, useRef } from "react";
import type { Turn } from "../../hooks/useTranscript.js";

const speakerLabel = (speaker: Turn["speaker"]) => (speaker === "agent" ? "Assistant" : "You");

// The scrollable conversation board. Keeps the latest line in view, matching the
// original scrollTranscriptToBottom behavior.
export function Transcript({ turns }: { turns: Turn[] }) {
  const viewport = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = viewport.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns]);

  return (
    <div className="transcription-area" id="transcriptViewport" ref={viewport}>
      <div id="transcript">
        {turns.map((turn) => (
          <div key={turn.id} className={`turn ${turn.speaker}`}>
            {`${speakerLabel(turn.speaker)}: ${turn.text}`}
          </div>
        ))}
      </div>
    </div>
  );
}
