import path from 'node:path';

export const VISUAL_IMAGE_CONFIG = {
  baseOutputDir: path.resolve(process.cwd(), 'assets', 'veil-of-lies'),
  charactersDir: 'characters',
  scenesDir: 'scenes',
  defaultProvider: process.env.IMAGE_PROVIDER?.trim() || 'cloudflare',
  defaultModel: process.env.IMAGE_MODEL?.trim() || '',
  characterSheetSize: { width: 768, height: 1024 },
  shotVerticalSize: { width: 768, height: 1344 },
  storyStyle:
    'Korean manhwa webtoon art style, crisp clean ink linework, expressive eyes and sharp jawline, smooth digital shading with soft ambient drama lighting, cohesive color palette across the entire story, single full frame, no glowing aura outline, no split screen inset, no text or speech bubbles',
  negativePrompt:
    'glowing aura, neon rim glow, split screen, inset portrait, collage, text, speech bubble, watermark, 3d render, photorealistic, blurry, extra limbs, distorted face',
};