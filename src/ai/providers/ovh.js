import sharp from 'sharp';
import { resolveImageModel } from '../config.js';

const OVH_BASE_URL = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1';
const OVH_SUPPORTED_SIZE = '1024x1024';

async function fitImageToFrame(buffer, width, height) {
  const metadata = await sharp(buffer).rotate().metadata();
  if (!metadata.width || !metadata.height) throw new Error('[ovh] Could not read generated image dimensions.');
  if (metadata.width === width && metadata.height === height) return buffer;

  // Preserve the entire square generation as the foreground; use a softened,
  // darkened cover of the same image to fill portrait/landscape bands.
  const [background, foreground] = await Promise.all([
    sharp(buffer).rotate().resize(width, height, { fit: 'cover' }).blur(40).modulate({ brightness: 0.65 }).png().toBuffer(),
    sharp(buffer).rotate().resize(width, height, { fit: 'inside' }).png().toBuffer(),
  ]);
  const foregroundMeta = await sharp(foreground).metadata();
  const left = Math.max(0, Math.floor((width - foregroundMeta.width) / 2));
  const top = Math.max(0, Math.floor((height - foregroundMeta.height) / 2));
  return sharp({ create: { width, height, channels: 3, background: '#151515' } })
    .composite([{ input: background, left: 0, top: 0 }, { input: foreground, left, top }])
    .png()
    .toBuffer();
}

export async function generateImageOvh({
  model,
  prompt,
  negativePrompt = '',
  width = 768,
  height = 1344,
  referenceImages = [],
}) {
  const selectedModel = resolveImageModel('ovh', model);
  if (referenceImages.some((image) => image?.buffer)) {
    throw new Error(`[ovh:${selectedModel}] The SDXL images/generations endpoint is text-to-image; it cannot use referenceImages. Choose AI Horde or another provider for img2img.`);
  }
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 64 || height < 64 || width > 4096 || height > 4096) {
    throw new Error(`[ovh:${selectedModel}] Invalid output frame dimensions ${width}x${height}.`);
  }

  // Although the schema advertised several sizes, the live OVH deployment
  // reported that only 1024x1024 is currently accepted. Do not send an
  // unsupported requested size and burn another anonymous rate-limit slot.
  const fullPrompt = negativePrompt?.trim()
    ? `${prompt}\n\nAvoid these elements: ${negativePrompt.trim()}`
    : prompt;
  const response = await fetch(`${OVH_BASE_URL}/images/generations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: selectedModel,
      prompt: fullPrompt,
      size: OVH_SUPPORTED_SIZE,
      n: 1,
      response_format: 'b64_json',
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`[ovh:${selectedModel}] HTTP ${response.status} ${body.slice(0, 500)}`);
  }
  const data = await response.json();
  const image = data?.data?.[0];
  let buffer;
  let mimeType = 'image/png';
  if (image?.b64_json) {
    buffer = Buffer.from(image.b64_json, 'base64');
  } else if (image?.url) {
    const imageResponse = await fetch(image.url);
    if (!imageResponse.ok) throw new Error(`[ovh:${selectedModel}] Could not download generated image (HTTP ${imageResponse.status}).`);
    buffer = Buffer.from(await imageResponse.arrayBuffer());
    mimeType = imageResponse.headers.get('content-type') || mimeType;
  } else {
    throw new Error(`[ovh:${selectedModel}] Response did not contain data[0].b64_json or data[0].url.`);
  }
  if (!buffer.length) throw new Error(`[ovh:${selectedModel}] Empty image buffer received.`);

  const outputBuffer = await fitImageToFrame(buffer, width, height);
  const wasFramed = outputBuffer !== buffer;
  return {
    provider: 'ovh',
    model: selectedModel,
    buffer: outputBuffer,
    ext: wasFramed ? 'png' : mimeType.includes('webp') ? 'webp' : mimeType.includes('jpeg') || mimeType.includes('jpg') ? 'jpg' : 'png',
    mimeType: wasFramed ? 'image/png' : mimeType,
    referenceImagesUsed: 0,
    requestedSize: { width, height },
    submittedSize: { width: 1024, height: 1024 },
  };
}
