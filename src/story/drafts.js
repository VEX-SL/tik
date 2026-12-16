import fs from 'node:fs/promises';
import path from 'node:path';

const DRAFTS_DIR = path.resolve(process.cwd(), 'drafts');

function slugify(text) {
  return String(text || 'story')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'story';
}

export async function ensureDraftsDir() {
  await fs.mkdir(DRAFTS_DIR, { recursive: true });
}

export async function saveDraft(storyData, customName = '') {
  await ensureDraftsDir();
  const baseName = slugify(customName || storyData?.story?.title);
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const fileName = `${baseName}_${timestamp}.json`;
  const filePath = path.join(DRAFTS_DIR, fileName);

  await fs.writeFile(filePath, JSON.stringify(storyData, null, 2), 'utf-8');
  return { fileName, filePath };
}

export async function updateDraft(filePath, storyData) {
  await fs.writeFile(filePath, JSON.stringify(storyData, null, 2), 'utf-8');
  return filePath;
}

export async function listDrafts() {
  await ensureDraftsDir();
  const entries = await fs.readdir(DRAFTS_DIR);
  const jsonFiles = entries.filter((f) => f.endsWith('.json')).sort().reverse();

  const drafts = [];
  for (const fileName of jsonFiles) {
    const filePath = path.join(DRAFTS_DIR, fileName);
    try {
      const raw = await fs.readFile(filePath, 'utf-8');
      const data = JSON.parse(raw);
      drafts.push({
        fileName,
        filePath,
        title: data?.story?.title || fileName,
        genre: data?.story?.genre || 'Unknown',
        partsCount: Array.isArray(data?.parts) ? data.parts.length : 0,
        charactersCount: Array.isArray(data?.characters) ? data.characters.length : 0,
        provider: data?.meta?.provider || 'unknown',
        model: data?.meta?.model || 'unknown',
        data,
      });
    } catch {
      // Skip malformed JSON files
    }
  }
  return drafts;
}