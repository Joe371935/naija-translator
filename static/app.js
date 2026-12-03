"use strict";

const API_BASE = (window.NAIJA_API_BASE || "").replace(/\/$/, "");

const byId = (id) => document.getElementById(id);
const form = byId("translate-form");
const source = byId("source");
const target = byId("target");
const input = byId("source-text");
const counter = byId("char-count");
const translateButton = byId("translate-button");
const clearButton = byId("clear-button");
const swapButton = byId("swap");
const output = byId("output");
const meta = byId("meta");
const errorBox = byId("error");
const copyButton = byId("copy-button");
const downloadButton = byId("download-button");
const statusPill = byId("model-status");
const statusText = byId("status-text");

let lastTranslation = "";
let busy = false;

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("The server returned an unexpected response.");
  }

  if (!response.ok) {
    const detail = data.detail;
    if (Array.isArray(detail)) {
      throw new Error(detail.map((item) => item.msg || "Invalid input").join("; "));
    }
    throw new Error(typeof detail === "string" ? detail : "Something went wrong. Please try again.");
  }
  return data;
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.hidden = false;
}

function clearError() {
  errorBox.textContent = "";
  errorBox.hidden = true;
}

function updateCounter() {
  const length = input.value.length;
  counter.textContent = `${length} / 2000`;
  counter.classList.toggle("is-near", length > 1800);
}

function setOutput(text, loading = false) {
  lastTranslation = text;
  output.textContent = text || "Your translation will appear here.";
  output.classList.toggle("is-empty", !text && !loading);
  output.classList.toggle("is-loading", loading);
  copyButton.disabled = !text || loading;
  downloadButton.disabled = !text || loading;
}

function setBusy(state) {
  busy = state;
  translateButton.disabled = state;
  translateButton.innerHTML = state ? "Working…" : "Translate <span aria-hidden=\"true\">→</span>";
}

async function checkService() {
  if (!API_BASE && window.location.protocol === "file:") {
    statusPill.className = "status-pill is-error";
    statusText.textContent = "Run the local server";
    showError("Open this site through the local server instead of opening the HTML file directly.");
    return;
  }

  try {
    const health = await api("/api/health");
    statusPill.className = "status-pill is-ready";
    statusText.textContent = health.mode ? `API ready · ${health.mode}` : "API ready";
  } catch {
    statusPill.className = "status-pill is-error";
    statusText.textContent = "Service offline";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;

  clearError();
  const text = input.value.trim();
  if (!text) {
    showError("Enter some text to translate.");
    input.focus();
    return;
  }

  const context = form.querySelector('input[name="context"]:checked');
  setBusy(true);
  setOutput("Translating with the hosted API…", true);
  meta.textContent = "";

  try {
    const result = await api("/api/translate", {
      method: "POST",
      body: JSON.stringify({
        text,
        source: source.value,
        target: target.value,
        context: context ? context.value : "Formal",
      }),
    });
    setOutput(result.translation);
    meta.textContent = result.same_language
      ? "Source and target are the same — text returned unchanged."
      : `${result.source} → ${result.target} · translated in ${result.elapsed.toFixed(2)}s via ${result.provider}.`;
  } catch (error) {
    setOutput("");
    showError(error.message);
  } finally {
    setBusy(false);
  }
});

swapButton.addEventListener("click", () => {
  const previousSource = source.value;
  source.value = target.value;
  target.value = previousSource;
  if (lastTranslation) {
    input.value = lastTranslation;
    updateCounter();
  }
  setOutput("");
  meta.textContent = "";
  clearError();
});

clearButton.addEventListener("click", () => {
  input.value = "";
  updateCounter();
  setOutput("");
  meta.textContent = "";
  clearError();
  input.focus();
});

input.addEventListener("input", () => {
  updateCounter();
  if (!errorBox.hidden) clearError();
});

copyButton.addEventListener("click", async () => {
  if (!lastTranslation) return;
  try {
    await navigator.clipboard.writeText(lastTranslation);
    copyButton.textContent = "Copied!";
  } catch {
    const helper = document.createElement("textarea");
    helper.value = lastTranslation;
    helper.style.position = "fixed";
    helper.style.opacity = "0";
    document.body.appendChild(helper);
    helper.select();
    document.execCommand("copy");
    helper.remove();
    copyButton.textContent = "Copied!";
  }
  window.setTimeout(() => { copyButton.textContent = "Copy"; }, 1600);
});

downloadButton.addEventListener("click", () => {
  if (!lastTranslation) return;
  const blob = new Blob([lastTranslation], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `translation-${target.value}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
});

document.addEventListener("keydown", (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
    event.preventDefault();
    form.requestSubmit();
  }
});

updateCounter();
checkService();
window.setInterval(checkService, 60000);
