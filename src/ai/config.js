export const DEFAULT_MODELS = {
  google: 'gemini-3.5-flash-lite',
  groq: 'openai/gpt-oss-20b',
  openrouter: 'openrouter/free',
  cloudflare: '@cf/meta/llama-3.1-8b-instruct',
};

export const DEFAULT_IMAGE_MODELS = {
  huggingface: process.env.HF_IMAGE_MODEL?.trim() || 'black-forest-labs/FLUX.1-dev',
  cloudflare: process.env.CF_IMAGE_MODEL?.trim() || '@cf/black-forest-labs/flux-2-dev',
};

export const SUPPORTED_PROVIDERS = Object.keys(DEFAULT_MODELS);
export const SUPPORTED_IMAGE_PROVIDERS = Object.keys(DEFAULT_IMAGE_MODELS);

const ENV_KEY_MAP = {
  google: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
  groq: ['GROQ_API_KEY'],
  openrouter: ['OPENROUTER_API_KEY'],
  cloudflare: ['CLOUDFLARE_API_TOKEN'],
  huggingface: ['HF_TOKEN', 'HUGGINGFACE_API_KEY'],
};

export function getApiKey(provider) {
  const keys = ENV_KEY_MAP[provider];
  if (!keys) {
    throw new Error(`Unknown provider: ${provider}`);
  }
  for (const envName of keys) {
    const val = process.env[envName]?.trim();
    if (val) return val;
  }
  throw new Error(`Missing API key for provider "${provider}". Set ${keys.join(' or ')} in .env`);
}

export function getCloudflareAccountId() {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  if (!accountId) {
    throw new Error('Missing CLOUDFLARE_ACCOUNT_ID in .env');
  }
  return accountId;
}

export function resolveModel(provider, requestedModel) {
  if (requestedModel && String(requestedModel).trim()) {
    return String(requestedModel).trim();
  }
  if (DEFAULT_MODELS[provider]) {
    return DEFAULT_MODELS[provider];
  }
  throw new Error(`Cannot resolve model for unsupported provider: ${provider}`);
}

export function resolveImageModel(provider, requestedModel) {
  if (requestedModel && String(requestedModel).trim()) {
    return String(requestedModel).trim();
  }
  if (DEFAULT_IMAGE_MODELS[provider]) {
    return DEFAULT_IMAGE_MODELS[provider];
  }
  throw new Error(`Cannot resolve image model for unsupported provider: ${provider}`);
}