import { describe, expect, it, vi } from "vitest";
import { BizCrushRelay, type BizCrushDeps } from "./bizcrush.js";

function makeRelay(deps: Partial<BizCrushDeps> = {}, maxPending = 1000, batchBytes = 6) {
  const audio = vi.fn(async (_sessionId: string, _bytes: Uint8Array) => undefined);
  const start = deps.start ?? vi.fn(async (_sessionId: string) => undefined);
  const relay = new BizCrushRelay("ses_1", { start, audio, ...deps }, maxPending, batchBytes);
  return { relay, audio, start };
}

describe("BizCrushRelay", () => {
  it("buffers audio until /start resolves, then drains and batches it", async () => {
    const { relay, audio } = makeRelay();
    const startP = relay.start(); // fired first, like real usage
    relay.queue(new Uint8Array([1, 2, 3, 4])); // buffered (not ready yet)
    expect(audio).not.toHaveBeenCalled();

    await startP; // resolves -> drains [1,2,3,4] into the batcher
    relay.queue(new Uint8Array([5, 6])); // 4 buffered + 2 = 6 >= batch -> flush

    expect(audio).toHaveBeenCalledTimes(1);
    expect(Array.from(audio.mock.calls[0][1])).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it("disables the relay and drops audio when /start fails", async () => {
    const start = vi.fn(async () => {
      throw new Error("BIZCRUSH_DOWN");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { relay, audio } = makeRelay({ start });

    relay.queue(new Uint8Array([1, 2]));
    const ok = await relay.start();
    relay.queue(new Uint8Array([3, 4]));
    await relay.flush();

    expect(ok).toBe(false);
    expect(audio).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("flushes a partial payload and awaits in-flight posts", async () => {
    const { relay, audio } = makeRelay();
    await relay.start();
    relay.queue(new Uint8Array([1, 2])); // below threshold
    await relay.flush();
    expect(audio).toHaveBeenCalledTimes(1);
    expect(Array.from(audio.mock.calls[0][1])).toEqual([1, 2]);
  });

  it("bounds the pre-ready buffer to maxPendingBytes", async () => {
    const { relay, audio } = makeRelay({}, 4, 100);
    const startP = relay.start();
    relay.queue(new Uint8Array([1, 2, 3])); // 3 bytes buffered
    relay.queue(new Uint8Array([4, 5, 6])); // 6 > 4 -> drop oldest, keep [4,5,6]
    await startP;
    await relay.flush();
    expect(Array.from(audio.mock.calls[0][1])).toEqual([4, 5, 6]);
  });
});
