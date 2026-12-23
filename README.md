# AI Assistant API

Standalone Express API for the learning-page shopping assistant. The browser sends the recent conversation and product summaries; this service keeps the Groq API key server-side and returns a reply with product IDs selected from the supplied catalog context.

## Local setup

1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env` and set `GROQ_API_KEY`.
3. Install packages and start the development server:

   ```sh
   npm install
   npm run dev
   ```

The API listens on port `3001` by default. `GET /health` returns `{ "status": "ok" }`.

## Configuration

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `PORT` | No | `3001` | HTTP port |
| `CORS_ORIGIN` | No | `http://localhost:5173` | Comma-separated explicit browser origins allowed to call the API |
| `GROQ_API_KEY` | For assistant replies | — | Secret Groq API key; configure only on the API server |
| `GROQ_MODEL` | No | `openai/gpt-oss-20b` | Groq model name |

Do not use a wildcard CORS origin or expose `GROQ_API_KEY` in frontend environment variables. Set `CORS_ORIGIN` to the deployed learning-page origin before deployment.

## Assistant endpoint

`POST /api/ai-shopping-assistant`

Request body:

```json
{
  "products": [
    {
      "id": "p-1",
      "name": "Canvas bag",
      "description": "A durable bag",
      "category": "Bags",
      "price": 100,
      "originalPrice": 120,
      "discountPercentage": 10,
      "availableQuantity": 3
    }
  ],
  "messages": [{ "role": "user", "content": "Find a bag" }]
}
```

Successful responses contain `reply`, `isCatalogRelated`, and `recommendedProductIds`. The API accepts up to 24 products, uses at most the last 8 messages, limits request bodies to 32 KB, and only returns recommendation IDs present in the submitted product list.

## Commands

- `npm run dev` — run with reload
- `npm test` — run API tests
- `npm run build` — compile TypeScript
- `npm start` — run the compiled server
