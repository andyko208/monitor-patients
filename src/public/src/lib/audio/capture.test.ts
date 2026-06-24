import { describe, expect, it, vi } from "vitest";
import { startCapture, type CaptureDeps } from "./capture.js";

function makeDeps() {
  const track = { stop: vi.fn() };
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const close = vi.fn();
  const addModule = vi.fn(async () => undefined);
  const connect = vi.fn();
  const node = { port: { onmessage: null as ((e: MessageEvent<Int16Array>) => void) | null } };
  const context = {
    audioWorklet: { addModule },
    createMediaStreamSource: vi.fn(() => ({ connect })),
    close,
  };
  const deps: CaptureDeps = {
    getUserMedia: vi.fn(async () => stream),
    createAudioContext: vi.fn(() => context),
    createWorkletNode: vi.fn(() => node),
  };
  return { deps, track, close, addModule, connect, node };
}

describe("startCapture", () => {
  it("wires the mic to the pcm-recorder worklet and forwards PCM frames", async () => {
    const { deps, node, connect, addModule } = makeDeps();
    const onPcm = vi.fn();
    await startCapture(onPcm, deps);

    expect(addModule).toHaveBeenCalledWith("/pcm-worklet.js");
    expect(deps.createWorkletNode).toHaveBeenCalledWith(expect.anything(), "pcm-recorder");
    expect(connect).toHaveBeenCalled();

    const frame = new Int16Array([10, 20, 30]);
    node.port.onmessage?.({ data: frame } as MessageEvent<Int16Array>);
    expect(onPcm).toHaveBeenCalledTimes(1);
    expect(Array.from(onPcm.mock.calls[0][0] as Uint8Array)).toEqual(Array.from(new Uint8Array(frame.buffer)));
  });

  it("stops tracks and closes the context on stop()", async () => {
    const { deps, track, close } = makeDeps();
    const capture = await startCapture(vi.fn(), deps);
    capture.stop();
    expect(track.stop).toHaveBeenCalled();
    expect(close).toHaveBeenCalled();
  });
});
