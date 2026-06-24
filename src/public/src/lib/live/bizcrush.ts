import { PcmAudioBatcher } from "../audio/batcher.js";
import { postBizCrushAudio, startBizCrushTranscription } from "../api.js";
import { BIZCRUSH_BATCH_BYTES, MAX_PENDING_BIZCRUSH_AUDIO_BYTES } from "../../data/constants.js";

export interface BizCrushDeps {
  start: (sessionId: string) => Promise<unknown>;
  audio: (sessionId: string, bytes: Uint8Array) => Promise<unknown>;
}

const defaultDeps: BizCrushDeps = { start: startBizCrushTranscription, audio: postBizCrushAudio };

// Client-side relay for BizCrush live transcription, ported verbatim from the
// prototype. Audio captured before /start resolves is buffered (bounded); once
// ready it is coalesced into >=4096-byte payloads. If /start fails the relay
// disables itself and silently drops audio (BizCrush is an optional add-on).
export class BizCrushRelay {
  private readonly batcher: PcmAudioBatcher;
  private pending: Uint8Array[] = [];
  private pendingBytes = 0;
  private ready = false;
  private disabled = false;
  private startPromise: Promise<boolean> | null = null;
  private inflight: Array<Promise<unknown>> = [];

  constructor(
    private readonly sessionId: string,
    private readonly deps: BizCrushDeps = defaultDeps,
    private readonly maxPendingBytes = MAX_PENDING_BIZCRUSH_AUDIO_BYTES,
    batchBytes = BIZCRUSH_BATCH_BYTES,
  ) {
    this.batcher = new PcmAudioBatcher(batchBytes);
  }

  start(): Promise<boolean> {
    if (this.startPromise) return this.startPromise;
    this.ready = false;
    this.disabled = false;
    this.clearPending();
    this.startPromise = this.deps
      .start(this.sessionId)
      .then(() => {
        this.ready = true;
        this.drainPending();
        return true;
      })
      .catch((error: unknown) => {
        this.disabled = true;
        this.ready = false;
        this.clearPending();
        console.warn(`BizCrush transcription disabled: ${(error as Error).message}`);
        return false;
      });
    return this.startPromise;
  }

  queue(bytes: Uint8Array): void {
    if (this.disabled) return;
    if (!this.ready) {
      this.buffer(bytes);
      return;
    }
    const payload = this.batcher.push(bytes);
    if (payload) this.post(payload);
  }

  async flush(): Promise<void> {
    if (this.startPromise) await this.startPromise;
    if (!this.ready || this.disabled) {
      this.clearPending();
      await Promise.allSettled(this.inflight.splice(0));
      return;
    }
    this.drainPending();
    const payload = this.batcher.flush();
    if (payload) this.post(payload);
    await Promise.allSettled(this.inflight.splice(0));
  }

  private post(bytes: Uint8Array): void {
    this.inflight.push(Promise.resolve(this.deps.audio(this.sessionId, bytes)).catch(() => undefined));
  }

  private buffer(bytes: Uint8Array): void {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    this.pending.push(copy);
    this.pendingBytes += copy.byteLength;
    while (this.pendingBytes > this.maxPendingBytes) {
      const dropped = this.pending.shift();
      this.pendingBytes -= dropped?.byteLength ?? 0;
    }
  }

  private drainPending(): void {
    const chunks = this.pending.splice(0);
    this.pendingBytes = 0;
    for (const chunk of chunks) this.queue(chunk);
  }

  private clearPending(): void {
    this.pending = [];
    this.pendingBytes = 0;
  }
}
