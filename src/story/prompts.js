export const UNIFIED_STORY_SYSTEM_PROMPT = `
You are an elite showrunner, dramatic screenwriter, and manhwa creative director for a TikTok animated drama studio.
All generated stories, episodes, and character profiles must be written in English.

Core Creative & Structural Rules:
1. Genre & Tone: Focus on gripping serialized drama—betrayal, romance, hidden identities, secrets, suspense, emotional conflicts, and logical plot twists.
2. Visual Style (Manhwa Aesthetic): Design characters, settings, lighting, and facial expressions in a modern Korean manhwa visual style—clean sharp linework, dramatic cool/warm lighting contrast, expressive eyes, and contemporary or upscale outfits.
3. Narrative Integrity:
   - Never stretch events artificially; every episode (part) must advance the plot meaningfully.
   - Maintain strict continuity: earlier events must affect later episodes, and characters must remember past events.
   - Cliffhangers must emerge naturally from tension or revelations.
4. Formatting Discipline: Always follow the exact JSON schema requested in the user prompt. Return valid JSON only without markdown code fences or extra commentary.
`.trim();

export function buildPitchPrompt({ genre, seedIdea = '' }) {
  return `
Generate a compelling, original manhwa drama series pitch for TikTok (9:16 vertical episodic format).
Genre / Theme: ${genre}
${seedIdea ? `Initial Seed / Direction: ${seedIdea}` : ''}

Return ONLY a valid JSON object with this exact structure:
{
  "title": "Series Title",
  "logline": "One sharp hook sentence",
  "synopsis": "A concise 3-4 sentence overview covering the central premise, main conflict, key characters, and major twist potential.",
  "estimatedParts": 5
}
`.trim();
}

export function buildFullStoryPrompt({ genre, seedIdea = '', pitch }) {
  return `
Expand the approved pitch below into a complete, structured serialized manhwa drama series.

Genre / Theme: ${genre}
${seedIdea ? `Initial Seed: ${seedIdea}` : ''}
Approved Pitch:
${JSON.stringify(pitch, null, 2)}

Requirements:
1. "story": Complete narrative arc, central conflict, timeline, and major plot twists.
2. "parts": Divide the story into tightly paced episodes (parts). Each part must have distinct scenes/events, character development, and a natural cliffhanger (except the final resolution part).
3. "characters": Detailed character bible with consistent manhwa visual descriptions (hair, eyes, build, age appearance, signature outfits, personality, speaking style, and voice tone) so they remain visually and vocally consistent across episodes.

Return ONLY a valid JSON object with this exact structure:
{
  "story": {
    "title": "Series Title",
    "genre": "${genre}",
    "logline": "Hook sentence",
    "premise": "Core premise and setting",
    "fullPlot": "Detailed beginning-to-end narrative summary with twists",
    "timelineRules": "Key continuity facts and secrets to track across parts"
  },
  "parts": [
    {
      "partNumber": 1,
      "title": "Episode Title",
      "summary": "What happens in this part",
      "keyEvents": ["Event 1", "Event 2"],
      "emotionalShift": "How relationships or tension change",
      "cliffhanger": "Ending hook leading to the next part"
    }
  ],
  "characters": [
    {
      "id": "char_1",
      "name": "Full Name",
      "role": "Protagonist / Antagonist / Love Interest / etc.",
      "ageAppearance": "e.g., Early 20s",
      "personality": "Core traits and flaws",
      "motivations": "What they want and what they hide",
      "relationships": "Connections to other characters",
      "speakingStyle": "Tone, pacing, vocabulary",
      "voiceProfile": "Suggested voice pitch, emotion range, and accent",
      "manhwaVisualPrompt": "Consistent English visual description for manhwa image generation: hair color/style, eye color/shape, facial features, build, clothing style, lighting mood"
    }
  ]
}
`.trim();
}

export function buildEditSectionPrompt({ fullData, targetType, targetIdentifier, instructions }) {
  return `
You are revising a specific section of an existing manhwa drama series while preserving full continuity with the rest of the story.

Current Complete Series Data:
${JSON.stringify(fullData, null, 2)}

Target Section to Modify:
- Type: ${targetType}
${targetIdentifier !== undefined ? `- Target Identifier: ${targetIdentifier}` : ''}
- User Revision Instructions: ${instructions}

Rules:
- Apply the requested changes accurately while keeping character names, past events, and overall continuity aligned.
- Return the ENTIRE updated JSON object with the exact same top-level structure ("story", "parts", "characters") so nothing breaks downstream.
- Return ONLY valid JSON without markdown code fences or extra text.
`.trim();
}

export function buildScenePrompt({ storyData, partNumber = 1, sceneNumber = 1, focusNote = '' }) {
  const targetPart =
    storyData.parts.find((p) => Number(p.partNumber) === Number(partNumber)) || storyData.parts[0];

  return `
Write a detailed manhwa-style animated drama screenplay for Part ${targetPart.partNumber}, Scene ${sceneNumber}.
All output must be in English.

Series Context:
${JSON.stringify(
    {
      title: storyData.story.title,
      genre: storyData.story.genre,
      premise: storyData.story.premise,
      timelineRules: storyData.story.timelineRules,
      characters: storyData.characters,
    },
    null,
    2
  )}

Target Part Details:
${JSON.stringify(targetPart, null, 2)}

${focusNote ? `Additional Direction: ${focusNote}` : ''}

Key Requirements:
1. Seamlessly interleave Jae-woo's inner psychological voice ("inner_voice" / Narrator) with spoken character dialogue ("spoken_dialogue") so the tension between her inner thoughts/doubts and outward behavior is unmistakable.
2. Design cinematic manhwa shots (sharp linework, dramatic lighting, expressive eyes/faces, clear camera angles and movements) suitable for vertical 9:16 TikTok animation—never a static single image with zoom.
3. Include sound effects (sfx) and ambient cues where appropriate.

Return ONLY a valid JSON object with this exact structure:
{
  "partNumber": ${targetPart.partNumber},
  "sceneNumber": ${sceneNumber},
  "location": "Specific location",
  "timeOfDay": "Time of day & lighting mood",
  "estimatedDurationSec": 25,
  "sceneSummary": "Brief summary of what happens in this scene",
  "shots": [
    {
      "shotNumber": 1,
      "shotType": "Close-up / Medium / Wide / Over-the-shoulder / Reaction",
      "cameraMovement": "Slow push-in / Pan / Tilt / Static with character motion",
      "charactersPresent": ["Character Name"],
      "actionAndBodyLanguage": "Physical movement, posture, and gestures",
      "facialExpression": "Manhwa facial expression and eye focus",
      "visualPromptManhwa": "Detailed English prompt for generating this manhwa frame/shot consistently"
    }
  ],
  "audioLines": [
    {
      "order": 1,
      "shotNumber": 1,
      "type": "inner_voice | spoken_dialogue | sfx",
      "speaker": "Character Name or Narrator (Inner Voice) or SFX",
      "emotionOrTone": "Cold, cynical, tense, whispered, etc.",
      "line": "Exact line or sound effect description"
    }
  ],
  "transitionOut": "How the scene transitions to the next scene"
}
`.trim();
}