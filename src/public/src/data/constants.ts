// Behavioral constants ported verbatim from the original prototype (src/public/app.ts).
// Changing these changes runtime behavior, so they are centralized and covered by tests.

export const DEFAULT_PATIENT_ID = "pat_cardiac_demo";

export const INITIAL_CHECK_IN_PROMPT =
  "Start the check-in now. Greet the patient briefly, then ask the first configured question.";

export const COMPLETION_MESSAGE =
  "Thanks for your response. Your check-in has been saved and your care team can review it in the hospital dashboard.";

// Streaming agent transcript reveals one character every 45ms (speech-like pace).
export const AGENT_TRANSCRIPT_REVEAL_MS = 45;

// BizCrush PCM is coalesced into >=4096-byte payloads before posting.
export const BIZCRUSH_BATCH_BYTES = 4096;

// Cap on buffered pre-ready BizCrush audio: 10s at 16kHz * 2 bytes/sample.
export const MAX_PENDING_BIZCRUSH_AUDIO_BYTES = 16_000 * 2 * 10;

// Mic capture and playback sample rates.
export const MIC_SAMPLE_RATE = 16000;
export const PLAYBACK_SAMPLE_RATE = 24000;

// Safety margin added to the playback tail before finalizing a completed session.
export const PLAYBACK_TAIL_MARGIN_MS = 250;
