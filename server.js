// server.js - AI Text Generation Studio backend
// Keeps API keys on the server and calls OpenAI or Gemini.
require('dotenv').config();

const path = require('path');
const express = require('express');

const app = express();
const PORT = process.env.PORT || 5000;

// Maximum prompt length (characters)
const MAX_PROMPT_LENGTH = 4000;
const MIN_PROMPT_LENGTH = 5;

// Output types the user can choose, with an instruction for the AI
const OUTPUT_TYPES = {
  summarization: {
    label: 'Summarization',
    instruction: 'Summarize the following text clearly in a short paragraph and 3 key bullet points.',
  },
  creative: {
    label: 'Creative Ideas',
    instruction: 'Generate 5 creative and original ideas based on the following topic. Number each idea.',
  },
  description: {
    label: 'Short Description',
    instruction: 'Write a short, engaging product or topic description (50 to 80 words) for the following.',
  },
  blog: {
    label: 'Blog Writing',
    instruction: 'Write a short blog post with a catchy title, an introduction, three sections and a conclusion about the following topic.',
  },
  email: {
    label: 'Professional Email',
    instruction: 'Write a polite, professional email with a subject line based on the following request.',
  },
};

app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// ---------- Helpers ----------

// Which provider is configured, and whether a real key is present
function getProviderStatus() {
  const provider = (process.env.AI_PROVIDER || 'gemini').toLowerCase();
  const key = provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY;
  const hasKey = Boolean(key && key.trim());
  return { provider, hasKey };
}

// Validates the request body. Returns a list of error messages.
function validateRequest(body = {}) {
  const errors = [];
  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

  if (!prompt) {
    errors.push('Prompt is required');
  } else if (prompt.length < MIN_PROMPT_LENGTH) {
    errors.push(`Prompt must be at least ${MIN_PROMPT_LENGTH} characters`);
  } else if (prompt.length > MAX_PROMPT_LENGTH) {
    errors.push(`Prompt cannot exceed ${MAX_PROMPT_LENGTH} characters`);
  }

  if (!OUTPUT_TYPES[body.outputType]) {
    errors.push('Please choose a valid output type');
  }

  return { errors, prompt };
}

// Builds the full instruction sent to the AI
function buildInstruction(outputType, prompt) {
  return `${OUTPUT_TYPES[outputType].instruction}\n\nInput:\n${prompt}`;
}

// Demo text used when no API key is configured. Clearly labelled as DEMO.
function demoResponse(outputType, prompt) {
  const shortPrompt = prompt.length > 80 ? `${prompt.slice(0, 80)}...` : prompt;
  const samples = {
    summarization: `Summary of: "${shortPrompt}"\n\n• The main idea is presented clearly.\n• Key points are highlighted for quick reading.\n• The message ends with a clear takeaway.`,
    creative: `Creative ideas for: "${shortPrompt}"\n\n1. A interactive photo journal that updates every week.\n2. A short animated story told through everyday objects.\n3. A community challenge with simple, shareable rewards.\n4. A mini podcast where each episode explores one question.\n5. A pop-up experience that turns the topic into a game.`,
    description: `Discover a fresh take on ${shortPrompt}. Designed for clarity and everyday use, it combines thoughtful details with a simple, welcoming experience. Ideal for anyone who values quality and ease of use.`,
    blog: `Title: Rethinking "${shortPrompt}"\n\nIntroduction\nEvery topic has a story worth telling. Here is a fresh look at this one.\n\nSection 1: Why It Matters\nUnderstanding the basics helps us make better decisions.\n\nSection 2: Practical Steps\nSmall, consistent actions lead to meaningful results.\n\nSection 3: Looking Ahead\nNew ideas will keep shaping this area in the coming years.\n\nConclusion\nStart small, stay curious, and keep learning.`,
    email: `Subject: Regarding ${shortPrompt}\n\nDear Team,\n\nI hope you are doing well. I am writing regarding ${shortPrompt}. Could we arrange a short discussion at your convenience to review the next steps?\n\nThank you for your time and consideration.\n\nBest regards,\n[Your Name]`,
  };
  return samples[outputType];
}

// Calls the Gemini API (server-side only)
async function callGemini(instruction) {
  const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: instruction }] }],
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ProviderError(response.status, data.error?.message || 'Gemini request failed');
  }

  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('').trim();
  if (!text) throw new ProviderError(502, 'Gemini returned an empty response');
  return text;
}

// Calls the OpenAI Chat Completions API (server-side only)
async function callOpenAI(instruction) {
  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: instruction }],
      temperature: 0.7,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ProviderError(response.status, data.error?.message || 'OpenAI request failed');
  }

  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ProviderError(502, 'OpenAI returned an empty response');
  return text;
}

// Custom error that carries the HTTP status from the provider
class ProviderError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- Routes ----------

app.get('/api/status', (req, res) => {
  const { provider, hasKey } = getProviderStatus();
  res.json({
    success: true,
    provider,
    mode: hasKey ? 'live' : 'demo',
    outputTypes: Object.entries(OUTPUT_TYPES).map(([value, info]) => ({ value, label: info.label })),
    maxPromptLength: MAX_PROMPT_LENGTH,
  });
});

app.post('/api/generate', async (req, res) => {
  const { errors, prompt } = validateRequest(req.body);
  if (errors.length > 0) {
    return res.status(400).json({ success: false, message: 'Validation failed', errors });
  }

  const outputType = req.body.outputType;
  const { provider, hasKey } = getProviderStatus();

  // DEMO MODE: no API key configured
  if (!hasKey) {
    return res.json({
      success: true,
      mode: 'demo',
      provider,
      outputType,
      text: demoResponse(outputType, prompt),
      message: 'DEMO MODE: no API key is configured. This is sample text, not AI-generated.',
    });
  }

  // LIVE MODE: call the chosen provider
  try {
    const instruction = buildInstruction(outputType, prompt);
    const text = provider === 'openai'
      ? await callOpenAI(instruction)
      : await callGemini(instruction);

    res.json({
      success: true,
      mode: 'live',
      provider,
      outputType,
      text,
      message: 'Text generated successfully',
    });
  } catch (err) {
    console.error('Provider error:', err.message);

    // Common provider problems, with friendly messages
    let status = err.status || 500;
    let message = err.message;

    if (status === 400 || status === 401 || status === 403) {
      message = 'The API key was rejected. Check your key in the .env file.';
      status = 401;
    } else if (status === 429) {
      message = 'The API rate limit or quota was reached. Please wait and try again.';
    } else if (status >= 500 || !err.status) {
      message = 'The AI service is unavailable right now. Please try again later.';
      status = 502;
    }

    res.status(status).json({ success: false, message });
  }
});

// Unknown API routes
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Invalid JSON in request body
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Invalid JSON in request body' });
  }
  console.error('Server error:', err.message);
  res.status(500).json({ success: false, message: 'Internal server error' });
});

// ---------- Start ----------
app.listen(PORT, () => {
  const { provider, hasKey } = getProviderStatus();
  console.log(`AI Text Generation Studio running at http://localhost:${PORT}`);
  console.log(`Provider: ${provider} | Mode: ${hasKey ? 'LIVE' : 'DEMO (no API key set)'}`);
});
