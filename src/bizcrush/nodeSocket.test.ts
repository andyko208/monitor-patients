import { describe, expect, it } from "vitest";
import { createNodeWebSocketFactory } from "./nodeSocket.js";

describe("createNodeWebSocketFactory", () => {
  it("returns a server-side WebSocket factory without relying on the global WebSocket", async () => {
    const originalWebSocket = globalThis.WebSocket;
    try {
      // Node 20 does not provide a global WebSocket. The BizCrush backend path
      // must still construct a WebSocket client explicitly.
      Reflect.deleteProperty(globalThis, "WebSocket");

      const factory = createNodeWebSocketFactory();
      const socket = factory("wss://example.invalid/stt/stream");

      expect(socket).toMatchObject({
        send: expect.any(Function),
        close: expect.any(Function),
        addEventListener: expect.any(Function),
      });
      socket.close();
    } finally {
      if (originalWebSocket) {
        globalThis.WebSocket = originalWebSocket;
      }
    }
  });
});
