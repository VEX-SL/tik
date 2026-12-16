import { getApiKey, getCloudflareAccountId, resolveModel } from '../config.js';

export async function callCloudflare({
  model,
  systemPrompt,
  prompt,
  temperature = 0.7,
  maxTokens = 2048,
}) {
  const accountId = getCloudflareAccountId();
  const apiToken = getApiKey('cloudflare');
  const selectedModel = resolveModel('cloudflare', model);

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${selectedModel}`;

  const messages = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  messages.push({ role: 'user', content: prompt });

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages,
      temperature,
      max_tokens: maxTokens,
    }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok || data?.success === false) {
    const errMsg =
      data?.errors?.[0]?.message ||
      data?.error?.message ||
      `HTTP ${response.status}`;
    throw new Error(`[cloudflare:${selectedModel}] ${errMsg}`);
  }

  const text =
    data?.result?.response?.trim() ||
    data?.result?.output_text?.trim() ||
    data?.result?.choices?.[0]?.message?.content?.trim() ||
    '';

  if (!text) {
    throw new Error(`[cloudflare:${selectedModel}] Empty response received.`);
  }

  return {
    provider: 'cloudflare',
    model: selectedModel,
    text,
  };
}