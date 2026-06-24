import { GoogleGenAI } from "@google/genai";
import type { AppEnv } from "../config/env.js";

export function createGeminiClient(env: AppEnv): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: env.gemini.apiKey,
  });
}
