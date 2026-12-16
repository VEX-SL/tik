import { getApiKey, resolveModel } from '../config.js';

const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';

export async function callGroq({ model, systemPrompt, prompt, temperature = 0.7, maxTokens = 4096 }) {
  const apiKey = getApiKey('groq');
  const selectedModel = resolveModel('groq', model);

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  const response = await fetch(GROQ_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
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
    throw new Error(`[groq:${selectedModel}] ${errMsg}`);
  }

  const choice = data?.choices?.[0];
  const text = choice?.message?.content?.trim();

  if (!text) {
    const reason = choice?.finish_reason ? ` (finish_reason: ${choice.finish_reason})` : '';
    throw new Error(`[groq:${selectedModel}] Empty response received${reason}. Try increasing maxTokens or switching to Google.`);
  }

  return {
    provider: 'groq',
    model: selectedModel,
    text,
  };
}