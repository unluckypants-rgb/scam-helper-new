// ── API config ──────────────────────────────────────────────────────────────
const API_URL  = "http://35.170.74.185:8000";   // direct EC2 (switch to Azure later)
// const API_URL = "https://your-azure-url.com"; // Peter's backend (uncomment when ready)
const ENDPOINT = "/predict";
const TIMEOUT_MS = 10000; // 10 seconds

// ── DOM refs ────────────────────────────────────────────────────────────────
const messagesEl = document.getElementById("messages");
const inputEl    = document.getElementById("userInput");
const sendBtn    = document.getElementById("sendBtn");

// ── Boot greeting ───────────────────────────────────────────────────────────
appendBotMessage("Hi! I'm Scam Helper. Paste a suspicious message, email, or URL below and I'll tell you if it looks like a phishing attempt.");

// ── Auto-resize textarea ────────────────────────────────────────────────────
inputEl.addEventListener("input", () => {
  inputEl.style.height = "auto";
  inputEl.style.height = Math.min(inputEl.scrollHeight, 140) + "px";
});

// ── Send on Enter (Shift+Enter = new line) ──────────────────────────────────
inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSend();
  }
});

sendBtn.addEventListener("click", handleSend);

// ── Main send handler ───────────────────────────────────────────────────────
async function handleSend() {
  const text = inputEl.value.trim();
  if (!text) return;

  // Show user message
  appendUserMessage(text);

  // Clear input
  inputEl.value = "";
  inputEl.style.height = "auto";
  sendBtn.disabled = true;

  // Show typing indicator
  const typingRow = appendTypingIndicator();

  try {
    const result = await fetchWithTimeout(
      `${API_URL}${ENDPOINT}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      },
      TIMEOUT_MS
    );

    typingRow.remove();

    // ── Handle HTTP errors ──
    if (!result.ok) {
      handleHttpError(result.status);
      return;
    }

    const data = await result.json();
    const prediction = data.prediction; // "Phishing" or "Not Phishing"

    if (prediction === "Phishing") {
      appendResultMessage("phishing",
        "Warning: Phishing detected",
        "This message shows signs of a phishing attempt. Do not click any links or provide personal information."
      );
    } else if (prediction === "Not Phishing") {
      appendResultMessage("safe",
        "Looks safe",
        "This message does not appear to be a phishing attempt. Still, stay cautious with unexpected messages."
      );
    } else {
      // Unexpected response shape
      appendErrorMessage("Unexpected response from server. Please try again.");
    }

  } catch (err) {
    typingRow.remove();
    handleFetchError(err);
  } finally {
    sendBtn.disabled = false;
    inputEl.focus();
  }
}

// ── Error handlers ──────────────────────────────────────────────────────────

function handleHttpError(status) {
  const errors = {
    404: "Endpoint not found (404). The server is reachable but the path is wrong.",
    422: "Invalid request format (422). The server rejected the input.",
    500: "Server error (500). Something went wrong on the server — try again later.",
  };
  const msg = errors[status] || `Unexpected server response (HTTP ${status}). Please try again.`;
  appendErrorMessage(msg);
}

function handleFetchError(err) {
  const msg = err.message || "";

  if (err.name === "AbortError" || msg.includes("timeout")) {
    appendErrorMessage("Request timed out. The server took too long to respond — try again.");
    return;
  }

  if (msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("networkerror")) {
    // Could be CORS or server down — check both
    appendErrorMessage(
      "Could not reach the server. This may be a CORS issue (the API may not allow browser requests) " +
      "or the server is offline. Check the EC2 instance or ask Alice to enable CORS."
    );
    return;
  }

  if (msg.toLowerCase().includes("mixed content")) {
    appendErrorMessage("Mixed content error. The API is HTTP but the page is served over HTTPS. The browser is blocking the request.");
    return;
  }

  // Fallback
  appendErrorMessage(`Something went wrong: ${msg || "unknown error"}. Please try again.`);
}

// ── fetch with timeout ──────────────────────────────────────────────────────
function fetchWithTimeout(url, options, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return fetch(url, { ...options, signal: controller.signal })
    .finally(() => clearTimeout(timer));
}

// ── DOM helpers ─────────────────────────────────────────────────────────────

function appendBotMessage(text) {
  const row = makeBotRow();
  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  bubble.textContent = text;
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  scrollBottom();
  return row;
}

function appendUserMessage(text) {
  const row = document.createElement("div");
  row.className = "msg-row user";
  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  bubble.textContent = text;
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  scrollBottom();
}

function appendResultMessage(type, label, detail) {
  const row = makeBotRow();
  const bubble = document.createElement("div");
  bubble.className = `msg-bubble result-${type}`;
  const labelEl = document.createElement("div");
  labelEl.className = "result-label";
  labelEl.textContent = label;
  const detailEl = document.createElement("div");
  detailEl.textContent = detail;
  bubble.appendChild(labelEl);
  bubble.appendChild(detailEl);
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  scrollBottom();
}

function appendErrorMessage(text) {
  const row = makeBotRow();
  const bubble = document.createElement("div");
  bubble.className = "msg-bubble result-error";
  const labelEl = document.createElement("div");
  labelEl.className = "result-label";
  labelEl.textContent = "Error";
  const detailEl = document.createElement("div");
  detailEl.textContent = text;
  bubble.appendChild(labelEl);
  bubble.appendChild(detailEl);
  row.appendChild(bubble);
  messagesEl.appendChild(row);
  scrollBottom();
}

function appendTypingIndicator() {
  const row = makeBotRow();
  const indicator = document.createElement("div");
  indicator.className = "typing-indicator";
  indicator.innerHTML = "<span></span><span></span><span></span>";
  row.appendChild(indicator);
  messagesEl.appendChild(row);
  scrollBottom();
  return row;
}

function makeBotRow() {
  const row = document.createElement("div");
  row.className = "msg-row bot";
  const avatar = document.createElement("div");
  avatar.className = "msg-avatar";
  avatar.textContent = "SH";
  row.appendChild(avatar);
  return row;
}

function scrollBottom() {
  messagesEl.scrollTop = messagesEl.scrollHeight;
}
