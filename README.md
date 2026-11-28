# L'Oréal Paris Beauty Concierge

A responsive product-discovery chatbot built with plain HTML, CSS, and JavaScript. The browser sends the conversation to `https://cloudflare-worker-1.jesse-hartman473.workers.dev/`, which calls the OpenAI API using a secret stored on Cloudflare. No API key is included in the frontend. The browser request includes the L'Oréal-only system prompt; the Worker forwards the `messages` array to OpenAI.

## Run locally

1. Install [Wrangler](https://developers.cloudflare.com/workers/wrangler/) if it is not already available:

   ```sh
   npm install --save-dev wrangler
   ```

2. Add your OpenAI key as a local Worker secret in `.dev.vars` (this file is ignored by Git):

   ```text
   OPENAI_API_KEY=your-key
   ```

3. Start the local Worker:

   ```sh
   npx wrangler dev
   ```

   Open the local URL Wrangler prints. The Worker serves the site and handles `/api/chat`.

## Deploy to Cloudflare Workers

1. Authenticate with Cloudflare:

   ```sh
   npx wrangler login
   ```

2. Add the API key as an encrypted Worker secret. Wrangler prompts for the value without adding it to a source file:

   ```sh
   npx wrangler secret put OPENAI_API_KEY
   ```

3. Deploy the site and Worker together:

   ```sh
   npx wrangler deploy
   ```

The Worker uses the secret only on the server and returns a generic error if OpenAI is unavailable. The deployed Worker must allow cross-origin `POST` requests from the site serving this frontend. Do not replace the Worker request with a browser-side OpenAI request or put a key in `script.js`.

For production, consider adding a Cloudflare rate-limiting rule to `/api/chat` and reviewing your OpenAI usage limits. The Worker validates request size and message shape, but rate limiting should be configured at the edge for the account and traffic pattern.
