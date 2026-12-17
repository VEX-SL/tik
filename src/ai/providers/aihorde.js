import sharp from 'sharp';
import { resolveImageModel } from '../config.js';

const API_BASE = 'https://aihorde.net/api/v2';
const ANONYMOUS_API_KEY = '0000000000';
const CLIENT_AGENT = 'tik-manhwa-image-pipeline:1.0.1';
const ANONYMOUS_MAX_DIMENSION = 576;
const DIMENSION_STEP = 64;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function anonymousSize(width, height) {
  const scale = Math.min(1, ANONYMOUS_MAX_DIMENSION / width, ANONYMOUS_MAX_DIMENSION / height);
  const rounded = (value) => Math.max(DIMENSION_STEP, Math.min(ANONYMOUS_MAX_DIMENSION, Math.round((value * scale) / DIMENSION_STEP) * DIMENSION_STEP));
  return { width: rounded(width), height: rounded(height) };
}

async function requestJson(url, init = {}) {
  const response = await fetch(url, {
    ...init,
    headers: { 'Client-Agent': CLIENT_AGENT, ...(init.headers || {}) },
  });
  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`[aihorde] HTTP ${response.status} ${body.slice(0, 500)}`);
  }
  return response.json();
}

async function toWebpBase64(image) {
  if (!image?.buffer) return null;
  const webp = await sharp(Buffer.from(image.buffer)).webp().toBuffer();
  return webp.toString('base64');
}

function decodeImage(value) {
  if (typeof value !== 'string' || !value) return null;
  if (/^https?:\/\//i.test(value)) return { url: value };
  const base64 = value.replace(/^data:image\/[^;]+;base64,/i, '');
  return { buffer: Buffer.from(base64, 'base64'), mimeType: 'image/webp', ext: 'webp' };
}

export async function generateImageAiHorde({
  model,
  prompt,
  negativePrompt = '',
  width = 768,
  height = 1344,
  referenceImages = [],
  pollIntervalMs = Number(process.env.AIHORDE_POLL_INTERVAL_MS) || 5000,
  timeoutMs = Number(process.env.AIHORDE_TIMEOUT_MS) || 9 * 60 * 1000,
}) {
  const selectedModel = resolveImageModel('aihorde', model);
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 64 || height < 64) {
    throw new Error(`[aihorde:${selectedModel}] Invalid image dimensions ${width}x${height}.`);
  }

  // Anonymous requests have a much tighter free-work ceiling during high demand.
  // Keep both sides <=576 and on Horde's 64-pixel grid; the result is low-res,
  // but this avoids sending the known oversized 768x1024/768x1344 requests.
  const safeSize = anonymousSize(width, height);
  const refs = (referenceImages || []).filter((image) => image?.buffer).slice(0, 4);
  const refImages = await Promise.all(refs.map(toWebpBase64));
  const promptText = negativePrompt?.trim() ? `${prompt}\n###\n${negativePrompt.trim()}` : prompt;
  const payload = {
    prompt: promptText,
    params: {
      width: safeSize.width,
      height: safeSize.height,
      steps: 20,
      n: 1,
      cfg_scale: 7,
      sampler_name: 'k_euler_a',
      karras: true,
    },
    shared: true,
    slow_workers: true,
    extra_slow_workers: true,
    validated_backends: true,
    censor_nsfw: true,
    allow_downgrade: true,
  };
  if (selectedModel.toLowerCase() !== 'any') payload.models = [selectedModel];
  if (refImages.length) {
    payload.source_image = refImages[0];
    payload.source_processing = 'img2img';
    if (refImages.length > 1) payload.extra_source_images = refImages.slice(1).map((image) => ({ image, strength: 0.35 }));
  }

  const submitted = await requestJson(`${API_BASE}/generate/async`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: ANONYMOUS_API_KEY },
    body: JSON.stringify(payload),
  });
  if (!submitted?.id) throw new Error('[aihorde] The asynchronous submission response did not include a request id.');

  const deadline = Date.now() + Math.max(1000, timeoutMs);
  let check;
  while (Date.now() < deadline) {
    await sleep(Math.max(1000, pollIntervalMs));
    check = await requestJson(`${API_BASE}/generate/check/${encodeURIComponent(submitted.id)}`);
    if (check?.faulted) throw new Error(`[aihorde:${selectedModel}] The Horde reported an internal generation fault (request ${submitted.id}).`);
    if (check?.is_possible === false) throw new Error(`[aihorde:${selectedModel}] No currently active worker can satisfy this request (request ${submitted.id}).`);
    if (check?.done) break;
  }
  if (!check?.done) throw new Error(`[aihorde:${selectedModel}] Request ${submitted.id} is still queued/processing after ${Math.round(timeoutMs / 1000)} seconds. It may expire after 10 minutes; try again later.`);

  const status = await requestJson(`${API_BASE}/generate/status/${encodeURIComponent(submitted.id)}`);
  const generation = status?.generations?.find((item) => item?.img);
  if (!generation) throw new Error(`[aihorde:${selectedModel}] Request ${submitted.id} finished without an image.`);
  const decoded = decodeImage(generation.img);
  if (!decoded) throw new Error(`[aihorde:${selectedModel}] Could not decode the returned image.`);

  let buffer = decoded.buffer;
  let mimeType = decoded.mimeType;
  let ext = decoded.ext;
  if (decoded.url) {
    const imageResponse = await fetch(decoded.url);
    if (!imageResponse.ok) throw new Error(`[aihorde:${selectedModel}] Image download failed (HTTP ${imageResponse.status}).`);
    buffer = Buffer.from(await imageResponse.arrayBuffer());
    mimeType = imageResponse.headers.get('content-type') || 'image/webp';
    ext = mimeType.includes('png') ? 'png' : mimeType.includes('jpeg') ? 'jpg' : 'webp';
  }
  if (!buffer?.length) throw new Error(`[aihorde:${selectedModel}] Empty image buffer received.`);

  return {
    provider: 'aihorde',
    model: generation.model || selectedModel,
    buffer,
    ext,
    mimeType,
    referenceImagesUsed: refImages.length,
    requestedSize: { width, height },
    submittedSize: safeSize,
    requestId: submitted.id,
    shared: status.shared ?? true,
  };
}
