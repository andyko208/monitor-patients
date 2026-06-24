import type { Db } from "../database.js";
import { createAnswerRepository } from "./answerRepository.js";
import { createSessionRepository } from "./sessionRepository.js";
import { createSummaryRepository } from "./summaryRepository.js";
import { createTranscriptRepository } from "./transcriptRepository.js";

export function createRepositories(db: Db) {
  return {
    sessions: createSessionRepository(db),
    transcripts: createTranscriptRepository(db),
    answers: createAnswerRepository(db),
    summaries: createSummaryRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
