import { InferenceClient } from '@huggingface/inference';
import { getApiKey, resolveImageModel } from '../config.js';

export async function generateImageHuggingFace({
  model,
  provider,
  prompt,
  negativePrompt = '',
  width = 768,
  height = 1344,
}) {
  const token = getApiKey('huggingface');
  const selectedModel = resolveImageModel('huggingface', model);
  const client = new InferenceClient(token);

  const parameters = { width, height };
  if (negativePrompt) {
    parameters.negative_prompt = negativePrompt;
  }

  const payload = {
    model: selectedModel,
    inputs: prompt,
    parameters,
  };

  if (provider && String(provider).trim()) {
    payload.provider = String(provider).trim();
  }

  const output = await client.textToImage(payload);

  if (!output) {
    throw new Error(`[huggingface:${selectedModel}] Empty image output received.`);
  }

  let buffer;
  let mimeType = 'image/png';

  if (Buffer.isBuffer(output)) {
    buffer = output;
  } else if (typeof output === 'string') {
    const base64Data = output.includes(',') ? output.split(',')[1] : output;
    buffer = Buffer.from(base64Data, 'base64');
  } else if (typeof output.arrayBuffer === 'function') {
    mimeType = output.type || 'image/png';
    buffer = Buffer.from(await output.arrayBuffer());
  } else {
    throw new Error(`[huggingface:${selectedModel}] Unsupported image output format.`);
  }

  if (!buffer.length) {
    throw new Error(`[huggingface:${selectedModel}] Empty image buffer received.`);
  }

  const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png';

  return {
    provider: 'huggingface',
    model: selectedModel,
    buffer,
    ext,
    mimeType,
  };
}