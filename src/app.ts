import cors from "cors"
import express, { type ErrorRequestHandler } from "express"
import type { AppConfig } from "./config.js"
import {
  AssistantApiError,
  createAssistantReply,
  parseAssistantRequest,
} from "./assistant.js"

export const createApp = (
  config: AppConfig,
  fetcher: typeof fetch = fetch
) => {
  const app = express()

  app.disable("x-powered-by")
  app.use(
    cors({
      origin: config.corsOrigins,
      methods: ["GET", "POST"],
      allowedHeaders: ["Content-Type"],
      optionsSuccessStatus: 204,
    })
  )
  app.use(express.json({ limit: "32kb" }))

  app.get("/health", (_request, response) => {
    response.setHeader("Cache-Control", "no-store")
    response.status(200).json({ status: "ok" })
  })

  app.post("/api/ai-shopping-assistant", async (request, response, next) => {
    if (!config.groqApiKey) {
      response
        .status(503)
        .setHeader("Cache-Control", "no-store")
        .json({ error: "The AI assistant is not configured yet." })
      return
    }

    const assistantRequest = parseAssistantRequest(request.body)
    if (!assistantRequest) {
      response
        .status(400)
        .setHeader("Cache-Control", "no-store")
        .json({ error: "Please provide products and a valid question." })
      return
    }

    try {
      const result = await createAssistantReply(assistantRequest, config, fetcher)
      response
        .status(200)
        .setHeader("Cache-Control", "no-store")
        .json(result)
    } catch (error) {
      next(error)
    }
  })

  app.use((_request, response) => {
    response
      .status(404)
      .setHeader("Cache-Control", "no-store")
      .json({ error: "Not found." })
  })

  const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
    if (error instanceof AssistantApiError) {
      response
        .status(error.status)
        .setHeader("Cache-Control", "no-store")
        .json({ error: error.message })
      return
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "type" in error &&
      error.type === "entity.too.large"
    ) {
      response
        .status(413)
        .setHeader("Cache-Control", "no-store")
        .json({ error: "The request is too large." })
      return
    }

    if (
      typeof error === "object" &&
      error !== null &&
      "type" in error &&
      error.type === "entity.parse.failed"
    ) {
      response
        .status(400)
        .setHeader("Cache-Control", "no-store")
        .json({ error: "Request body must be valid JSON." })
      return
    }

    console.error("Unhandled API request error.", error)
    response
      .status(500)
      .setHeader("Cache-Control", "no-store")
      .json({ error: "An unexpected server error occurred." })
  }
  app.use(errorHandler)

  return app
}
