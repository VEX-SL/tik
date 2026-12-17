import { generateImageOvh } from './providers/ovh.js';
import { generateImageAiHorde } from './providers/aihorde.js';
import {
  DEFAULT_IMAGE_PROVIDER,
  DEFAULT_IMAGE_MODELS,
  SUPPORTED_IMAGE_PROVIDERS,
  getApiKey,
  getCloudflareAccountId,
  resolveImageModel,
} from './config.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isDailyWorkersLimitError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return msg.includes('daily free allocation') || msg.includes('used up your daily') || msg.includes('workers paid plan');
}

function isRetryableError(err) {
  const msg = String(err?.message || '').toLowerCase();
  if (isDailyWorkersLimitError(err)) return false;
  return (
    msg.includes('high demand') || msg.includes('overloaded') || msg.includes('rate limit') ||
    msg.includes('429') || msg.includes('500') || msg.includes('502') || msg.includes('503') ||
    msg.includes('504') || msg.includes('empty response') || msg.includes('empty image buffer') ||
    msg.includes('fetch failed') || msg.includes('timeout')
  );
}

async function generateImageCloudflare({ model, prompt, width = 768, height = 1344, referenceImages = [] }) {
  const accountId = getCloudflareAccountId();
  const apiToken = getApiKey('cloudflare');
  const selectedModel = resolveImageModel('cloudflare', model);
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${selectedModel}`;
  const formData = new FormData();
  formData.append('prompt', prompt);
  if (width) formData.append('width', String(width));
  if (height) formData.append('height', String(height));
  for (let i = 0; i < Math.min(referenceImages.length, 4); i++) {
    const ref = referenceImages[i];
    if (ref?.buffer) {
      const mime = ref.mimeType || 'image/png';
      const ext = ref.ext || 'png';
      formData.append(`input_image_${i}`, new Blob([ref.buffer], { type: mime }), ref.fileName || `ref-${i}.${ext}`);
    }
  }
  const response = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${apiToken}` }, body: formData });
  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`[cloudflare:${selectedModel}] HTTP ${response.status} ${errText.slice(0, 240)}`);
  }
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('image/')) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) throw new Error(`[cloudflare:${selectedModel}] Empty image buffer received.`);
    return { provider: 'cloudflare', model: selectedModel, buffer, ext: contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpg' : 'png', mimeType: contentType };
  }
  const data = await response.json();
  const base64 = data?.result?.image;
  if (!base64) throw new Error(`[cloudflare:${selectedModel}] No image data in response.`);
  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length) throw new Error(`[cloudflare:${selectedModel}] Empty image buffer received.`);
  return { provider: 'cloudflare', model: selectedModel, buffer, ext: 'png', mimeType: 'image/png' };
}

const IMAGE_PROVIDERS = {
  cloudflare: generateImageCloudflare,
  ovh: generateImageOvh,
  aihorde: generateImageAiHorde,
};

function hasImageCredentialsFor(provider) {
  if (provider === 'ovh' || provider === 'aihorde') return true;
  if (provider === 'cloudflare') return Boolean(process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim());
  return false;
}

// Deterministic order: Hugging Face, Cloudflare, then anonymous/free providers.
// Callers may still override the chain with fallbackProviders.
const DEFAULT_IMAGE_FALLBACKS = {
  cloudflare: ['ovh', 'aihorde'],
  ovh: ['aihorde'],
  aihorde: ['ovh'],
};

export async function generateImage(options = {}) {
  const {
    provider = DEFAULT_IMAGE_PROVIDER,
    model,
    prompt,
    negativePrompt = '',
    width = 768,
    height = 1344,
    referenceImages = [],
    retries = 0,
    allowFallback = true,
  } = options;
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('generateImage requires a non-empty prompt.');
  const fallbackProviders = options.fallbackProviders ?? DEFAULT_IMAGE_FALLBACKS[provider] ?? [];

  if (!IMAGE_PROVIDERS[provider]) {
    throw new Error(`Unsupported image provider "${provider}". Supported: ${SUPPORTED_IMAGE_PROVIDERS.join(', ')}`);
  }

  const attemptProvider = async (targetProvider, targetModel) => {
    const resolved = resolveImageModel(targetProvider, targetModel);
    let lastError;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await IMAGE_PROVIDERS[targetProvider]({
          model: resolved, prompt, negativePrompt, width, height, referenceImages,
          pollIntervalMs: options.pollIntervalMs, timeoutMs: options.timeoutMs,
        });
      } catch (err) {
        lastError = err;
        if (!isRetryableError(err) || attempt === retries) break;
        await sleep(1500 * (attempt + 1));
      }
    }
    throw lastError;
  };

  try {
    return await attemptProvider(provider, model);
  } catch (primaryError) {
    if (!allowFallback) throw primaryError;
    const fallbackErrors = [primaryError];
    for (const fb of fallbackProviders) {
      if (fb === provider || !IMAGE_PROVIDERS[fb] || !hasImageCredentialsFor(fb)) continue;
      try {
        return await attemptProvider(fb, DEFAULT_IMAGE_MODELS[fb]);
      } catch (fbErr) {
        fallbackErrors.push(fbErr);
      }
    }
    if (fallbackErrors.length === 1) throw primaryError;
    throw new AggregateError(fallbackErrors, `Image generation failed for ${fallbackErrors.length} providers: ${fallbackErrors.map((err) => err?.message || String(err)).join(' | ')}`);
  }
}

export { SUPPORTED_IMAGE_PROVIDERS };
