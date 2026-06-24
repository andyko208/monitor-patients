import { existsSync } from "node:fs";
import { resolve } from "node:path";
import fastifyStatic from "@fastify/static";
import Fastify, { type FastifyInstance, type FastifyReply } from "fastify";
import { z } from "zod";
import type { AppEnv } from "./config/env.js";
import type { Repositories } from "./db/repositories/index.js";
import { composeDashboardReadModel } from "./domain/dashboardReadModel.js";
import { cadenceSchema, completenessSchema } from "./domain/types.js";
import { issueLiveToken } from "./gemini/liveTokens.js";
import { getCheckInQuestions } from "./questions/questionSets.js";
import { CheckInError, type CheckInService } from "./services/checkInService.js";

export type ServerDeps = {
  env: AppEnv;
  repos: Repositories;
  service: CheckInService;
};

const createBody = z.object({
  cadence: cadenceSchema.optional(),
  patientId: z.string().min(1).optional(),
});

const safetySignalBody = z.object({
  type: z.string().min(1),
  severity: z.enum(["low", "medium", "high", "critical"]),
  label: z.string().min(1),
  evidence: z.string().optional(),
});

const answerBody = z.object({
  questionId: z.string().min(1),
  answerText: z.string().min(1),
  completeness: completenessSchema,
  normalizedValue: z.string().optional(),
  safetySignals: z.array(safetySignalBody).optional(),
});

const transcriptBody = z.object({
  speaker: z.enum(["agent", "patient"]),
  text: z.string().min(1),
  source: z.string().min(1).default("gemini_live"),
  questionId: z.string().min(1).optional(),
  confidence: z.number().optional(),
});

const tokenBody = z.object({ sessionId: z.string().min(1) });

function sendError(reply: FastifyReply, error: unknown): void {
  if (error instanceof CheckInError) {
    reply.code(error.statusCode).send({
      error: { code: error.code, message: error.message, retryable: error.retryable },
    });
    return;
  }
  if (error instanceof z.ZodError) {
    reply.code(400).send({
      error: { code: "INVALID_REQUEST", message: error.issues.map((i) => i.message).join("; ") },
    });
    return;
  }
  reply.code(500).send({
    error: { code: "INTERNAL_ERROR", message: (error as Error).message, retryable: true },
  });
}

export function buildServer(deps: ServerDeps): FastifyInstance {
  const app = Fastify({ logger: false });
  const { env, repos, service } = deps;

  app.addContentTypeParser("application/octet-stream", { parseAs: "buffer" }, (_request, body, done) => {
    done(null, body);
  });

  app.get("/healthz", async () => ({ status: "ok", version: "0.1.0" }));

  app.post("/api/check-ins", async (request, reply) => {
    try {
      const body = createBody.parse(request.body);
      const { session, questions } = service.create(body);
      reply.code(201).send({ sessionId: session.id, status: session.status, questions });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get("/api/check-ins/:id", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      reply.send(service.get(id));
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/voice/gemini-live-token", async (request, reply) => {
    try {
      const { sessionId } = tokenBody.parse(request.body);
      const session = service.get(sessionId); // ensure session exists
      const token = await issueLiveToken(env, {
        cadence: session.cadence,
        questions: getCheckInQuestions(),
      });
      reply.send(token);
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/check-ins/:id/bizcrush-transcription/start", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      reply.send(await service.startPostSessionNotes(id));
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/check-ins/:id/bizcrush-transcription/audio", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = request.body;
      if (!Buffer.isBuffer(body)) {
        throw new CheckInError("INVALID_AUDIO_CHUNK", "Expected application/octet-stream audio body", 400);
      }
      const chunk = new ArrayBuffer(body.byteLength);
      new Uint8Array(chunk).set(body);
      reply.code(202).send(service.sendPostSessionAudio(id, chunk));
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/check-ins/:id/answers", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const body = answerBody.parse(request.body);
      reply.send(service.recordAnswer(id, body));
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/check-ins/:id/transcript-segments", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      service.get(id);
      const body = transcriptBody.parse(request.body);
      const segment = repos.transcripts.append({ sessionId: id, ...body });
      reply.code(201).send({ transcriptSegmentId: segment.id, stored: true });
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.post("/api/check-ins/:id/complete", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const result = await service.complete(id);
      reply.send(result);
    } catch (error) {
      sendError(reply, error);
    }
  });

  app.get("/api/check-ins/:id/dashboard-read-model", async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const view = composeDashboardReadModel(repos, id);
      if (!view) {
        throw new CheckInError("SESSION_NOT_FOUND", `Session not found: ${id}`, 404);
      }
      reply.send(view);
    } catch (error) {
      sendError(reply, error);
    }
  });

  const publicDir = resolve(process.cwd(), "dist/public");
  if (existsSync(publicDir)) {
    app.register(fastifyStatic, { root: publicDir, prefix: "/" });
  } else {
    app.log.warn?.(`Static dir ${publicDir} not found — run "npm run build:web" to build the frontend.`);
  }

  return app;
}
