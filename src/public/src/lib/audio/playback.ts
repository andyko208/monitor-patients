import { base64ToBytes, int16BytesToFloat32 } from "./pcm.js";
import { PLAYBACK_SAMPLE_RATE } from "../../data/constants.js";

// Minimal slice of the Web Audio API the player needs, so it can be faked in tests.
export interface PlaybackContext {
  readonly currentTime: number;
  readonly destination: unknown;
  createBuffer(channels: number, length: number, sampleRate: number): PlaybackBuffer;
  createBufferSource(): PlaybackSource;
  close?(): Promise<void> | void;
}
interface PlaybackBuffer {
  readonly duration: number;
  getChannelData(channel: number): Float32Array;
}
interface PlaybackSource {
  buffer: PlaybackBuffer | null;
  connect(destination: unknown): void;
  start(when: number): void;
}

function defaultContextFactory(sampleRate: number): PlaybackContext {
  return new AudioContext({ sampleRate }) as unknown as PlaybackContext;
}

// Schedules incoming 24kHz PCM chunks back-to-back so playback never overlaps,
// tracking a cursor exactly as the original playPcm24k() did.
export class PcmPlayer {
  private ctx: PlaybackContext | null = null;
  private cursor = 0;

  constructor(
    private readonly sampleRate = PLAYBACK_SAMPLE_RATE,
    private readonly createContext: (sampleRate: number) => PlaybackContext = defaultContextFactory,
  ) {}

  play(base64: string): void {
    if (!this.ctx) {
      this.ctx = this.createContext(this.sampleRate);
      this.cursor = this.ctx.currentTime;
    }
    const float = int16BytesToFloat32(base64ToBytes(base64));
    const buffer = this.ctx.createBuffer(1, float.length, this.sampleRate);
    buffer.getChannelData(0).set(float);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(this.ctx.destination);
    this.cursor = Math.max(this.cursor, this.ctx.currentTime);
    source.start(this.cursor);
    this.cursor += buffer.duration;
  }

  // Milliseconds of scheduled-but-unplayed audio, plus a safety margin. Used to
  // delay session finalization until the agent's final words finish playing.
  tailDelayMs(marginMs: number): number {
    if (!this.ctx) return 0;
    const remainingMs = Math.max(0, (this.cursor - this.ctx.currentTime) * 1000);
    return remainingMs > 0 ? Math.ceil(remainingMs) + marginMs : 0;
  }

  close(): void {
    void this.ctx?.close?.();
    this.ctx = null;
  }
}
