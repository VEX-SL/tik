import 'dotenv/config.js';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_IMAGE_PROVIDER } from './src/ai/config.js';
import { generateImage } from './src/ai/index.js';

async function main() {
  const provider = process.env.IMAGE_PROVIDER?.trim() || DEFAULT_IMAGE_PROVIDER;
  const result = await generateImage({
    provider,
    prompt: 'A single original vertical manhwa illustration, expressive character, clean ink lines, balanced panel composition, no text, no watermark',
    negativePrompt: 'blurry, extra fingers, malformed hands, duplicated face, text, logo, watermark',
    width: 768,
    height: 1344,
    retries: 0,
    allowFallback: false,
    timeoutMs: Number(process.env.AIHORDE_TIMEOUT_MS) || 9 * 60 * 1000,
  });

  const outputDir = path.join('assets', 'provider-smoke');
  await mkdir(outputDir, { recursive: true });
  const outputPath = path.join(outputDir, `${result.provider}-smoke.${result.ext || 'png'}`);
  await writeFile(outputPath, result.buffer);
  console.log(`Generated with ${result.provider} (${result.model}) -> ${outputPath}`);
  if (result.requestId) console.log(`AI Horde request id: ${result.requestId}; shared: ${result.shared}`);
  if (result.submittedSize) console.log(`Provider size: ${result.submittedSize.width}x${result.submittedSize.height}; output frame: ${result.requestedSize.width}x${result.requestedSize.height}`);
}

main().catch((err) => {
  console.error('Provider smoke test failed:', err?.message || err);
  if (err instanceof AggregateError) {
    for (const providerError of err.errors) console.error(`  - ${providerError?.message || providerError}`);
  }
  process.exitCode = 1;
});
