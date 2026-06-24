import "dotenv/config";
import { BizCrushArchiveClient, BizCrushLiveTranscriptionSession } from "./bizcrush/client.js";
import { createNodeWebSocketFactory } from "./bizcrush/nodeSocket.js";
import { loadEnv } from "./config/env.js";
import { createDatabase } from "./db/database.js";
import { createRepositories } from "./db/repositories/index.js";
import { createGeminiSummarizer } from "./gemini/summarizer.js";
import { buildServer } from "./server.js";
import { createCheckInService } from "./services/checkInService.js";

async function main(): Promise<void> {
  const env = loadEnv();
  const db = createDatabase(env.storage.databaseUrl);
  const repos = createRepositories(db);
  const archive = new BizCrushArchiveClient({
    apiKey: env.bizcrush.apiKey,
    baseUrl: env.bizcrush.baseUrl,
    timeoutMs: env.bizcrush.timeoutMs,
  });
  const bizcrushConfig = {
    apiKey: env.bizcrush.apiKey,
    baseUrl: env.bizcrush.baseUrl,
    timeoutMs: env.bizcrush.timeoutMs,
  };
  const liveTranscriptions = new Map<string, BizCrushLiveTranscriptionSession>();
  const bizcrushSocketFactory = createNodeWebSocketFactory();
  const summarize = createGeminiSummarizer(env);
  const service = createCheckInService({
    repos,
    summarize,
    archive,
    postSessionNotes: {
      async start(sessionId, title) {
        const existing = liveTranscriptions.get(sessionId);
        if (existing) return;
        liveTranscriptions.set(
          sessionId,
          await BizCrushLiveTranscriptionSession.start(bizcrushConfig, title, bizcrushSocketFactory),
        );
      },
      sendPcm(sessionId, chunk) {
        liveTranscriptions.get(sessionId)?.sendPcm(chunk);
      },
      async finalize(sessionId) {
        const session = liveTranscriptions.get(sessionId);
        if (!session) {
          throw new Error(`No BizCrush transcription stream for session ${sessionId}`);
        }
        try {
          return await session.finalize();
        } finally {
          liveTranscriptions.delete(sessionId);
        }
      },
    },
    onArchiveError: (error) => console.warn(`BizCrush archive failed: ${error.message}`),
  });

  const app = buildServer({ env, repos, service });
  await app.listen({ port: env.server.port, host: "0.0.0.0" });

  // eslint-disable-next-line no-console
  console.log(`Patient check-in server listening on ${env.server.baseUrl} (port ${env.server.port})`);
  console.log(`Live model: ${env.gemini.liveModel} | Live API enabled: ${env.gemini.liveApiEnabled}`);
}

main().catch((error) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server:", error);
  process.exit(1);
});
