import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type Db } from "../database.js";
import { createRepositories, type Repositories } from "./index.js";

describe("repositories round-trip", () => {
  let db: Db;
  let repos: Repositories;

  beforeEach(() => {
    db = createDatabase(":memory:");
    repos = createRepositories(db);
  });

  afterEach(() => {
    db.close();
  });

  it("creates a session, records an answer with a safety signal, and reads them back", () => {
    const session = repos.sessions.create({ cadence: "daily", currentQuestionId: "daily_medications_taken" });
    expect(session.status).toBe("created");

    repos.transcripts.append({
      sessionId: session.id,
      speaker: "patient",
      text: "Yes, I took my aspirin and heart pills.",
      source: "gemini_live",
      questionId: "daily_medications_taken",
    });

    const answer = repos.answers.record({
      sessionId: session.id,
      questionId: "daily_medications_taken",
      answerText: "Took all medications including aspirin.",
      completeness: "complete",
      safetySignals: [{ type: "adherence", severity: "low", label: "meds_taken" }],
    });
    expect(answer.id).toMatch(/^ans_/);

    expect(repos.answers.listBySession(session.id)).toHaveLength(1);
    expect(repos.answers.listSignalsBySession(session.id)).toHaveLength(1);
    expect(repos.transcripts.listBySession(session.id)).toHaveLength(1);
  });

  it("updates session status immutably and persists summaries", () => {
    const session = repos.sessions.create({ cadence: "weekly" });
    const completed = repos.sessions.update(session.id, {
      status: "completed",
      completedAt: new Date().toISOString(),
    });

    expect(completed.status).toBe("completed");
    expect(session.status).toBe("created"); // original object untouched
    expect(repos.sessions.findById(session.id)?.status).toBe("completed");

    repos.summaries.create({
      sessionId: session.id,
      provider: "bizcrush",
      summaryText: "Weekly check-in summary.",
      meetingNotes: "Notes...",
      duration: 120,
      shortSummary: "A brief 1-2 sentence summary.",
    });
    const summary = repos.summaries.findBySession(session.id);
    expect(summary?.summaryText).toContain("Weekly");
    expect(summary?.duration).toBe(120);
    expect(summary?.shortSummary).toBe("A brief 1-2 sentence summary.");
  });
});
