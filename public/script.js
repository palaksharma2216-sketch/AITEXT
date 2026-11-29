// public/script.js - Frontend logic for AI Text Generation Studio
// The browser never sees API keys. It only calls our own /api routes.

const state = {
  outputTypes: [],
  generating: false,
  lastText: '',
};

const $ = (selector) => document.querySelector(selector);

const promptInput = $('#promptInput');
const charCounter = $('#charCounter');
const typeGrid = $('#typeGrid');
const generateBtn = $('#generateBtn');
const clearBtn = $('#clearBtn');
const copyBtn = $('#copyBtn');
const messageBox = $('#message');
const placeholder = $('#placeholder');
const loading = $('#loading');
const outputText = $('#outputText');
const resultMeta = $('#resultMeta');
const modeBadge = $('#modeBadge');

// ================= HELPERS =================
function toast(text, type = 'success') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function showMessage(text, type = 'error') {
  messageBox.textContent = text;
  messageBox.className = `message ${type}`;
  messageBox.hidden = false;
}

function hideMessage() {
  messageBox.hidden = true;
  messageBox.textContent = '';
}

// Shows one of: placeholder, loading or output
function showPanel(panel) {
  placeholder.hidden = panel !== 'placeholder';
  loading.hidden = panel !== 'loading';
  outputText.hidden = panel !== 'output';
}

function setGenerating(isGenerating) {
  state.generating = isGenerating;
  generateBtn.disabled = isGenerating;
  generateBtn.querySelector('.btn-text').textContent = isGenerating ? 'Generating...' : '✨ Generate';
  generateBtn.querySelector('.spinner').hidden = !isGenerating;
}

function getSelectedType() {
  const checked = document.querySelector('input[name="outputType"]:checked');
  return checked ? checked.value : '';
}

// ================= SETUP =================
async function loadStatus() {
  try {
    const response = await fetch('/api/status');
    const data = await response.json();

    state.outputTypes = data.outputTypes;
    promptInput.maxLength = data.maxPromptLength;
    renderTypeOptions();

    if (data.mode === 'demo') {
      modeBadge.textContent = 'DEMO MODE';
      modeBadge.className = 'mode-badge demo';
    } else {
      modeBadge.textContent = `LIVE · ${data.provider.toUpperCase()}`;
      modeBadge.className = 'mode-badge live';
    }
  } catch {
    modeBadge.textContent = 'Server offline';
    showMessage('Cannot reach the server. Make sure it is running.', 'error');
  }
}

function renderTypeOptions() {
  typeGrid.innerHTML = state.outputTypes
    .map(
      (type, index) => `
      <label class="type-option">
        <input type="radio" name="outputType" value="${type.value}" ${index === 0 ? 'checked' : ''} />
        <span>${type.label}</span>
      </label>`
    )
    .join('');
}

// ================= GENERATE =================
async function generate() {
  if (state.generating) return;

  const prompt = promptInput.value.trim();
  const outputType = getSelectedType();

  // Client-side checks (the server validates again)
  if (prompt.length < 5) {
    return showMessage('Please write a prompt of at least 5 characters.', 'error');
  }
  if (!outputType) {
    return showMessage('Please choose an output type.', 'error');
  }

  hideMessage();
  setGenerating(true);
  showPanel('loading');
  copyBtn.disabled = true;

  try {
    const response = await fetch('/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, outputType }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      const text = data.errors ? data.errors.join(' • ') : data.message;
      throw new Error(text || `Request failed (${response.status})`);
    }

    state.lastText = data.text;
    outputText.textContent = data.text;
    showPanel('output');
    copyBtn.disabled = false;

    if (data.mode === 'demo') {
      showMessage(data.message, 'info');
      resultMeta.textContent = `Demo sample · ${data.outputType}`;
    } else {
      showMessage(data.message, 'success');
      resultMeta.textContent = `Generated with ${data.provider.toUpperCase()} · ${data.outputType}`;
    }
  } catch (err) {
    showPanel('placeholder');
    showMessage(err.message, 'error');
    resultMeta.textContent = '';
  } finally {
    setGenerating(false);
  }
}

// ================= COPY / CLEAR =================
async function copyOutput() {
  if (!state.lastText) return;

  try {
    await navigator.clipboard.writeText(state.lastText);
  } catch {
    // Fallback for browsers that block the Clipboard API on plain HTTP
    const helper = document.createElement('textarea');
    helper.value = state.lastText;
    document.body.appendChild(helper);
    helper.select();
    document.execCommand('copy');
    helper.remove();
  }

  copyBtn.textContent = 'Copied!';
  copyBtn.classList.add('copied');
  setTimeout(() => {
    copyBtn.textContent = 'Copy';
    copyBtn.classList.remove('copied');
  }, 1800);
  toast('Text copied to clipboard');
}

function clearAll() {
  promptInput.value = '';
  state.lastText = '';
  outputText.textContent = '';
  resultMeta.textContent = '';
  copyBtn.disabled = true;
  hideMessage();
  showPanel('placeholder');
  updateCounter();
  promptInput.focus();

  const first = document.querySelector('input[name="outputType"]');
  if (first) first.checked = true;
}

// ================= COUNTER =================
function updateCounter() {
  charCounter.textContent = `${promptInput.value.length} / ${promptInput.maxLength || 4000}`;
}

// ================= EVENTS =================
generateBtn.addEventListener('click', generate);
copyBtn.addEventListener('click', copyOutput);
clearBtn.addEventListener('click', clearAll);
promptInput.addEventListener('input', updateCounter);

// Ctrl + Enter generates from the prompt box
promptInput.addEventListener('keydown', (event) => {
  if (event.ctrlKey && event.key === 'Enter') generate();
});

// ================= START =================
showPanel('placeholder');
updateCounter();
loadStatus();
