import { describe, expect, it } from "vitest";
import { PcmAudioBatcher } from "./batcher.js";

describe("PcmAudioBatcher", () => {
  it("coalesces small PCM frames before emitting a network payload", () => {
    const batcher = new PcmAudioBatcher(6);
    expect(batcher.push(new Uint8Array([1, 2]))).toBeNull();
    expect(batcher.push(new Uint8Array([3, 4]))).toBeNull();
    const emitted = batcher.push(new Uint8Array([5, 6, 7]));
    expect(emitted).not.toBeNull();
    expect(Array.from(emitted ?? [])).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(batcher.flush()).toBeNull();
  });

  it("flushes a partial final payload", () => {
    const batcher = new PcmAudioBatcher(6);
    expect(batcher.push(new Uint8Array([1, 2]))).toBeNull();
    expect(Array.from(batcher.flush() ?? [])).toEqual([1, 2]);
    expect(batcher.flush()).toBeNull();
  });

  it("ignores empty chunks", () => {
    const batcher = new PcmAudioBatcher(4);
    expect(batcher.push(new Uint8Array([]))).toBeNull();
    expect(batcher.flush()).toBeNull();
  });
});
