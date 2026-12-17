import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
import { artwork } from './artwork.js';
import { screenshots } from './screens.js';

const browser = await chromium.launch({ channel: 'chromium' });
try {
  const canvas = await browser.newPage();
  await mkdir('store/artwork', { recursive: true });
  await artwork(canvas);
  for (const lang of ['en', 'pl']) {
    await mkdir('store/screenshots/' + lang, { recursive: true });
    await screenshots(canvas, lang);
  }
} finally {
  await browser.close();
}
