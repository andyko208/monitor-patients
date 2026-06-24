import { z } from "zod";

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_BASE_URL: z.string().min(1).default("http://localhost:3000"),
  GEMINI_API_KEY: z.string().min(1, "GEMINI_API_KEY is required"),
  GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
  // Live is the committed voice path, so the Live model is required (with a default).
  GEMINI_LIVE_MODEL: z.string().min(1).default("gemini-3.1-flash-live-preview"),
  GEMINI_ENABLE_LIVE_API: z
    .enum(["true", "false"])
    .default("true")
    .transform((value) => value === "true"),
  GEMINI_EPHEMERAL_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  BIZCRUSH_API_KEY: z.string().min(1, "BIZCRUSH_API_KEY is required"),
  BIZCRUSH_BASE_URL: z.url("BIZCRUSH_BASE_URL must be a valid URL"),
  BIZCRUSH_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),
  SESSION_SECRET: z.string().min(1, "SESSION_SECRET is required"),
  DATABASE_URL: z.string().min(1).default("file:./data/dev.sqlite"),
  REDIS_URL: z.string().optional(),
  FIELD_ENCRYPTION_KEY: z.string().optional(),
});

export type AppEnv = ReturnType<typeof loadEnv>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env) {
  const env = rawEnvSchema.parse(source);

  return {
    nodeEnv: env.NODE_ENV,
    server: {
      port: env.PORT,
      baseUrl: env.APP_BASE_URL,
      sessionSecret: env.SESSION_SECRET,
    },
    gemini: {
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL,
      liveModel: env.GEMINI_LIVE_MODEL,
      liveApiEnabled: env.GEMINI_ENABLE_LIVE_API,
      ephemeralTokenTtlSeconds: env.GEMINI_EPHEMERAL_TOKEN_TTL_SECONDS,
    },
    bizcrush: {
      apiKey: env.BIZCRUSH_API_KEY,
      baseUrl: env.BIZCRUSH_BASE_URL,
      timeoutMs: env.BIZCRUSH_TIMEOUT_MS,
    },
    storage: {
      databaseUrl: env.DATABASE_URL,
      redisUrl: env.REDIS_URL,
      fieldEncryptionKey: env.FIELD_ENCRYPTION_KEY,
    },
  };
}
