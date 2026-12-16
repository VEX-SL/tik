import * as p from '@clack/prompts';
import {
  DEFAULT_MODELS,
  SUPPORTED_PROVIDERS,
  generateFullStory,
  generateSceneScript,
  listDrafts,
  pitchIdeasAcrossProviders,
  reviseStorySection,
  saveDraft,
  updateDraft,
} from './index.js';

function handleCancel(value) {
  if (p.isCancel(value)) {
    p.cancel('Operation cancelled.');
    process.exit(0);
  }
}

function displayStorySummary(storyData) {
  const { story, parts, characters, scenes = [], meta } = storyData;
  p.note(
    [
      `Title: ${story.title}`,
      `Genre: ${story.genre} | Source: ${meta.provider} (${meta.model})`,
      `Logline: ${story.logline}`,
      ``,
      `Premise: ${story.premise}`,
      ``,
      `Parts (${parts.length}):`,
      ...parts.map((pt) => `  • Part ${pt.partNumber}: ${pt.title} — ${pt.summary}`),
      ``,
      `Characters (${characters.length}):`,
      ...characters.map((ch) => `  • ${ch.name} (${ch.role}) — ${ch.personality}`),
      ``,
      `Generated Scenes: ${scenes.length}`,
    ].join('\n'),
    'Generated Story Overview'
  );
}

function displaySceneDetails(scene) {
  p.note(
    [
      `Location: ${scene.location} (${scene.timeOfDay}) | ~${scene.estimatedDurationSec}s`,
      `Summary: ${scene.sceneSummary}`,
      ``,
      `Shots (${scene.shots.length}):`,
      ...scene.shots.map(
        (s) =>
          `  [Shot ${s.shotNumber}] ${s.shotType} (${s.cameraMovement}) — ${s.facialExpression}\n    Visual: ${s.visualPromptManhwa}`
      ),
      ``,
      `Audio & Inner Voice Blend (${scene.audioLines.length}):`,
      ...scene.audioLines.map(
        (a) => `  #${a.order} [Shot ${a.shotNumber}] [${a.type.toUpperCase()}] ${a.speaker} (${a.emotionOrTone}): "${a.line}"`
      ),
      ``,
      `Transition Out: ${scene.transitionOut}`,
    ].join('\n'),
    `Part ${scene.partNumber} — Scene ${scene.sceneNumber} Screenplay`
  );
}

async function pickProviderAndModel(defaultProvider = 'google', defaultModel = '') {
  const provider = await p.select({
    message: 'Choose AI Provider:',
    initialValue: defaultProvider,
    options: SUPPORTED_PROVIDERS.map((prov) => ({
      value: prov,
      label: `${prov.toUpperCase()} (default: ${DEFAULT_MODELS[prov]})`,
    })),
  });
  handleCancel(provider);

  const customModel = await p.text({
    message: `Model ID for ${provider} (press Enter for default: ${defaultModel || DEFAULT_MODELS[provider]}):`,
    placeholder: defaultModel || DEFAULT_MODELS[provider],
    defaultValue: defaultModel || DEFAULT_MODELS[provider],
  });
  handleCancel(customModel);

  return { provider, model: customModel.trim() || DEFAULT_MODELS[provider] };
}

async function reviewAndEditLoop(initialStoryData, existingDraftPath = null) {
  let currentData = initialStoryData;
  let draftPath = existingDraftPath;

  while (true) {
    displayStorySummary(currentData);

    const action = await p.select({
      message: 'What would you like to do with this story?',
      options: [
        { value: 'generate_scene', label: 'Generate Scene Script (Part / Scene)' },
        { value: 'approve', label: 'Save & Finish Story Stage' },
        { value: 'edit_story', label: 'Edit Overall Story / Plot' },
        { value: 'edit_part', label: 'Edit a Specific Part (Episode)' },
        { value: 'edit_character', label: 'Edit a Specific Character' },
      ],
    });
    handleCancel(action);

    if (action === 'approve') {
      if (draftPath) {
        await updateDraft(draftPath, currentData);
        p.log.success(`Draft updated at: ${draftPath}`);
      } else {
        const saved = await saveDraft(currentData);
        draftPath = saved.filePath;
        p.log.success(`Story saved to: ${saved.filePath}`);
      }
      return { storyData: currentData, draftPath };
    }

    if (action === 'generate_scene') {
      const chosenPart = await p.select({
        message: 'Select which part this scene belongs to:',
        options: currentData.parts.map((pt) => ({
          value: pt.partNumber,
          label: `Part ${pt.partNumber}: ${pt.title}`,
        })),
      });
      handleCancel(chosenPart);

      const sceneNumInput = await p.text({
        message: 'Scene number:',
        defaultValue: '1',
        validate: (val) =>
          Number.isNaN(Number(val)) || Number(val) < 1 ? 'Enter a valid positive number' : undefined,
      });
      handleCancel(sceneNumInput);

      const focusNote = await p.text({
        message: 'Optional scene focus or mood note (leave empty for default):',
        placeholder: 'e.g., Opening scene showing Jae-woo discovering the text and her inner voice reacting',
        defaultValue: '',
      });
      handleCancel(focusNote);

      const modelChoice = await p.select({
        message: 'Which model should write this scene?',
        options: [
          {
            value: 'same',
            label: `Same model (${currentData.meta.provider} / ${currentData.meta.model})`,
          },
          {
            value: 'other',
            label: 'Choose another provider / model',
          },
        ],
      });
      handleCancel(modelChoice);

      let sceneProvider = currentData.meta.provider;
      let sceneModel = currentData.meta.model;

      if (modelChoice === 'other') {
        const picked = await pickProviderAndModel(sceneProvider);
        sceneProvider = picked.provider;
        sceneModel = picked.model;
      }

      const spinner = p.spinner();
      spinner.start(`Generating Part ${chosenPart}, Scene ${Number(sceneNumInput)}...`);
      try {
        const { updatedStoryData, scene } = await generateSceneScript({
          fullData: currentData,
          partNumber: chosenPart,
          sceneNumber: Number(sceneNumInput),
          focusNote: focusNote.trim(),
          provider: sceneProvider,
          model: sceneModel,
        });

        currentData = updatedStoryData;
        if (draftPath) {
          await updateDraft(draftPath, currentData);
        } else {
          const saved = await saveDraft(currentData);
          draftPath = saved.filePath;
        }

        spinner.stop('Scene generated and saved to draft!');
        displaySceneDetails(scene);
      } catch (err) {
        spinner.stop('Scene generation failed.');
        p.log.error(err.message);
      }
      continue;
    }

    let targetType = 'story';
    let targetIdentifier;

    if (action === 'edit_part') {
      targetType = 'part';
      const chosenPart = await p.select({
        message: 'Select which part to modify:',
        options: currentData.parts.map((pt) => ({
          value: pt.partNumber,
          label: `Part ${pt.partNumber}: ${pt.title}`,
          hint: pt.summary.slice(0, 60),
        })),
      });
      handleCancel(chosenPart);
      targetIdentifier = chosenPart;
    } else if (action === 'edit_character') {
      targetType = 'character';
      const chosenChar = await p.select({
        message: 'Select which character to modify:',
        options: currentData.characters.map((ch) => ({
          value: ch.id,
          label: `${ch.name} (${ch.role})`,
          hint: ch.personality.slice(0, 60),
        })),
      });
      handleCancel(chosenChar);
      targetIdentifier = chosenChar;
    }

    const instructions = await p.text({
      message: 'Describe what you want to change:',
      placeholder: 'e.g., Make the betrayal happen earlier and make his reaction colder',
      validate: (val) => (!val || !val.trim() ? 'Please enter revision instructions.' : undefined),
    });
    handleCancel(instructions);

    const modelChoice = await p.select({
      message: 'Which model should apply this edit?',
      options: [
        {
          value: 'same',
          label: `Same model (${currentData.meta.provider} / ${currentData.meta.model})`,
        },
        {
          value: 'other',
          label: 'Choose another provider / model',
        },
      ],
    });
    handleCancel(modelChoice);

    let editProvider = currentData.meta.provider;
    let editModel = currentData.meta.model;

    if (modelChoice === 'other') {
      const picked = await pickProviderAndModel(editProvider);
      editProvider = picked.provider;
      editModel = picked.model;
    }

    const spinner = p.spinner();
    spinner.start(`Revising ${targetType} using ${editProvider} (${editModel})...`);
    try {
      currentData = await reviseStorySection({
        fullData: currentData,
        targetType,
        targetIdentifier,
        instructions: instructions.trim(),
        provider: editProvider,
        model: editModel,
      });
      spinner.stop('Revision applied successfully!');
    } catch (err) {
      spinner.stop('Revision failed.');
      p.log.error(err.message);
    }
  }
}

export async function runStoryStudioCLI() {
  p.intro('AI Animated Manhwa Drama Studio — Story Engine');

  const startMode = await p.select({
    message: 'How do you want to start?',
    options: [
      { value: 'new', label: 'Create a New Story (Pitch across 3 AI providers)' },
      { value: 'draft', label: 'Load an Existing Draft' },
    ],
  });
  handleCancel(startMode);

  if (startMode === 'draft') {
    const drafts = await listDrafts();
    if (drafts.length === 0) {
      p.log.warn('No saved drafts found. Switching to creating a new story...');
    } else {
      const selectedDraft = await p.select({
        message: 'Select a saved draft:',
        options: drafts.map((d) => ({
          value: d,
          label: `${d.title} [${d.genre}]`,
          hint: `${d.partsCount} parts, ${d.charactersCount} chars (${d.provider})`,
        })),
      });
      handleCancel(selectedDraft);
      return reviewAndEditLoop(selectedDraft.data, selectedDraft.filePath);
    }
  }

  let acceptedPitches = [];
  let genre = '';
  let seedIdea = '';

  while (acceptedPitches.length === 0) {
    genre = await p.text({
      message: 'Enter the drama genre / theme:',
      placeholder: 'e.g., Betrayal, Secret Identity, CEO Romance, Revenge',
      defaultValue: genre || 'Betrayal, Secret Identity & Emotional Romance',
    });
    handleCancel(genre);

    seedIdea = await p.text({
      message: 'Optional initial idea or twist (leave empty to let AI invent freely):',
      placeholder: 'e.g., She discovers that he secretly ruined her family company',
      defaultValue: seedIdea,
    });
    handleCancel(seedIdea);

    const spinner = p.spinner();
    spinner.start('Generating story pitches from Groq, Google, and OpenRouter...');
    const results = await pitchIdeasAcrossProviders({ genre, seedIdea });
    spinner.stop('Pitches received!');

    const successful = results.filter((r) => r.ok).map((r) => r.pitch);
    const failed = results.filter((r) => !r.ok);

    for (const f of failed) {
      p.log.warn(`[${f.provider}] failed: ${f.error}`);
    }

    if (successful.length === 0) {
      p.log.error('All providers failed to generate a pitch. Check your API keys or models.');
      process.exit(1);
    }

    for (const pitch of successful) {
      p.note(
        `Logline: ${pitch.logline}\n\n${pitch.synopsis}\n\nEstimated Parts: ${pitch.estimatedParts}`,
        `[${pitch.provider.toUpperCase()} — ${pitch.model}] ${pitch.title}`
      );
    }

    const takeResult = await p.select({
      message: 'Do you want to take one or more of these ideas?',
      options: [
        { value: 'yes', label: 'Yes (Select one or multiple models)' },
        { value: 'no', label: 'No (Regenerate or change idea)' },
      ],
    });
    handleCancel(takeResult);

    if (takeResult === 'yes') {
      const selected = await p.multiselect({
        message: 'Select the idea(s) you want to expand (Space to select, Enter to confirm):',
        options: successful.map((pitch) => ({
          value: pitch,
          label: `[${pitch.provider.toUpperCase()}] ${pitch.title}`,
          hint: pitch.logline.slice(0, 65),
        })),
        required: true,
      });
      handleCancel(selected);
      acceptedPitches = selected;
    }
  }

  const generatedStories = [];
  for (const pitch of acceptedPitches) {
    const spinner = p.spinner();
    spinner.start(`Expanding "${pitch.title}" using ${pitch.provider} (${pitch.model})...`);
    try {
      const fullStory = await generateFullStory({
        provider: pitch.provider,
        model: pitch.model,
        genre,
        seedIdea,
        pitch,
      });
      spinner.stop(`Completed "${fullStory.story.title}" from ${pitch.provider}!`);
      generatedStories.push(fullStory);
    } catch (err) {
      spinner.stop(`Failed expanding pitch from ${pitch.provider}.`);
      p.log.error(err.message);
    }
  }

  if (generatedStories.length === 0) {
    p.log.error('Could not generate full story details from selected pitches.');
    process.exit(1);
  }

  let primaryStory = generatedStories[0];
  let primaryDraftPath = null;

  if (generatedStories.length > 1) {
    const chosenPrimary = await p.select({
      message: 'You generated multiple full stories. Which one do you want to work on now?',
      options: generatedStories.map((st) => ({
        value: st,
        label: `[${st.meta.provider.toUpperCase()}] ${st.story.title}`,
        hint: `${st.parts.length} parts | ${st.story.logline.slice(0, 55)}`,
      })),
    });
    handleCancel(chosenPrimary);
    primaryStory = chosenPrimary;

    const otherStories = generatedStories.filter((st) => st !== primaryStory);
    const saveOthers = await p.select({
      message: 'Do you want to save another generated story as a Draft for later?',
      options: [
        { value: 'yes', label: 'Yes' },
        { value: 'no', label: 'No' },
      ],
    });
    handleCancel(saveOthers);

    if (saveOthers === 'yes') {
      const toSave =
        otherStories.length === 1
          ? otherStories
          : await p.multiselect({
              message: 'Select which other story/stories to save as Drafts:',
              options: otherStories.map((st) => ({
                value: st,
                label: `[${st.meta.provider.toUpperCase()}] ${st.story.title}`,
              })),
              required: true,
            });
      handleCancel(toSave);

      for (const st of toSave) {
        const saved = await saveDraft(st);
        p.log.info(`Saved secondary draft: ${saved.fileName}`);
      }
    }
  }

  return reviewAndEditLoop(primaryStory, primaryDraftPath);
}

const isDirectRun =
  typeof process.argv[1] === 'string' &&
  (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` ||
    process.argv[1].endsWith('cli.js'));

if (isDirectRun) {
  runStoryStudioCLI().then(() => {
    p.outro('Story stage completed!');
  });
}