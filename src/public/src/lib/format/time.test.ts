import { describe, expect, it } from "vitest";
import { formatDate, formatDuration, formatRelativeTime, formatSeconds } from "./time.js";

describe("formatDate", () => {
  it("returns the ISO date portion", () => {
    expect(formatDate("2026-06-20T18:04:00.000Z")).toBe("2026-06-20");
  });
  it("handles null and invalid input", () => {
    expect(formatDate(null)).toBe("not completed");
    expect(formatDate("nope")).toBe("nope");
  });
});

describe("formatDuration", () => {
  it("formats elapsed time as m:ss", () => {
    expect(formatDuration("2026-06-20T18:00:00.000Z", "2026-06-20T18:04:30.000Z")).toBe("4:30");
  });
  it("returns 0:00 when not completed", () => {
    expect(formatDuration("2026-06-20T18:00:00.000Z", null)).toBe("0:00");
  });
});

describe("formatSeconds", () => {
  it("formats a raw seconds count as m:ss", () => {
    expect(formatSeconds(270)).toBe("4:30");
    expect(formatSeconds(5)).toBe("0:05");
  });
});

describe("formatRelativeTime", () => {
  const base = Date.parse("2026-06-20T18:00:00.000Z");
  it("buckets by minutes, hours, and days", () => {
    expect(formatRelativeTime("2026-06-20T18:00:00.000Z", "x", base + 30_000)).toBe("just now");
    expect(formatRelativeTime("2026-06-20T18:00:00.000Z", "x", base + 5 * 60_000)).toBe("5m ago");
    expect(formatRelativeTime("2026-06-20T18:00:00.000Z", "x", base + 3 * 3_600_000)).toBe("3h ago");
    expect(formatRelativeTime("2026-06-20T18:00:00.000Z", "x", base + 2 * 86_400_000)).toBe("2d ago");
  });
  it("falls back to startedAt when completedAt is null", () => {
    expect(formatRelativeTime(null, "2026-06-20T18:00:00.000Z", base + 60_000)).toBe("1m ago");
  });
});
