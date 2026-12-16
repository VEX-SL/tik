import { VISUAL_IMAGE_CONFIG } from './config.js';

export function buildCharacterRefPrompt(character) {
  const appearance = character?.manhwaVisualPrompt || character?.personality || character?.name;
  return [
    VISUAL_IMAGE_CONFIG.storyStyle,
    `Character design sheet for ${character.name} (${character.role}).`,
    `Consistent features and outfit: ${appearance}.`,
    'Clean single-frame pose, consistent proportions and colors.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildShotImagePrompt({ storyData, scene, shot, characterRefs = {} }) {
  const characters = Array.isArray(storyData?.characters) ? storyData.characters : [];
  const presentNames = Array.isArray(shot?.charactersPresent) ? shot.charactersPresent : [];

  const matchedChars = characters.filter((ch) =>
    presentNames.some(
      (name) =>
        ch.name.toLowerCase().includes(String(name).toLowerCase()) ||
        String(name).toLowerCase().includes(ch.name.toLowerCase().split(' ')[0])
    )
  );

  const charDescriptions = matchedChars
    .map((ch) => `${ch.name}: ${ch.manhwaVisualPrompt || ch.personality}`)
    .join(' | ');

  return [
    VISUAL_IMAGE_CONFIG.storyStyle,
    '9:16 vertical manhwa panel.',
    `Location: ${scene.location} (${scene.timeOfDay}).`,
    `Shot: ${shot.shotType}, camera: ${shot.cameraMovement}.`,
    charDescriptions ? `Characters: ${charDescriptions}.` : '',
    shot.facialExpression ? `Expression: ${shot.facialExpression}.` : '',
    shot.actionAndBodyLanguage ? `Action: ${shot.actionAndBodyLanguage}.` : '',
    shot.visualPromptManhwa ? `Scene details: ${shot.visualPromptManhwa}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}