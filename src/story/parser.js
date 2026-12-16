export function extractJson(rawText) {
  if (!rawText || typeof rawText !== 'string') {
    throw new Error('Model returned empty or non-string content.');
  }

  let cleaned = rawText.trim();

  // Remove markdown fences if a model still wraps output in ```json ... ```
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const sliced = cleaned.slice(firstBrace, lastBrace + 1);
      return JSON.parse(sliced);
    }
    throw new Error('Failed to parse JSON from model response.');
  }
}

export function normalizePitch(rawObj, meta = {}) {
  return {
    provider: meta.provider || 'unknown',
    model: meta.model || 'unknown',
    title: String(rawObj?.title || 'Untitled Manhwa Drama').trim(),
    logline: String(rawObj?.logline || '').trim(),
    synopsis: String(rawObj?.synopsis || '').trim(),
    estimatedParts: Number(rawObj?.estimatedParts) || 5,
  };
}

export function normalizeFullStory(rawObj, meta = {}) {
  if (!rawObj?.story || !Array.isArray(rawObj?.parts) || !Array.isArray(rawObj?.characters)) {
    throw new Error('Invalid story structure: missing "story", "parts", or "characters".');
  }

  return {
    meta: {
      provider: meta.provider || 'unknown',
      model: meta.model || 'unknown',
      updatedAt: new Date().toISOString(),
    },
    story: {
      title: String(rawObj.story.title || 'Untitled Series').trim(),
      genre: String(rawObj.story.genre || '').trim(),
      logline: String(rawObj.story.logline || '').trim(),
      premise: String(rawObj.story.premise || '').trim(),
      fullPlot: String(rawObj.story.fullPlot || '').trim(),
      timelineRules: String(rawObj.story.timelineRules || '').trim(),
    },
    parts: rawObj.parts.map((part, idx) => ({
      partNumber: Number(part.partNumber) || idx + 1,
      title: String(part.title || `Part ${idx + 1}`).trim(),
      summary: String(part.summary || '').trim(),
      keyEvents: Array.isArray(part.keyEvents) ? part.keyEvents.map(String) : [],
      emotionalShift: String(part.emotionalShift || '').trim(),
      cliffhanger: String(part.cliffhanger || '').trim(),
    })),
    characters: rawObj.characters.map((char, idx) => ({
      id: String(char.id || `char_${idx + 1}`).trim(),
      name: String(char.name || `Character ${idx + 1}`).trim(),
      role: String(char.role || '').trim(),
      ageAppearance: String(char.ageAppearance || '').trim(),
      personality: String(char.personality || '').trim(),
      motivations: String(char.motivations || '').trim(),
      relationships: String(char.relationships || '').trim(),
      speakingStyle: String(char.speakingStyle || '').trim(),
      voiceProfile: String(char.voiceProfile || '').trim(),
      manhwaVisualPrompt: String(char.manhwaVisualPrompt || '').trim(),
    })),
  };
}

export function normalizeScene(rawScene, partNumber = 1, sceneNumber = 1) {
  return {
    partNumber: Number(rawScene?.partNumber) || Number(partNumber),
    sceneNumber: Number(rawScene?.sceneNumber) || Number(sceneNumber),
    location: String(rawScene?.location || '').trim(),
    timeOfDay: String(rawScene?.timeOfDay || '').trim(),
    estimatedDurationSec: Number(rawScene?.estimatedDurationSec) || 20,
    sceneSummary: String(rawScene?.sceneSummary || '').trim(),
    shots: Array.isArray(rawScene?.shots)
      ? rawScene.shots.map((sh, idx) => ({
          shotNumber: Number(sh.shotNumber) || idx + 1,
          shotType: String(sh.shotType || 'Medium').trim(),
          cameraMovement: String(sh.cameraMovement || '').trim(),
          charactersPresent: Array.isArray(sh.charactersPresent) ? sh.charactersPresent.map(String) : [],
          actionAndBodyLanguage: String(sh.actionAndBodyLanguage || '').trim(),
          facialExpression: String(sh.facialExpression || '').trim(),
          visualPromptManhwa: String(sh.visualPromptManhwa || '').trim(),
        }))
      : [],
    audioLines: Array.isArray(rawScene?.audioLines)
      ? rawScene.audioLines.map((al, idx) => ({
          order: Number(al.order) || idx + 1,
          shotNumber: Number(al.shotNumber) || 1,
          type: String(al.type || 'spoken_dialogue').trim(),
          speaker: String(al.speaker || '').trim(),
          emotionOrTone: String(al.emotionOrTone || '').trim(),
          line: String(al.line || '').trim(),
        }))
      : [],
    transitionOut: String(rawScene?.transitionOut || '').trim(),
  };
}