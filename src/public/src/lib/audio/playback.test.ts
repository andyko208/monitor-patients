import { describe, expect, it, vi } from "vitest";
import { PcmPlayer, type PlaybackContext } from "./playback.js";
import { bytesToBase64 } from "./pcm.js";

// Fake context with a controllable clock; createBuffer reports duration = frames/rate
// so scheduling math is deterministic.
function createFakeContext(rate: number) {
  const starts: number[] = [];
  const ctx = {
    currentTime: 0,
    destination: {},
    createBuffer(_channels: number, length: number, sampleRate: number) {
      return { duration: length / sampleRate, getChannelData: () => new Float32Array(length) };
    },
    createBufferSource() {
      return {
        buffer: null,
        connect: vi.fn(),
        start: (when: number) => starts.push(when),
      };
    },
    close: vi.fn(),
  };
  return { ctx: ctx as unknown as PlaybackContext, raw: ctx, starts };
}

// 8 bytes -> 4 Int16 samples; at rate 4 the buffer duration is 1.0s.
const FOUR_SAMPLE_B64 = bytesToBase64(new Uint8Array(8));

describe("PcmPlayer", () => {
  it("schedules consecutive chunks back-to-back using a cursor", () => {
    const { ctx, starts } = createFakeContext(4);
    const player = new PcmPlayer(4, () => ctx);

    player.play(FOUR_SAMPLE_B64);
    player.play(FOUR_SAMPLE_B64);

    expect(starts).toEqual([0, 1]); // second chunk starts exactly when the first ends
  });

  it("never schedules in the past when the clock has advanced", () => {
    const fake = createFakeContext(4);
    const player = new PcmPlayer(4, () => fake.ctx);

    player.play(FOUR_SAMPLE_B64); // cursor -> 1.0
    fake.raw.currentTime = 5; // clock jumped past the cursor
    player.play(FOUR_SAMPLE_B64);

    expect(fake.starts).toEqual([0, 5]);
  });

  it("reports remaining tail plus margin, rounded up", () => {
    const fake = createFakeContext(4);
    const player = new PcmPlayer(4, () => fake.ctx);

    expect(player.tailDelayMs(250)).toBe(0); // no context yet
    player.play(FOUR_SAMPLE_B64); // cursor -> 1.0s
    expect(player.tailDelayMs(250)).toBe(1250);

    fake.raw.currentTime = 0.5;
    expect(player.tailDelayMs(250)).toBe(750);

    fake.raw.currentTime = 1.0;
    expect(player.tailDelayMs(250)).toBe(0); // fully played out
  });

  it("closes and resets the underlying context", () => {
    const fake = createFakeContext(4);
    const player = new PcmPlayer(4, () => fake.ctx);
    player.play(FOUR_SAMPLE_B64);
    player.close();
    expect(fake.raw.close).toHaveBeenCalled();
    expect(player.tailDelayMs(250)).toBe(0);
  });
});
