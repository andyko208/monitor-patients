import { describe, expect, it } from "vitest";
import { loadEnv } from "./env.js";

describe("loadEnv", () => {
  it("loads Gemini configuration without exposing optional BizCrush values", () => {
    const env = loadEnv({
      NODE_ENV: "test",
      PORT: "3000",
      GEMINI_API_KEY: "gemini-key",
      GEMINI_MODEL: "gemini-2.5-flash",
      BIZCRUSH_API_KEY: "bizcrush-key",
      BIZCRUSH_BASE_URL: "https://api.bizcrush.example",
      SESSION_SECRET: "secret",
    });

    expect(env.gemini.apiKey).toBe("gemini-key");
    expect(env.gemini.model).toBe("gemini-2.5-flash");
    expect(env.bizcrush.baseUrl).toBe("https://api.bizcrush.example");
    expect(env.server.port).toBe(3000);
  });

  it("rejects missing Gemini API key", () => {
    expect(() =>
      loadEnv({
        NODE_ENV: "test",
        GEMINI_MODEL: "gemini-2.5-flash",
        BIZCRUSH_API_KEY: "bizcrush-key",
        BIZCRUSH_BASE_URL: "https://api.bizcrush.example",
        SESSION_SECRET: "secret",
      }),
    ).toThrow(/GEMINI_API_KEY/);
  });
});
