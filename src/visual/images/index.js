import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { generateImage } from '../../ai/index.js';
import { VISUAL_IMAGE_CONFIG } from './config.js';
import { buildCharacterRefPrompt, buildShotImagePrompt } from './prompts.js';

function slugify(text) {
  return String(text || 'item')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function ensureDir(dirPath) {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function generateCharacterReferences({
  storyData,
  provider = VISUAL_IMAGE_CONFIG.defaultProvider,
  model = VISUAL_IMAGE_CONFIG.defaultModel,
}) {
  const charDir = path.join(VISUAL_IMAGE_CONFIG.baseOutputDir, VISUAL_IMAGE_CONFIG.charactersDir);
  await ensureDir(charDir);

  const characters = Array.isArray(storyData?.characters) ? storyData.characters : [];
  const characterRefs = {};

  for (const ch of characters) {
    // Skip non-physical inner voice construct unless requested
    if (String(ch.role || '').toLowerCase().includes('inner')) continue;

    const prompt = buildCharacterRefPrompt(ch);
    const result = await generateImage({
      provider,
      model,
      prompt,
      negativePrompt: VISUAL_IMAGE_CONFIG.negativePrompt,
      width: VISUAL_IMAGE_CONFIG.characterSheetSize.width,
      height: VISUAL_IMAGE_CONFIG.characterSheetSize.height,
    });

    const fileName = `${ch.id || slugify(ch.name)}_${slugify(ch.name)}.${result.ext}`;
    const fullPath = path.join(charDir, fileName);
    await fs.writeFile(fullPath, result.buffer);

    characterRefs[ch.id] = {
      characterId: ch.id,
      name: ch.name,
      fileName,
      imagePath: fullPath,
      provider: result.provider,
      model: result.model,
    };
  }

  return characterRefs;
}

export async function generateSceneShotImages({
  storyData,
  partNumber = 1,
  sceneNumber = 1,
  characterRefs = {},
  provider = VISUAL_IMAGE_CONFIG.defaultProvider,
  model = VISUAL_IMAGE_CONFIG.defaultModel,
}) {
  const scenes = Array.isArray(storyData?.scenes) ? storyData.scenes : [];
  const sceneIndex = scenes.findIndex(
    (sc) =>
      Number(sc.partNumber) === Number(partNumber) &&
      Number(sc.sceneNumber) === Number(sceneNumber)
  );

  if (sceneIndex === -1) {
    throw new Error(`Scene Part ${partNumber}, Scene ${sceneNumber} not found in draft.`);
  }

  const targetScene = scenes[sceneIndex];
  const sceneDir = path.join(
    VISUAL_IMAGE_CONFIG.baseOutputDir,
    VISUAL_IMAGE_CONFIG.scenesDir,
    `part-${partNumber}-scene-${sceneNumber}`
  );
  await ensureDir(sceneDir);

  const characters = Array.isArray(storyData?.characters) ? storyData.characters : [];
  const updatedShots = [];

  for (const shot of targetScene.shots || []) {
    const presentNames = Array.isArray(shot?.charactersPresent) ? shot.charactersPresent : [];
    const matchedChars = characters.filter((ch) =>
      presentNames.some(
        (name) =>
          ch.name.toLowerCase().includes(String(name).toLowerCase()) ||
          String(name).toLowerCase().includes(ch.name.toLowerCase().split(' ')[0])
      )
    );

    const referenceImages = [];
    const referenceCharacterNames = [];
    for (const ch of matchedChars.slice(0, 4)) {
      const ref = characterRefs?.[ch.id];
      if (ref?.imagePath) {
        try {
          const original = await fs.readFile(ref.imagePath);
          const buf = await sharp(original)
            .rotate()
            .resize(511, 511, { fit: 'inside', withoutEnlargement: true })
            .png()
            .toBuffer();
          referenceImages.push({
            buffer: buf,
            fileName: `${path.parse(ref.fileName || ref.imagePath).name}.png`,
            mimeType: 'image/png',
            ext: 'png',
          });
          referenceCharacterNames.push(ch.name);
        } catch {
          // Skip if a reference image file is missing on disk
        }
      }
    }

    const prompt = buildShotImagePrompt({
      storyData,
      scene: targetScene,
      shot,
      characterRefs,
      referenceCharacterNames: provider === 'nvidia' ? [] : referenceCharacterNames,
    });

    const result = await generateImage({
      provider,
      model,
      prompt,
      negativePrompt: VISUAL_IMAGE_CONFIG.negativePrompt,
      width: VISUAL_IMAGE_CONFIG.shotVerticalSize.width,
      height: VISUAL_IMAGE_CONFIG.shotVerticalSize.height,
      referenceImages,
    });

    const fileName = `shot-${shot.shotNumber}.${result.ext}`;
    const fullPath = path.join(sceneDir, fileName);
    await fs.writeFile(fullPath, result.buffer);

    updatedShots.push({
      ...shot,
      imagePath: fullPath,
      imageMeta: {
        provider: result.provider,
        model: result.model,
        referenceCount: result.referenceImagesUsed ?? referenceImages.length,
        ...(result.referenceNote ? { referenceNote: result.referenceNote } : {}),
        generatedAt: new Date().toISOString(),
      },
    });
  }

  const updatedScene = {
    ...targetScene,
    shots: updatedShots,
  };

  const updatedScenes = [...scenes];
  updatedScenes[sceneIndex] = updatedScene;

  return {
    updatedStoryData: {
      ...storyData,
      characterRefs,
      scenes: updatedScenes,
      meta: {
        ...(storyData?.meta || {}),
        updatedAt: new Date().toISOString(),
      },
    },
    generatedShots: updatedShots,
  };
}
