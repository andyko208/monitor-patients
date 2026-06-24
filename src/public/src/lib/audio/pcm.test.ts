import { describe, expect, it } from "vitest";
import { base64ToBytes, bytesToBase64, float32ToInt16, int16BytesToFloat32 } from "./pcm.js";

describe("float32ToInt16", () => {
  it("scales positive samples by 0x7fff and negative by 0x8000", () => {
    const out = float32ToInt16(new Float32Array([0, 1, -1, 0.5, -0.5]));
    expect(Array.from(out)).toEqual([0, 32767, -32768, Math.trunc(0.5 * 0x7fff), Math.trunc(-0.5 * 0x8000)]);
  });

  it("clamps out-of-range samples to [-1, 1]", () => {
    const out = float32ToInt16(new Float32Array([2, -2]));
    expect(Array.from(out)).toEqual([32767, -32768]);
  });
});

describe("int16BytesToFloat32", () => {
  it("divides by 32768 to map Int16 back to [-1, 1)", () => {
    const int16 = new Int16Array([0, 16384, -32768]);
    const bytes = new Uint8Array(int16.buffer);
    const float = int16BytesToFloat32(bytes);
    expect(Array.from(float)).toEqual([0, 0.5, -1]);
  });
});

describe("base64 round-trip", () => {
  it("encodes and decodes bytes losslessly", () => {
    const bytes = new Uint8Array([0, 1, 2, 254, 255, 128]);
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
  });

  it("handles an empty buffer", () => {
    expect(bytesToBase64(new Uint8Array([]))).toBe("");
    expect(Array.from(base64ToBytes(""))).toEqual([]);
  });
});
