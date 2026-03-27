/* ═══════════════════════════════════════════════════════════
   RETRO BRUTALIST JOB HUNT AI — app.js
   Wires the Windows 95 UI to the FastAPI backend
   ═══════════════════════════════════════════════════════════ */

const API_BASE = window.location.protocol === "file:" ? "http://localhost:8000" : "";

// ─── DOM refs ───────────────────────────────────────────────
const chatArea        = document.getElementById("chat-container");
const emptyState      = document.getElementById("empty-state");
const inputEl         = document.getElementById("message-input");
const sendBtn         = document.getElementById("send-btn");
const loadingEl       = document.getElementById("loading-indicator");
const progressFill    = document.getElementById("progress-fill");
const newChatBtn      = document.getElementById("new-chat-btn");
const convListEl      = document.getElementById("conversation-list");
const statusDot       = document.getElementById("status-dot");
const statusText      = document.getElementById("status-text");
const modelSelect     = document.getElementById("model-select");
const startBtn        = document.getElementById("start-btn");
const startMenu       = document.getElementById("start-menu");
const clockEl         = document.getElementById("clock");
const toast           = document.getElementById("toast");
const toastIcon       = document.getElementById("toast-icon");
const toastMsg        = document.getElementById("toast-msg");
const statusOverlay   = document.getElementById("status-overlay");
const statusOvContent = document.getElementById("status-overlay-content");
const jobsTbody       = document.getElementById("jobs-tbody");
const saveProfileBtn  = document.getElementById("save-profile-btn");

// ─── State ──────────────────────────────────────────────────
let history = [];
let currentConversationId = null;
let activeConversationId  = null;
let isLoading = false;
let messageCount = 0;
let toastTimer = null;

// Configure marked
marked.use({ gfm: true, breaks: true });

// ═══════════════════════════════════════════
// CLOCK
// ═══════════════════════════════════════════
function updateClock() {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, "0");
  const m = String(now.getMinutes()).padStart(2, "0");
  clockEl.textContent = `${h}:${m}`;
}
updateClock();
setInterval(updateClock, 15000);

// ═══════════════════════════════════════════
// START MENU
// ═══════════════════════════════════════════
startBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  startMenu.classList.toggle("hidden");
});

document.addEventListener("click", () => startMenu.classList.add("hidden"));

// ═══════════════════════════════════════════
// VIEW SWITCHING
// ═══════════════════════════════════════════
function switchView(view) {
  ["chat", "jobs", "profile"].forEach(v => {
    document.getElementById(`view-${v}`)?.classList.add("hidden");
    document.getElementById(`tab-${v}`)?.classList.remove("active");
  });

  document.getElementById(`view-${view}`)?.classList.remove("hidden");
  document.getElementById(`tab-${view}`)?.classList.add("active");

  const footer = document.getElementById("chat-footer");

  if (view === "chat") {
    chatArea.closest(".window")?.classList.add("active-view");
    document.querySelector(".workspace")?.classList.remove("hidden");
  } else if (view === "jobs") {
    loadJobs();
  } else if (view === "profile") {
    loadProfile();
  }

  startMenu.classList.add("hidden");
}

// Taskbar tab wiring
["chat", "jobs", "profile"].forEach(v => {
  document.getElementById(`tab-${v}`)?.addEventListener("click", () => switchView(v));
});

// ═══════════════════════════════════════════
// TOAST NOTIFICATION
// ═══════════════════════════════════════════
function showToast(icon, msg, duration = 3000) {
  toastIcon.textContent = icon;
  toastMsg.textContent = msg;
  toast.classList.remove("hidden");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), duration);
}

// ═══════════════════════════════════════════
// STATUS OVERLAY ANIMATION
// ═══════════════════════════════════════════
const STATUS_OVERLAYS = {
  posted:    { cls: "overlay-posted",   html: "📋 JOB SAVED!<br><small>Added to your tracker</small>",      duration: 2000 },
  applied:   { cls: "overlay-applied",  html: "📬 APPLICATION SENT!<br><small>Uploading to server...</small>", duration: 2200 },
  selected:  { cls: "overlay-selected", html: "🎉 OFFER RECEIVED!<br><small>CONGRATULATIONS!</small>",         duration: 3000 },
  rejected:  { cls: "overlay-rejected", html: "❌ REJECTED<br><small>Don't give up — next one!</small>",       duration: 2000 },
  interview: { cls: "overlay-posted",   html: "📅 INTERVIEW SCHEDULED<br><small>Go get 'em!</small>",          duration: 2000 },
};

function triggerStatusAnimation(type) {
  const cfg = STATUS_OVERLAYS[type];
  if (!cfg) return;

  statusOvContent.className = cfg.cls;
  statusOvContent.innerHTML = cfg.html;
  statusOverlay.classList.remove("hidden");

  setTimeout(() => statusOverlay.classList.add("hidden"), cfg.duration + 200);
  showToast(cfg.html.substring(0, 2), type.toUpperCase() + " status updated!");
}

// ═══════════════════════════════════════════
// LOADING STATE
// ═══════════════════════════════════════════
function setLoading(val) {
  isLoading = val;
  sendBtn.disabled = val;
  loadingEl.classList.toggle("hidden", !val);
}

// ═══════════════════════════════════════════
// MESSAGE RENDERING
// ═══════════════════════════════════════════
function escapeHtml(v) {
  return String(v)
    .replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}

function renderMarkdown(text) {
  try { return marked.parse(text); }
  catch { return `<p>${escapeHtml(text)}</p>`; }
}

function autoScroll() { chatArea.scrollTop = chatArea.scrollHeight; }

function addMessage(role, text) {
  emptyState.style.display = "none";
  messageCount++;

  const msgEl = document.createElement("div");
  msgEl.className = `message ${role}`;

  const prefix = document.createElement("div");
  prefix.className = "msg-prefix";
  prefix.textContent = role === "user" ? "YOU >" : "AGENT.EXE >";

  const bubble = document.createElement("div");
  bubble.className = "bubble";

  if (role === "assistant") {
    bubble.innerHTML = renderMarkdown(text);
    // Copy button
    const copyBtn = document.createElement("button");
    copyBtn.className = "copy-btn";
    copyBtn.textContent = "COPY";
    copyBtn.onclick = async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "OK ✓";
        setTimeout(() => { copyBtn.textContent = "COPY"; }, 1500);
      } catch { copyBtn.textContent = "FAIL"; }
    };
    bubble.appendChild(copyBtn);
  } else {
    bubble.textContent = text;
  }

  msgEl.appendChild(prefix);
  msgEl.appendChild(bubble);
  chatArea.appendChild(msgEl);
  autoScroll();
  return msgEl;
}

function addToolStep(step) {
  const icons = {
    search_web: "🔍", run_code: "🐍", read_file: "📄",
    write_file: "✏️", list_files: "📁", get_system_info: "💻",
    get_profile: "👤", save_job: "💾",
  };
  const icon = icons[step.tool] || "⚙️";

  const card = document.createElement("details");
  card.className = "tool-step";

  const summary = document.createElement("summary");
  summary.innerHTML = `${icon} TOOL: ${escapeHtml(step.tool)}&nbsp;&nbsp;▼`;
  card.appendChild(summary);

  const body = document.createElement("div");
  body.className = "tool-body";
  body.innerHTML = `
    <span class="tool-label">INPUT:</span>
    <pre>${escapeHtml(step.input)}</pre>
    <span class="tool-label">RESULT:</span>
    <pre>${escapeHtml(step.result)}</pre>
  `;
  card.appendChild(body);
  chatArea.appendChild(card);

  // Trigger "posted" animation when a job is saved
  if (step.tool === "save_job" && step.result.startsWith("Success")) {
    triggerStatusAnimation("posted");
  }

  autoScroll();
}

// Animated typing effect for assistant
async function animateAssistantMessage(el, fullText) {
  const bubble = el.querySelector(".bubble");
  let rendered = "";
  for (let i = 0; i < fullText.length; i++) {
    rendered += fullText[i];
    if (i % 6 === 0 || i === fullText.length - 1) {
      bubble.innerHTML = renderMarkdown(rendered);
    }
    if (i % 4 === 0) {
      await new Promise(r => setTimeout(r, 7));
      autoScroll();
    }
  }
  bubble.innerHTML = renderMarkdown(fullText);
  autoScroll();
}

// ═══════════════════════════════════════════
// CHAT MANAGEMENT
// ═══════════════════════════════════════════
function clearChat() {
  history = [];
  currentConversationId = null;
  messageCount = 0;
  chatArea.querySelectorAll(".message, .tool-step").forEach(el => el.remove());
  emptyState.style.display = "flex";
  setActiveConversation(null);
  switchView("chat");
}

function setActiveConversation(id) {
  activeConversationId = id;
  document.querySelectorAll(".conversation-item").forEach(btn => {
    btn.classList.toggle("active", String(btn.dataset.id) === String(id));
  });
}

function getConversationTitle(messages) {
  const first = messages.find(m => m.role === "user");
  if (!first) return "Untitled";
  return first.content.slice(0, 36) || "Untitled";
}

// ═══════════════════════════════════════════
// API — CONVERSATIONS
// ═══════════════════════════════════════════
async function saveConversation() {
  try {
    if (!history.length) return;
    const payload = { title: getConversationTitle(history), messages: history };
    if (currentConversationId) {
      await fetch(`${API_BASE}/conversations/${currentConversationId}`, {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } else {
      const res = await fetch(`${API_BASE}/conversations`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      currentConversationId = data.id;
      activeConversationId  = data.id;
    }
    await loadConversations();
    setActiveConversation(currentConversationId);
  } catch (err) { console.error("Save failed", err); }
}

async function deleteConversation(id, event) {
  event.stopPropagation();
  if (!confirm("Delete this session?")) return;
  await fetch(`${API_BASE}/conversations/${id}`, { method: "DELETE" });
  if (currentConversationId === id) clearChat();
  await loadConversations();
}

async function loadConversations() {
  try {
    const res  = await fetch(`${API_BASE}/conversations`);
    const data = await res.json();
    convListEl.innerHTML = "";

    for (const item of data) {
      const wrap = document.createElement("div");
      wrap.className = "conversation-item-wrap";

      const btn = document.createElement("button");
      btn.className = "conversation-item";
      btn.dataset.id = item.id;
      if (String(item.id) === String(activeConversationId)) btn.classList.add("active");
      btn.textContent = item.title;
      btn.onclick = () => loadConversation(item.id);

      const del = document.createElement("button");
      del.className = "conversation-delete";
      del.innerHTML = "✕";
      del.title = "Delete";
      del.onclick = e => deleteConversation(item.id, e);

      wrap.appendChild(btn);
      wrap.appendChild(del);
      convListEl.appendChild(wrap);
    }
  } catch { convListEl.innerHTML = ""; }
}

async function loadConversation(id) {
  try {
    const res  = await fetch(`${API_BASE}/conversations/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    clearChat();
    currentConversationId = id;
    history = data.messages || [];
    for (const msg of history) addMessage(msg.role, msg.content);
    setActiveConversation(id);
    emptyState.style.display = "none";
  } catch (err) { console.error("Load failed", err); }
}

// ═══════════════════════════════════════════
// API — HEALTH & MODELS
// ═══════════════════════════════════════════
async function loadHealth() {
  try {
    const res  = await fetch(`${API_BASE}/health`);
    const data = await res.json();
    const ok   = data.ollama === "connected";
    statusDot.classList.toggle("bad", !ok);
    statusText.textContent = ok ? "LOCAL" : "OFFLINE";
  } catch {
    statusDot.classList.add("bad");
    statusText.textContent = "OFFLINE";
  }
}

async function loadModels() {
  try {
    const res    = await fetch(`${API_BASE}/models`);
    const data   = await res.json();
    const models = Array.isArray(data.models) ? data.models : [];
    modelSelect.innerHTML = "";
    if (!models.length) {
      const opt = document.createElement("option");
      opt.textContent = "No local models";
      modelSelect.appendChild(opt);
      return;
    }
    for (const m of models) {
      const opt = document.createElement("option");
      opt.value = m.name;
      opt.textContent = m.name;
      if (m.name === "qwen2.5-coder:7b") opt.selected = true;
      modelSelect.appendChild(opt);
    }
  } catch {
    modelSelect.innerHTML = "<option>Unavailable</option>";
  }
}

// ═══════════════════════════════════════════
// SEND MESSAGE
// ═══════════════════════════════════════════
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
      body: JSON.stringify({ message: text, history, model: modelSelect.value }),
    });

    if (!res.ok) {
      const err = `ERROR ${res.status}: Request failed`;
      addMessage("assistant", err);
      history.push({ role: "assistant", content: err });
      showToast("⚠️", `HTTP ${res.status} error from backend`);
      return;
    }

    const data  = await res.json();
    const steps = Array.isArray(data.steps) ? data.steps : [];

    for (const step of steps) addToolStep(step);

    const assistantEl = addMessage("assistant", "");
    await animateAssistantMessage(assistantEl, data.answer || "No response.");
    history.push({ role: "assistant", content: data.answer || "No response." });

    await saveConversation();
  } catch (err) {
    const errorText = `CONNECTION ERROR: ${err.message || "Backend unreachable"}`;
    addMessage("assistant", errorText);
    history.push({ role: "assistant", content: errorText });
    showToast("🔌", "Backend connection failed");
  } finally {
    setLoading(false);
    autoScroll();
  }
}

function fillExample(text) {
  inputEl.value = text;
  inputEl.focus();
  switchView("chat");
}

// ─── Send on Enter ───
sendBtn.addEventListener("click", sendMessage);
newChatBtn.addEventListener("click", clearChat);

inputEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

inputEl.addEventListener("input", () => {
  inputEl.style.height = "auto";
  inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + "px";
});

// ═══════════════════════════════════════════
// API — JOBS
// ═══════════════════════════════════════════
async function loadJobs() {
  try {
    const res  = await fetch(`${API_BASE}/jobs`);
    const jobs = await res.json();
    jobsTbody.innerHTML = "";
    const countEl = document.getElementById("jobs-count");
    if (countEl) countEl.textContent = `${jobs.length} JOBS TRACKED`;

    if (!jobs.length) {
      jobsTbody.innerHTML = `<tr><td colspan="5" class="table-empty">
        No jobs tracked yet — ask the agent to find some!
      </td></tr>`;
      return;
    }

    for (const job of jobs) {
      const tr = document.createElement("tr");
      const link = job.source_url
        ? `<a href="${escapeHtml(job.source_url)}" target="_blank">OPEN ↗</a>`
        : "—";

      const statusClass = (job.status || "discovered").toLowerCase();
      const statuses = ["discovered", "applied", "interview", "selected", "rejected"];

      // Build status dropdown
      const statusOpts = statuses.map(s =>
        `<option value="${s}" ${s === statusClass ? "selected" : ""}>${s.toUpperCase()}</option>`
      ).join("");

      tr.innerHTML = `
        <td>${escapeHtml(job.company || "—")}</td>
        <td>
          <strong>${escapeHtml(job.title || "—")}</strong><br>
          <small>${escapeHtml(job.location || "Remote")}</small>
        </td>
        <td>${escapeHtml(job.location || "Remote")}</td>
        <td>
          <select class="retro-select status-select" data-job-id="${job.id}" style="font-size:11px; padding: 2px 4px;">
            ${statusOpts}
          </select>
        </td>
        <td>${link}</td>
      `;

      // Wire up status change
      const sel = tr.querySelector(".status-select");
      if (sel) {
        sel.addEventListener("change", async () => {
          const newStatus = sel.value;
          await updateJobStatus(job.id, newStatus);
        });
      }

      jobsTbody.appendChild(tr);
    }
  } catch (err) {
    console.error("Load jobs failed", err);
    jobsTbody.innerHTML = `<tr><td colspan="5" class="table-empty">Error loading jobs.</td></tr>`;
  }
}

async function updateJobStatus(jobId, status) {
  try {
    await fetch(`${API_BASE}/jobs/${jobId}/status`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    // Fire the correct visual animation
    triggerStatusAnimation(status);
    showToast("📋", `Status → ${status.toUpperCase()}`);
  } catch (err) {
    console.error("Status update failed", err);
    showToast("⚠️", "Failed to update status");
  }
}

// ═══════════════════════════════════════════
// API — PROFILE
// ═══════════════════════════════════════════
async function loadProfile() {
  try {
    const res     = await fetch(`${API_BASE}/profile`);
    const profile = await res.json();
    document.getElementById("prof-name").value = profile.name || "";
    document.getElementById("prof-email").value = profile.email || "";
    document.getElementById("prof-headline").value = profile.headline || "";
    document.getElementById("prof-roles").value =
      Array.isArray(profile.desired_roles) ? profile.desired_roles.join(", ") : "";
    document.getElementById("prof-locations").value =
      Array.isArray(profile.desired_locations) ? profile.desired_locations.join(", ") : "";
    const github = document.getElementById("prof-github");
    if (github) github.value = profile.github_url || "";
  } catch (err) { console.error("Load profile failed", err); }
}

async function saveProfile() {
  saveProfileBtn.textContent = "SAVING...";
  saveProfileBtn.disabled = true;

  const payload = {
    name:       document.getElementById("prof-name").value,
    email:      document.getElementById("prof-email").value,
    headline:   document.getElementById("prof-headline").value,
    desired_roles:     document.getElementById("prof-roles").value.split(",").map(r => r.trim()).filter(Boolean),
    desired_locations: document.getElementById("prof-locations").value.split(",").map(r => r.trim()).filter(Boolean),
  };
  const github = document.getElementById("prof-github");
  if (github) payload.github_url = github.value;

  try {
    await fetch(`${API_BASE}/profile`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    saveProfileBtn.textContent = "SAVED ✓";
    showToast("💾", "Profile saved successfully!");
    setTimeout(() => { saveProfileBtn.textContent = "💾 SAVE PROFILE"; }, 2000);
  } catch (err) {
    saveProfileBtn.textContent = "ERROR!";
    showToast("⚠️", "Failed to save profile");
  } finally {
    saveProfileBtn.disabled = false;
  }
}

saveProfileBtn?.addEventListener("click", saveProfile);

// ═══════════════════════════════════════════
// INIT
// ═══════════════════════════════════════════
(async function init() {
  await Promise.all([loadHealth(), loadModels(), loadConversations()]);
  showToast("🤖", "CAREER.EXE loaded. Ready for deployment.");
})();
