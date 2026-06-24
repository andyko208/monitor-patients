import { createRequire } from "node:module";
import type { BizCrushSocketFactory } from "./client.js";

const require = createRequire(import.meta.url);

export function createNodeWebSocketFactory(): BizCrushSocketFactory {
  const wsModule = require("ws") as {
    WebSocket?: new (url: string) => unknown;
  } & (new (url: string) => unknown);
  const WebSocketCtor = wsModule.WebSocket ?? wsModule;

  return (url: string) => {
    const socket = new WebSocketCtor(url) as {
      on?: (event: string, handler: (error?: unknown) => void) => void;
      addEventListener?: (event: string, handler: (error?: unknown) => void) => void;
    };
    socket.on?.("error", () => undefined);
    socket.addEventListener?.("error", () => undefined);
    return socket as ReturnType<BizCrushSocketFactory>;
  };
}
