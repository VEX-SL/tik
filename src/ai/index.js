import { generateImageHuggingFace } from './providers/huggingface.js';
import {
  DEFAULT_IMAGE_MODELS,
  SUPPORTED_IMAGE_PROVIDERS,
  getApiKey,
  getCloudflareAccountId,
  resolveImageModel,
} from './config.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('rate limit') ||
    msg.includes('429') ||
    msg.includes('500') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('empty response') ||
    msg.includes('empty image buffer') ||
    msg.includes('fetch failed') ||
    msg.includes('timeout')
  );
}

function shouldFallbackOnError(err) {
  const msg = String(err?.message || '').toLowerCase();
  return (
    isRetryableError(err) ||
    msg.includes('410') ||
    msg.includes('404') ||
    msg.includes('402') ||
    msg.includes('401') ||
    msg.includes('403') ||
    msg.includes('deprecated') ||
    msg.includes('no longer supported') ||
    msg.includes('not supported') ||
    msg.includes('provider') ||
    msg.includes('credits') ||
    msg.includes('missing api key') ||
    msg.includes('missing cloudflare_account_id')
  );
}

async function generateImageCloudflare({
  model,
  prompt,
  width = 768,
  height = 1344,
  referenceImages = [],
}) {
  const accountId = getCloudflareAccountId();
  const apiToken = getApiKey('cloudflare');
  const selectedModel = resolveImageModel('cloudflare', model);
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${selectedModel}`;

  const formData = new FormData();
  formData.append('prompt', prompt);
  if (width) formData.append('width', String(width));
  if (height) formData.append('height', String(height));

  for (let i = 0; i < referenceImages.length; i++) {
    const ref = referenceImages[i];
    if (ref?.buffer) {
      const mime = ref.mimeType || 'image/png';
      const ext = ref.ext || 'png';
      const blob = new Blob([ref.buffer], { type: mime });
      formData.append(`input_image_${i + 1}`, blob, ref.fileName || `ref-${i + 1}.${ext}`);
    }
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
    },
    body: formData,
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`[cloudflare:${selectedModel}] HTTP ${response.status} ${errText.slice(0, 240)}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('image/')) {
    const buffer = Buffer.from(await response.arrayBuffer());
    if (!buffer.length) {
      throw new Error(`[cloudflare:${selectedModel}] Empty image buffer received.`);
    }
    return {
      provider: 'cloudflare',
      model: selectedModel,
      buffer,
      ext: contentType.includes('jpeg') || contentType.includes('jpg') ? 'jpg' : 'png',
      mimeType: contentType,
    };
  }

  const data = await response.json();
  const base64 = data?.result?.image;
  if (!base64) {
    throw new Error(`[cloudflare:${selectedModel}] No image data in response.`);
  }

  const buffer = Buffer.from(base64, 'base64');
  if (!buffer.length) {
    throw new Error(`[cloudflare:${selectedModel}] Empty image buffer received.`);
  }

  return {
    provider: 'cloudflare',
    model: selectedModel,
    buffer,
    ext: 'png',
    mimeType: 'image/png',
  };
}

const IMAGE_PROVIDERS = {
  huggingface: generateImageHuggingFace,
  cloudflare: generateImageCloudflare,
};

function hasImageCredentialsFor(provider) {
  try {
    if (provider === 'huggingface') {
      return Boolean(process.env.HF_TOKEN?.trim() || process.env.HUGGINGFACE_API_KEY?.trim());
    }
    if (provider === 'cloudflare') {
      return Boolean(
        process.env.CLOUDFLARE_ACCOUNT_ID?.trim() && process.env.CLOUDFLARE_API_TOKEN?.trim()
      );
    }
    return false;
  } catch {
    return false;
  }
}

export async function generateImage(options = {}) {
  const {
    provider = 'huggingface',
    model,
    prompt,
    negativePrompt = '',
    width = 768,
    height = 1344,
    referenceImages = [],
    retries = 2,
    fallbackProviders = ['cloudflare', 'huggingface'],
    allowFallback = true,
  } = options;

  if (!IMAGE_PROVIDERS[provider]) {
    throw new Error(
      `Unsupported image provider "${provider}". Supported: ${SUPPORTED_IMAGE_PROVIDERS.join(', ')}`
    );
  }

  const attemptProvider = async (targetProvider, targetModel) => {
    const resolved = resolveImageModel(targetProvider, targetModel);
    let lastError;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await IMAGE_PROVIDERS[targetProvider]({
          model: resolved,
          prompt,
          negativePrompt,
          width,
          height,
          referenceImages,
        });
      } catch (err) {
        lastError = err;
        if (!isRetryableError(err) || attempt === retries) {
          break;
        }
        await sleep(1500 * (attempt + 1));
      }
    }

    throw lastError;
  };

  try {
    return await attemptProvider(provider, model);
  } catch (primaryError) {
    if (!allowFallback || !shouldFallbackOnError(primaryError)) {
      throw primaryError;
    }

    let lastFallbackError = primaryError;

    for (const fb of fallbackProviders) {
      if (fb === provider || !IMAGE_PROVIDERS[fb] || !hasImageCredentialsFor(fb)) continue;
      try {
        return await attemptProvider(fb, DEFAULT_IMAGE_MODELS[fb]);
      } catch (fbErr) {
        lastFallbackError = fbErr;
      }
    }

    throw lastFallbackError;
  }
}

export { SUPPORTED_IMAGE_PROVIDERS };