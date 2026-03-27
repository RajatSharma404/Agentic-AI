const API_BASE =
  window.location.protocol === "file:" ? "http://localhost:8000" : "";

const chatContainer = document.getElementById("chat-container");
const emptyState = document.getElementById("empty-state");
const inputEl = document.getElementById("message-input");
const sendBtn = document.getElementById("send-btn");
const loadingEl = document.getElementById("loading-indicator");
const newChatBtn = document.getElementById("new-chat-btn");
const conversationListEl = document.getElementById("conversation-list");
const statusDotEl = document.getElementById("status-dot");
const statusTextEl = document.getElementById("status-text");
const modelSelectEl = document.getElementById("model-select");
const navChatBtn = document.getElementById("nav-chat");
const navJobsBtn = document.getElementById("nav-jobs");
const navProfileBtn = document.getElementById("nav-profile");
const chatSection = document.getElementById("chat-container");
const jobsSection = document.getElementById("jobs-container");
const profileSection = document.getElementById("profile-container");
const chatFooter = document.getElementById("chat-footer");

const jobsTbody = document.getElementById("jobs-tbody");
const refreshJobsBtn = document.getElementById("refresh-jobs-btn");
const saveProfileBtn = document.getElementById("save-profile-btn");

let history = [];
let currentConversationId = null;
let activeConversationId = null;
let isLoading = false;
let messageCount = 0;

// Configure marked for GitHub-Flavored Markdown
marked.use({ gfm: true, breaks: true });

// ─── State helpers ───────────────────────────────────────────────────────────

function setLoading(value) {
  isLoading = value;
  sendBtn.disabled = value;
  loadingEl.classList.toggle("hidden", !value);
}

function updateEmptyState() {
  const hasMessages = messageCount > 0;
  emptyState.style.display = hasMessages ? "none" : "flex";
}

function setActiveConversation(id) {
  activeConversationId = id;
  document.querySelectorAll(".conversation-item").forEach((btn) => {
    btn.classList.toggle("active", String(btn.dataset.id) === String(id));
  });
}

// ─── Utilities ───────────────────────────────────────────────────────────────

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderMarkdown(text) {
  try {
    return marked.parse(text);
  } catch {
    return `<p>${escapeHtml(text)}</p>`;
  }
}

function highlightCodeBlocks(container) {
  container.querySelectorAll("pre code").forEach((block) => {
    hljs.highlightElement(block);
  });
}

function autoScroll() {
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

function autoResizeTextarea() {
  inputEl.style.height = "auto";
  inputEl.style.height = Math.min(inputEl.scrollHeight, 180) + "px";
}

// ─── Message rendering ───────────────────────────────────────────────────────

function addMessage(role, text) {
  // Hide empty state on first message
  emptyState.style.display = "none";
  messageCount++;

  const el = document.createElement("div");
  el.className = `message ${role}`;

  const content = document.createElement("div");
  content.className = "message-content";

  if (role === "assistant") {
    content.innerHTML = renderMarkdown(text);
    highlightCodeBlocks(content);
  } else {
    // User messages: plain text (pre-wrap handled by CSS)
    content.textContent = text;
  }

  el.appendChild(content);

  // Copy button for assistant messages
  if (role === "assistant") {
    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copied ✓";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      } catch {
        copyBtn.textContent = "Failed";
      }
    });
    el.appendChild(copyBtn);
  }

  chatContainer.appendChild(el);
  autoScroll();
  return el;
}

function addToolStep(step) {
  const icons = {
    search_web: "🔍",
    run_code: "🐍",
    read_file: "📄",
    write_file: "✏️",
    list_files: "📁",
    get_system_info: "💻",
  };
  const icon = icons[step.tool] || "🔧";

  const card = document.createElement("details");
  card.className = "tool-step";

  const summary = document.createElement("summary");
  summary.innerHTML = `<span class="tool-icon">${icon}</span> <span class="tool-name">${escapeHtml(step.tool)}</span>`;

  const body = document.createElement("div");
  body.className = "tool-body";

  const inputSection = document.createElement("div");
  inputSection.className = "tool-section";
  inputSection.innerHTML = `<span class="tool-label">Input</span><pre>${escapeHtml(step.input)}</pre>`;

  const resultSection = document.createElement("div");
  resultSection.className = "tool-section";
  resultSection.innerHTML = `<span class="tool-label">Result</span><pre>${escapeHtml(step.result)}</pre>`;

  body.appendChild(inputSection);
  body.appendChild(resultSection);
  card.appendChild(summary);
  card.appendChild(body);
  chatContainer.appendChild(card);
  autoScroll();
}

// ─── Animated assistant response ─────────────────────────────────────────────

async function animateAssistantMessage(targetEl, fullText) {
  const contentEl = targetEl.querySelector(".message-content");
  const speed = 6;
  let rendered = "";

  for (let i = 0; i < fullText.length; i += 1) {
    rendered += fullText[i];
    // Re-render markdown every 5 chars to avoid excessive DOM thrash
    if (i % 5 === 0 || i === fullText.length - 1) {
      contentEl.innerHTML = renderMarkdown(rendered);
    }
    if (i % 3 === 0) {
      await new Promise((resolve) => setTimeout(resolve, speed));
      autoScroll();
    }
  }

  // Final render with full markdown + syntax highlighting
  contentEl.innerHTML = renderMarkdown(fullText);
  highlightCodeBlocks(contentEl);
  autoScroll();
}

// ─── Chat management ─────────────────────────────────────────────────────────

function clearChat() {
  history = [];
  currentConversationId = null;
  messageCount = 0;
  // Remove all message and tool-step elements, keep the empty state div
  chatContainer
    .querySelectorAll(".message, .tool-step")
    .forEach((el) => el.remove());
  setActiveConversation(null);
  updateEmptyState();
}

function getConversationTitle(messages) {
  const firstUser = messages.find((m) => m.role === "user");
  if (!firstUser) return "Untitled Chat";
  return firstUser.content.slice(0, 42) || "Untitled Chat";
}

// ─── API: conversations ───────────────────────────────────────────────────────

async function saveConversation() {
  try {
    if (!history.length) return;
    const payload = {
      title: getConversationTitle(history),
      messages: history,
    };

    if (currentConversationId) {
      await fetch(`${API_BASE}/conversations/${currentConversationId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      const res = await fetch(`${API_BASE}/conversations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      currentConversationId = data.id;
      activeConversationId = data.id;
    }

    await loadConversations();
    setActiveConversation(currentConversationId);
  } catch (err) {
    console.error("Save conversation failed", err);
  }
}

async function deleteConversation(id, event) {
  event.stopPropagation();
  if (!confirm("Delete this conversation?")) return;
  try {
    await fetch(`${API_BASE}/conversations/${id}`, { method: "DELETE" });
    if (currentConversationId === id) {
      clearChat();
    }
    await loadConversations();
  } catch (err) {
    console.error("Delete conversation failed", err);
  }
}

async function loadConversations() {
  try {
    const res = await fetch(`${API_BASE}/conversations`);
    const data = await res.json();

    conversationListEl.innerHTML = "";
    for (const item of data) {
      const wrapper = document.createElement("div");
      wrapper.className = "conversation-item-wrap";

      const btn = document.createElement("button");
      btn.className = "conversation-item";
      btn.dataset.id = item.id;
      if (String(item.id) === String(activeConversationId)) {
        btn.classList.add("active");
      }
      btn.textContent = item.title;
      btn.addEventListener("click", () => loadConversation(item.id));

      const delBtn = document.createElement("button");
      delBtn.className = "conversation-delete";
      delBtn.innerHTML = "&#215;";
      delBtn.title = "Delete conversation";
      delBtn.addEventListener("click", (e) => deleteConversation(item.id, e));

      wrapper.appendChild(btn);
      wrapper.appendChild(delBtn);
      conversationListEl.appendChild(wrapper);
    }
  } catch {
    conversationListEl.innerHTML = "";
  }
}

async function loadConversation(id) {
  try {
    const res = await fetch(`${API_BASE}/conversations/${id}`);
    if (!res.ok) return;
    const data = await res.json();

    clearChat();
    currentConversationId = id;
    history = data.messages || [];

    for (const msg of history) {
      addMessage(msg.role, msg.content);
    }

    setActiveConversation(id);
    updateEmptyState();
  } catch (err) {
    console.error("Load conversation failed", err);
  }
}

// ─── API: health & models ─────────────────────────────────────────────────────

async function loadHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    const data = await res.json();
    const connected = data.ollama === "connected";
    statusDotEl.classList.toggle("bad", !connected);
    statusTextEl.textContent = connected ? "Local" : "Disconnected";
  } catch {
    statusDotEl.classList.add("bad");
    statusTextEl.textContent = "Disconnected";
  }
}

async function loadModels() {
  try {
    const res = await fetch(`${API_BASE}/models`);
    const data = await res.json();

    modelSelectEl.innerHTML = "";
    const models = Array.isArray(data.models) ? data.models : [];

    if (!models.length) {
      const option = document.createElement("option");
      option.textContent = "No local models";
      modelSelectEl.appendChild(option);
      return;
    }

    for (const model of models) {
      const option = document.createElement("option");
      option.value = model.name;
      option.textContent = model.name;
      if (model.name === "qwen2.5-coder:7b") {
        option.selected = true;
      }
      modelSelectEl.appendChild(option);
    }
  } catch {
    modelSelectEl.innerHTML = "";
    const option = document.createElement("option");
    option.textContent = "Models unavailable";
    modelSelectEl.appendChild(option);
  }
}

// ─── Send message ─────────────────────────────────────────────────────────────

async function sendMessage() {
  const text = inputEl.value.trim();
  if (!text || isLoading) return;

  inputEl.value = "";
  inputEl.style.height = "auto";
  addMessage("user", text);
  history.push({ role: "user", content: text });
  setLoading(true);

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: text,
        history,
        model: modelSelectEl.value,
      }),
    });

    if (!res.ok) {
      const fallback = `Request failed with status ${res.status}`;
      addMessage("assistant", fallback);
      history.push({ role: "assistant", content: fallback });
      return;
    }

    const data = await res.json();
    const steps = Array.isArray(data.steps) ? data.steps : [];

    // Render tool step cards before the final answer
    for (const step of steps) {
      addToolStep(step);
    }

    const assistantEl = addMessage("assistant", "");
    await animateAssistantMessage(assistantEl, data.answer || "No response.");
    history.push({ role: "assistant", content: data.answer || "No response." });

    await saveConversation();
  } catch (err) {
    const errorText = `Error: ${err.message || "Failed to reach backend"}`;
    addMessage("assistant", errorText);
    history.push({ role: "assistant", content: errorText });
  } finally {
    setLoading(false);
    autoScroll();
  }
}

// Fill example prompt from chips
function fillExample(text) {
  inputEl.value = text;
  inputEl.focus();
  autoResizeTextarea();
}

// ─── Event listeners ──────────────────────────────────────────────────────────

sendBtn.addEventListener("click", sendMessage);
newChatBtn.addEventListener("click", clearChat);

inputEl.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

inputEl.addEventListener("input", autoResizeTextarea);

// ─── UI Navigation ─────────────────────────────────────────────────────────────

function switchView(view) {
  [chatSection, jobsSection, profileSection].forEach(el => el.classList.add("hidden"));
  [navChatBtn, navJobsBtn, navProfileBtn].forEach(el => el.classList.remove("active"));
  
  if (view === "chat") {
    chatSection.classList.remove("hidden");
    navChatBtn.classList.add("active");
    chatFooter.style.display = "block";
    autoScroll();
  } else if (view === "jobs") {
    jobsSection.classList.remove("hidden");
    navJobsBtn.classList.add("active");
    chatFooter.style.display = "none";
    loadJobs();
  } else if (view === "profile") {
    profileSection.classList.remove("hidden");
    navProfileBtn.classList.add("active");
    chatFooter.style.display = "none";
    loadProfile();
  }
}

navChatBtn.addEventListener("click", () => switchView("chat"));
navJobsBtn.addEventListener("click", () => switchView("jobs"));
navProfileBtn.addEventListener("click", () => switchView("profile"));

// ─── Jobs API ─────────────────────────────────────────────────────────────────

async function loadJobs() {
  try {
    const res = await fetch(`${API_BASE}/jobs`);
    const jobs = await res.json();
    jobsTbody.innerHTML = "";
    
    if (jobs.length === 0) {
      jobsTbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: var(--muted)">No jobs found in your tracker yet. Ask the AI agent to find some!</td></tr>`;
      return;
    }
    
    for (const job of jobs) {
      const tr = document.createElement("tr");
      
      const link = job.source_url ? `<a href="${escapeHtml(job.source_url)}" target="_blank" style="color: #a78bfa;">Link ↗</a>` : '-';
      
      tr.innerHTML = `
        <td>${escapeHtml(job.company)}</td>
        <td>
          <div style="font-weight: 500">${escapeHtml(job.title)}</div>
          <div style="font-size: 12px; color: var(--muted)">${escapeHtml(job.location || 'Remote')}</div>
        </td>
        <td><span class="status-badge">${escapeHtml(job.status)}</span></td>
        <td>${link}</td>
      `;
      jobsTbody.appendChild(tr);
    }
  } catch (err) {
    console.error("Failed to load jobs", err);
  }
}

refreshJobsBtn.addEventListener("click", loadJobs);

// ─── Profile API ──────────────────────────────────────────────────────────────

async function loadProfile() {
  try {
    const res = await fetch(`${API_BASE}/profile`);
    const profile = await res.json();
    
    document.getElementById("prof-name").value = profile.name || "";
    document.getElementById("prof-email").value = profile.email || "";
    document.getElementById("prof-headline").value = profile.headline || "";
    document.getElementById("prof-roles").value = Array.isArray(profile.desired_roles) ? profile.desired_roles.join(", ") : "";
    document.getElementById("prof-locations").value = Array.isArray(profile.desired_locations) ? profile.desired_locations.join(", ") : "";
  } catch (err) {
    console.error("Failed to load profile", err);
  }
}

async function saveProfile() {
  saveProfileBtn.textContent = "Saving...";
  saveProfileBtn.disabled = true;
  
  const payload = {
    name: document.getElementById("prof-name").value,
    email: document.getElementById("prof-email").value,
    headline: document.getElementById("prof-headline").value,
    desired_roles: document.getElementById("prof-roles").value.split(",").map(r => r.trim()).filter(Boolean),
    desired_locations: document.getElementById("prof-locations").value.split(",").map(r => r.trim()).filter(Boolean)
  };
  
  try {
    await fetch(`${API_BASE}/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    saveProfileBtn.textContent = "Saved ✓";
    setTimeout(() => { saveProfileBtn.textContent = "💾 Save Changes"; }, 2000);
  } catch (err) {
    saveProfileBtn.textContent = "Error";
    console.error("Failed to save profile", err);
  } finally {
    saveProfileBtn.disabled = false;
  }
}

saveProfileBtn.addEventListener("click", saveProfile);

// ─── Init ─────────────────────────────────────────────────────────────────────

(async function init() {
  updateEmptyState();
  await Promise.all([loadHealth(), loadModels(), loadConversations()]);
})();
