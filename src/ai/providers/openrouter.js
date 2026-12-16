import { getApiKey, resolveModel } from '../config.js';

const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';

export async function callOpenRouter({ model, systemPrompt, prompt, temperature = 0.7, maxTokens = 2048 }) {
  const apiKey = getApiKey('openrouter');
  const selectedModel = resolveModel('openrouter', model);

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  const response = await fetch(OPENROUTER_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://localhost',
      'X-Title': 'AI Animated Drama Studio',
    },
    body: JSON.stringify({
      model: selectedModel,
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    const errMsg = data?.error?.message || `HTTP ${response.status}`;
    throw new Error(`[openrouter:${selectedModel}] ${errMsg}`);
  }

  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error(`[openrouter:${selectedModel}] Empty response received.`);
  }

  return {
    provider: 'openrouter',
    model: selectedModel,
    text,
  };
}