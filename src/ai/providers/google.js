import { getApiKey, resolveModel } from '../config.js';

export async function callGoogle({ model, systemPrompt, prompt, temperature = 0.7, maxTokens = 2048 }) {
  const apiKey = getApiKey('google');
  const selectedModel = resolveModel('google', model);

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(selectedModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const payload = {
    contents: [
      {
        role: 'user',
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
    },
  };

  if (systemPrompt) {
    payload.systemInstruction = {
      parts: [{ text: systemPrompt }],
    };
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errMsg = data?.error?.message || `HTTP ${response.status}`;
    throw new Error(`[google:${selectedModel}] ${errMsg}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts || [];
  const text = parts
    .map((p) => p?.text || '')
    .join('')
    .trim();

  if (!text) {
    throw new Error(`[google:${selectedModel}] Empty response received.`);
  }

  return {
    provider: 'google',
    model: selectedModel,
    text,
  };
}