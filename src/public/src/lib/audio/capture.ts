import { MIC_SAMPLE_RATE } from "../../data/constants.js";

// Mic capture: getUserMedia -> 16kHz AudioContext -> pcm-recorder worklet, which
// posts Int16 PCM frames the caller streams to Gemini Live. Ported verbatim from
// startMic(); dependencies are injected so it can be unit-tested without Web Audio.

export interface MicAudioContext {
  audioWorklet: { addModule(url: string): Promise<void> };
  createMediaStreamSource(stream: MediaStream): { connect(node: unknown): void };
  close?(): Promise<void> | void;
}
export interface MicWorkletNode {
  port: { onmessage: ((event: MessageEvent<Int16Array>) => void) | null };
}
export interface CaptureDeps {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  createAudioContext(options: { sampleRate: number }): MicAudioContext;
  createWorkletNode(context: MicAudioContext, name: string): MicWorkletNode;
}

const MIC_CONSTRAINTS: MediaStreamConstraints = {
  audio: {
    channelCount: 1,
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  },
};

function defaultDeps(): CaptureDeps {
  return {
    getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
    createAudioContext: (o) => new AudioContext(o) as unknown as MicAudioContext,
    createWorkletNode: (ctx, name) => new AudioWorkletNode(ctx as unknown as BaseAudioContext, name) as unknown as MicWorkletNode,
  };
}

export interface MicCapture {
  stop(): void;
}

export async function startCapture(
  onPcm: (bytes: Uint8Array) => void,
  deps: CaptureDeps = defaultDeps(),
): Promise<MicCapture> {
  const stream = await deps.getUserMedia(MIC_CONSTRAINTS);
  const context = deps.createAudioContext({ sampleRate: MIC_SAMPLE_RATE });
  await context.audioWorklet.addModule("/pcm-worklet.js");
  const source = context.createMediaStreamSource(stream);
  const recorder = deps.createWorkletNode(context, "pcm-recorder");
  recorder.port.onmessage = (event: MessageEvent<Int16Array>) => {
    onPcm(new Uint8Array(event.data.buffer.slice(0)));
  };
  source.connect(recorder);

  return {
    stop() {
      for (const track of stream.getTracks()) track.stop();
      void context.close?.();
    },
  };
}
