import { z } from "zod"

const configSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().trim().min(1).default("openai/gpt-oss-20b"),
})

export type AppConfig = {
  port: number
  corsOrigins: string[]
  groqApiKey?: string
  groqModel: string
}

export const loadConfig = (env: NodeJS.ProcessEnv = process.env): AppConfig => {
  const parsed = configSchema.safeParse(env)
  if (!parsed.success) {
    throw new Error(`Invalid API configuration: ${parsed.error.message}`)
  }

  const corsOrigins = parsed.data.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)

  if (corsOrigins.includes("*")) {
    throw new Error("CORS_ORIGIN must list explicit origins; wildcard origins are not allowed.")
  }

  return {
    port: parsed.data.PORT,
    corsOrigins,
    groqApiKey: parsed.data.GROQ_API_KEY,
    groqModel: parsed.data.GROQ_MODEL,
  }
}
