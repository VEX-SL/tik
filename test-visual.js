import 'dotenv/config';
import { listDrafts, updateDraft } from './src/story/drafts.js';
import {
  generateCharacterReferences,
  generateSceneShotImages,
} from './src/visual/images/index.js';

function reportError(err) {
  console.error('Visual pipeline error:', err?.message || err);
  if (err instanceof AggregateError) {
    for (const providerError of err.errors) {
      console.error(`  - ${providerError?.message || providerError}`);
    }
  }
}

async function main() {
  try {
    const drafts = await listDrafts();
    const targetDraft = drafts.find((draft) => draft.fileName.includes('veil-of-lies')) || drafts[0];
    if (!targetDraft) throw new Error('No draft found');

    console.log(`Draft: ${targetDraft.fileName}`);
    console.log('1) Generating character references...');
    const characterRefs = await generateCharacterReferences({ storyData: targetDraft.data });

    console.log('2) Generating Part 1, Scene 1 shot images...');
    const { updatedStoryData, generatedShots } = await generateSceneShotImages({
      storyData: targetDraft.data,
      partNumber: 1,
      sceneNumber: 1,
      characterRefs,
    });

    await updateDraft(targetDraft.filePath, updatedStoryData);
    console.log('Done! Generated shots:');
    for (const shot of generatedShots) console.log(`- Shot ${shot.shotNumber}: ${shot.imagePath}`);
  } catch (err) {
    reportError(err);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  reportError(err);
  process.exitCode = 1;
});
