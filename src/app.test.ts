import assert from "node:assert/strict"
import { after, before, describe, it } from "node:test"
import request from "supertest"
import { createApp } from "./app.js"
import { parseAssistantRequest } from "./assistant.js"
import type { AppConfig } from "./config.js"

const config: AppConfig = {
  port: 3001,
  corsOrigins: ["http://localhost:5173"],
  groqApiKey: "test-key",
  groqModel: "test-model",
}

const product = {
  id: "p-1",
  name: "Canvas bag",
  description: "A durable bag",
  category: "Bags",
  price: 100,
  originalPrice: 120,
  discountPercentage: 10,
  availableQuantity: 3,
}

const message = { role: "user", content: "Find a bag" }

const providerResponse = (content: string) =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  )

describe("assistant API", () => {
  const originalError = console.error

  before(() => {
    console.error = () => undefined
  })

  after(() => {
    console.error = originalError
  })

  it("accepts only the last eight valid messages and requires the latest to be from the user", () => {
    const history = Array.from({ length: 8 }, (_, index) => ({
      role: "assistant",
      content: `Earlier response ${index}`,
    }))
    const parsed = parseAssistantRequest({
      products: [product],
      messages: [...history, message],
    })

    assert.equal(parsed?.messages.length, 8)
    assert.equal(parsed?.messages[0].content, "Earlier response 1")
    assert.equal(
      parseAssistantRequest({
        products: [product],
        messages: [message, { role: "assistant", content: "Not latest user" }],
      }),
      null
    )
  })

  it("serves a health check and reports malformed JSON with a client error", async () => {
    const app = createApp(config)
    const health = await request(app).get("/health")
    const malformedRequest = await request(app)
      .post("/api/ai-shopping-assistant")
      .set("Content-Type", "application/json")
      .send('{"products":')

    assert.equal(health.status, 200)
    assert.deepEqual(health.body, { status: "ok" })
    assert.equal(malformedRequest.status, 400)
    assert.equal(malformedRequest.body.error, "Request body must be valid JSON.")
  })

  it("rejects oversized product lists and invalid product data", () => {
    assert.equal(
      parseAssistantRequest({
        products: Array.from({ length: 25 }, () => product),
        messages: [message],
      }),
      null
    )
    assert.equal(
      parseAssistantRequest({
        products: [{ ...product, price: Number.NaN }],
        messages: [message],
      }),
      null
    )
  })

  it("filters recommendations to supplied products and limits them to three", async () => {
    const app = createApp(config, async () =>
      providerResponse(
        JSON.stringify({
          isCatalogRelated: true,
          reply: "Here is an option.",
          recommendedProductIds: ["p-1", "unknown", "p-1", "p-2", "p-3", "p-4"],
        })
      )
    )

    const response = await request(app)
      .post("/api/ai-shopping-assistant")
      .send({ products: [product], messages: [message] })

    assert.equal(response.status, 200)
    assert.deepEqual(response.body.recommendedProductIds, ["p-1", "p-1"])
    assert.equal(response.body.reply, "Here is an option.")
    assert.equal(response.headers["cache-control"], "no-store")
  })

  it("returns a service-unavailable error when the provider key is missing", async () => {
    const app = createApp({ ...config, groqApiKey: undefined })

    const response = await request(app)
      .post("/api/ai-shopping-assistant")
      .send({ products: [product], messages: [message] })

    assert.equal(response.status, 503)
    assert.equal(response.body.error, "The AI assistant is not configured yet.")
  })

  it("maps provider rate limits to a retryable service-unavailable response", async () => {
    const app = createApp(
      config,
      async () => new Response("rate limited", { status: 429 })
    )
    const response = await request(app)
      .post("/api/ai-shopping-assistant")
      .send({ products: [product], messages: [message] })

    assert.equal(response.status, 503)
    assert.match(response.body.error, /rate-limiting/)
  })
})
