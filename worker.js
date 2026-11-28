const SYSTEM_MESSAGE = `You are the L'Oréal Paris Beauty Concierge. Answer only questions about L'Oréal products, beauty routines, and product recommendations. If asked about anything else, briefly say you can help with L'Oréal beauty questions and invite the user to ask one.

Give concise, inclusive recommendations for skincare, makeup, haircare, or fragrance. Ask a brief follow-up when needed to personalize suggestions. Do not invent products, ingredients, prices, availability, shade matches, or results. Product formulas vary by region; encourage users to check local product labels. Never diagnose medical conditions or promise results.`;

const jsonHeaders = { "Content-Type": "application/json; charset=utf-8" };

// Return JSON errors consistently without exposing upstream details or credentials.
function jsonError(message, status) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: jsonHeaders,
  });
}

// Only accept a short, well-formed chat history from the same site.
function isValidMessages(messages) {
  return (
    Array.isArray(messages) &&
    messages.length > 0 &&
    messages.length <= 20 &&
    messages.every(
      (message) =>
        message &&
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.trim().length > 0 &&
        message.content.length <= 1200,
    ) &&
    messages[messages.length - 1].role === "user"
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname !== "/api/chat") {
      return env.ASSETS.fetch(request);
    }

    if (request.method !== "POST") {
      return jsonError("Use POST to send a chat message.", 405);
    }

    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) {
      return jsonError("Requests must come from this site.", 403);
    }

    if (!env.OPENAI_API_KEY) {
      return jsonError("The beauty concierge is not configured yet.", 503);
    }

    const contentLength = Number(request.headers.get("Content-Length") || 0);
    if (contentLength > 20_000) {
      return jsonError("This conversation is too long. Please start a new one.", 413);
    }

    let payload;
    try {
      const requestBody = await request.text();
      if (new TextEncoder().encode(requestBody).byteLength > 20_000) {
        return jsonError("This conversation is too long. Please start a new one.", 413);
      }
      payload = JSON.parse(requestBody);
    } catch {
      return jsonError("Please send a valid chat message.", 400);
    }

    const clientMessages = payload?.messages;
    const hasExpectedSystemPrompt =
      Array.isArray(clientMessages) &&
      clientMessages[0]?.role === "system" &&
      clientMessages[0]?.content === SYSTEM_MESSAGE;
    const messagesToValidate = hasExpectedSystemPrompt
      ? clientMessages.slice(1)
      : clientMessages;

    if (!isValidMessages(messagesToValidate)) {
      return jsonError("Please send a valid chat message.", 400);
    }

    const messages = messagesToValidate.map(({ role, content }) => ({ role, content }));

    try {
      const openAIResponse = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + env.OPENAI_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "gpt-4.1",
          messages: [{ role: "system", content: SYSTEM_MESSAGE }, ...messages],
          max_completion_tokens: 700,
        }),
      });

      if (!openAIResponse.ok) {
        console.error("OpenAI chat request failed with status:", openAIResponse.status);
        return jsonError("I couldn't get a reply just now. Please try again in a moment.", 502);
      }

      const data = await openAIResponse.json();
      if (typeof data.choices?.[0]?.message?.content !== "string") {
        console.error("OpenAI chat response did not contain a message.");
        return jsonError("I couldn't prepare a reply just now. Please try again.", 502);
      }

      return new Response(JSON.stringify(data), { headers: jsonHeaders });
    } catch (error) {
      console.error("OpenAI chat request could not be completed:", error);
      return jsonError("The beauty concierge is temporarily unavailable. Please try again.", 502);
    }
  },
};
