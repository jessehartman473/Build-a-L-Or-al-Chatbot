// Keep the conversation in memory so the assistant can use earlier answers.
const conversation = [];
const WORKER_URL = "https://cloudflare-worker-1.jesse-hartman473.workers.dev/";
const SYSTEM_PROMPT = `You are the L'Oréal Paris Beauty Concierge. Answer only questions about L'Oréal products, beauty routines, and product recommendations. If asked about anything else, briefly say you can help with L'Oréal beauty questions and invite the user to ask one.

Give concise, inclusive recommendations for skincare, makeup, haircare, or fragrance. Ask a brief follow-up when needed to personalize suggestions. Do not invent products, ingredients, prices, availability, shade matches, or results. Product formulas vary by region; encourage users to check local product labels. Never diagnose medical conditions or promise results.`;
const MAX_HISTORY_MESSAGES = 18;

// Find the parts of the page used to send and display chat messages.
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const chatWindow = document.getElementById("chatWindow");
const sendButton = document.getElementById("sendBtn");

// Add a message as text, not HTML, so chat content cannot inject markup.
function addMessage(role, text) {
  const message = document.createElement("article");
  message.className = `message ${role === "user" ? "user-message" : "assistant-message"}`;

  const label = document.createElement("p");
  label.className = "message-label";
  if (role === "user") {
    const previousLatestQuestion = chatWindow.querySelector(".latest-question");
    if (previousLatestQuestion) {
      previousLatestQuestion.classList.remove("latest-question");
      previousLatestQuestion.querySelector(".message-label").textContent = "YOU";
    }

    message.classList.add("latest-question");
    label.textContent = "YOUR LATEST QUESTION";
  } else {
    label.textContent = "YOUR BEAUTY CONCIERGE";
  }

  const bubble = document.createElement("p");
  bubble.className = "message-bubble";
  bubble.textContent = text;

  message.append(label, bubble);
  chatWindow.append(message);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return message;
}

// Show a small animated indicator while the Worker is getting a reply.
function showTypingIndicator() {
  const indicator = document.createElement("article");
  indicator.className = "message assistant-message";
  indicator.setAttribute("aria-label", "The beauty concierge is responding");

  const label = document.createElement("p");
  label.className = "message-label";
  label.textContent = "YOUR BEAUTY CONCIERGE";

  const bubble = document.createElement("div");
  bubble.className = "message-bubble typing-indicator";
  bubble.setAttribute("aria-hidden", "true");
  bubble.innerHTML = "<span></span><span></span><span></span>";

  indicator.append(label, bubble);
  chatWindow.append(indicator);
  chatWindow.scrollTop = chatWindow.scrollHeight;
  return indicator;
}

// Send the recent conversation to the deployed Cloudflare Worker.
async function sendMessage(messageText) {
  const cleanedMessage = messageText.trim();
  if (!cleanedMessage || sendButton.disabled) return;

  addMessage("user", cleanedMessage);
  userInput.value = "";
  userInput.disabled = true;
  sendButton.disabled = true;
  chatWindow.setAttribute("aria-busy", "true");
  const typingIndicator = showTypingIndicator();

  try {
    const response = await fetch(WORKER_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          ...conversation.slice(-MAX_HISTORY_MESSAGES),
          { role: "user", content: cleanedMessage },
        ],
      }),
    });

    const responseText = await response.text();
    let data;
    try {
      data = JSON.parse(responseText);
    } catch {
      throw new Error("The beauty concierge sent an unreadable reply. Please try again.");
    }

    if (!response.ok) {
      throw new Error(data.error || "The beauty concierge is unavailable right now.");
    }

    const reply = data.choices?.[0]?.message?.content;
    if (typeof reply !== "string" || !reply.trim()) {
      throw new Error("I couldn't prepare a reply just now. Please try again.");
    }

    conversation.push(
      { role: "user", content: cleanedMessage },
      { role: "assistant", content: reply },
    );
    if (conversation.length > MAX_HISTORY_MESSAGES) {
      conversation.splice(0, conversation.length - MAX_HISTORY_MESSAGES);
    }
    addMessage("assistant", reply);
  } catch (error) {
    addMessage(
      "assistant",
      error instanceof TypeError
        ? "I couldn't reach the beauty concierge. Please check your connection and try again."
        : error.message,
    );
  } finally {
    typingIndicator.remove();
    chatWindow.removeAttribute("aria-busy");
    userInput.disabled = false;
    sendButton.disabled = false;
    userInput.focus();
  }
}

// Handle both the send button and Enter key through the form.
chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(userInput.value);
});

// Let category cards and suggested questions start a conversation.
document.querySelectorAll("[data-prompt]").forEach((promptButton) => {
  promptButton.addEventListener("click", () => {
    userInput.value = promptButton.dataset.prompt;
    sendMessage(userInput.value);
  });
});
