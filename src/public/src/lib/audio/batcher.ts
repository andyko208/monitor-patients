// Coalesces small PCM frames into >= minBytes payloads before they are posted to
// BizCrush. Ported verbatim from the original src/public/audioBatcher.ts.
export class PcmAudioBatcher {
  private readonly chunks: Uint8Array[] = [];
  private byteLength = 0;

  constructor(private readonly minBytes: number) {}

  push(chunk: Uint8Array): Uint8Array | null {
    if (chunk.byteLength === 0) return null;
    this.chunks.push(chunk);
    this.byteLength += chunk.byteLength;
    if (this.byteLength < this.minBytes) return null;
    return this.flush();
  }

  flush(): Uint8Array | null {
    if (this.byteLength === 0) return null;
    const output = new Uint8Array(this.byteLength);
    let offset = 0;
    for (const chunk of this.chunks) {
      output.set(chunk, offset);
      offset += chunk.byteLength;
    }
    this.chunks.length = 0;
    this.byteLength = 0;
    return output;
  }
}
