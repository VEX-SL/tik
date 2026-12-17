import { VISUAL_IMAGE_CONFIG } from './config.js';

export function buildCharacterRefPrompt(character) {
  const appearance = character?.manhwaVisualPrompt || character?.personality || character?.name;
  return [
    VISUAL_IMAGE_CONFIG.storyStyle,
    `Create one clean, centered, full-body character reference of ${character.name} (${character.role}).`,
    `Keep these identity-defining features and outfit exact: ${appearance}.`,
    'Single person only, facing forward in a relaxed neutral pose, entire figure visible, plain light neutral background, consistent proportions and colors. This is a reference portrait, not a multi-panel character sheet.',
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildShotImagePrompt({
  storyData,
  scene,
  shot,
  characterRefs = {},
  referenceCharacterNames = [],
}) {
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
    referenceCharacterNames.length
      ? `Identity references: ${referenceCharacterNames.map((name, index) => `input image ${index} is the approved design for ${name}`).join('; ')}. Preserve their recognizable faces, hair, proportions, and outfit designs; change only pose, expression, and framing as required by this shot.`
      : '',
    shot.facialExpression ? `Expression: ${shot.facialExpression}.` : '',
    shot.actionAndBodyLanguage ? `Action: ${shot.actionAndBodyLanguage}.` : '',
    shot.visualPromptManhwa ? `Scene details: ${shot.visualPromptManhwa}.` : '',
    'One coherent cinematic frame, no collage, inset portrait, border, text, speech bubbles, or glowing aura.',
  ]
    .filter(Boolean)
    .join(' ');
}
