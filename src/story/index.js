import { DEFAULT_MODELS, SUPPORTED_PROVIDERS, generateText, resolveModel } from '../ai/index.js';
import {
  UNIFIED_STORY_SYSTEM_PROMPT,
  buildEditSectionPrompt,
  buildFullStoryPrompt,
  buildPitchPrompt,
  buildScenePrompt,
} from './prompts.js';
import { extractJson, normalizeFullStory, normalizePitch, normalizeScene } from './parser.js';
import { listDrafts, saveDraft, updateDraft } from './drafts.js';

export async function pitchIdeasAcrossProviders({
  genre,
  seedIdea = '',
  providers = SUPPORTED_PROVIDERS,
  customModels = {},
}) {
  const prompt = buildPitchPrompt({ genre, seedIdea });

  const tasks = providers.map(async (provider) => {
    const model = resolveModel(provider, customModels[provider]);
    try {
      const res = await generateText({
        provider: activeProvider,
        model: activeModel,
        systemPrompt: UNIFIED_STORY_SYSTEM_PROMPT,
        prompt,
        temperature: 0.75,
        maxTokens: 8192,
        allowFallback: true,
      });
      const parsed = extractJson(res.text);
      return {
        ok: true,
        pitch: normalizePitch(parsed, { provider, model: res.model }),
      };
    } catch (error) {
      return {
        ok: false,
        provider,
        model,
        error: error.message,
      };
    }
  });

  return Promise.all(tasks);
}

export async function generateFullStory({
  provider = 'google',
  model,
  genre,
  seedIdea = '',
  pitch,
}) {
  const resolvedModel = resolveModel(provider, model);
  const prompt = buildFullStoryPrompt({ genre, seedIdea, pitch });

  const res = await generateText({
    provider,
    model: resolvedModel,
    systemPrompt: UNIFIED_STORY_SYSTEM_PROMPT,
    prompt,
    temperature: 0.75,
    maxTokens: 8192,
  });

  const parsed = extractJson(res.text);
  return normalizeFullStory(parsed, { provider, model: res.model });
}

export async function reviseStorySection({
  fullData,
  targetType, // 'story' | 'part' | 'character'
  targetIdentifier, // e.g., partNumber or character id/name
  instructions,
  provider,
  model,
}) {
  const activeProvider = provider || fullData?.meta?.provider || 'google';
  const activeModel = resolveModel(
    activeProvider,
    model || (provider ? undefined : fullData?.meta?.model)
  );

  const prompt = buildEditSectionPrompt({
    fullData,
    targetType,
    targetIdentifier,
    instructions,
  });

  const res = await generateText({
    provider: activeProvider,
    model: activeModel,
    systemPrompt: UNIFIED_STORY_SYSTEM_PROMPT,
    prompt,
    temperature: 0.7,
    maxTokens: 8192,
  });

  const parsed = extractJson(res.text);
  const revised = normalizeFullStory(parsed, { provider: activeProvider, model: res.model });

  // Preserve existing scenes if the model omitted them during a story/part/character edit
  if (Array.isArray(fullData?.scenes) && fullData.scenes.length > 0 && (!revised.scenes || revised.scenes.length === 0)) {
    revised.scenes = fullData.scenes;
  }

  return revised;
}

export async function generateSceneScript({
  fullData,
  partNumber = 1,
  sceneNumber = 1,
  focusNote = '',
  provider,
  model,
}) {
  const activeProvider = provider || fullData?.meta?.provider || 'google';
  const activeModel = resolveModel(
    activeProvider,
    model || (provider ? undefined : fullData?.meta?.model)
  );

  const prompt = buildScenePrompt({
    storyData: fullData,
    partNumber,
    sceneNumber,
    focusNote,
  });

  const res = await generateText({
    provider: activeProvider,
    model: activeModel,
    systemPrompt: UNIFIED_STORY_SYSTEM_PROMPT,
    prompt,
    temperature: 0.75,
    maxTokens: 8192,
  });

  const parsed = extractJson(res.text);
  const normalizedScene = normalizeScene(parsed, partNumber, sceneNumber);

  const existingScenes = Array.isArray(fullData?.scenes) ? fullData.scenes : [];
  const filteredScenes = existingScenes.filter(
    (sc) =>
      !(
        Number(sc.partNumber) === normalizedScene.partNumber &&
        Number(sc.sceneNumber) === normalizedScene.sceneNumber
      )
  );

  const updatedStoryData = {
    ...fullData,
    meta: {
      ...(fullData?.meta || {}),
      updatedAt: new Date().toISOString(),
    },
    scenes: [...filteredScenes, normalizedScene],
  };

  return {
    updatedStoryData,
    scene: normalizedScene,
  };
}

export { DEFAULT_MODELS, SUPPORTED_PROVIDERS, listDrafts, saveDraft, updateDraft };