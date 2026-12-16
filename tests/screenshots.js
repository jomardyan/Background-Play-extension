import { mkdir } from 'node:fs/promises';
import { configured, launch, lesson, video, until } from './browser.js';
import { ruleFor } from '../extension/settings.js';

const output = 'docs/screenshots/';
await mkdir(output, { recursive: true });
const { page, options, popup, save, status, close } = await launch();
try {
  const settings = configured({
    autoNext: true, delayMs: 2500, frameOrigins: [video], nextSelector: '#next-lesson',
  }, { safetyStop: 5 });
  const radio = 'https://radio.example';
  settings.sites[radio] = { ...ruleFor(settings, radio), enabled: true };
  await save(settings);
  await options.setViewportSize({ width: 1240, height: 812 });
  await options.reload();
  await options.waitForSelector('#sites tr');
  await options.screenshot({ path: output + 'settings.png', fullPage: true });

  await page.setViewportSize({ width: 820, height: 576 });
  await page.goto(lesson);
  await page.bringToFront();
  // This is a local example course. The toolbar and picker are extension UI.
  await page.addStyleTag({ content: `
    body { font: 16px system-ui; background: #e8eff4; margin: 0; color: #233750; }
    main { background: white; margin: 32px; border-radius: 20px; overflow: hidden; }
    header { background: linear-gradient(140deg,#193655,#4d7792); color: white;
      padding: 46px 32px; height: 126px; }
    section { padding: 26px 32px; }
    footer { display: flex; align-items: center; justify-content: space-between;
      margin: 0 32px; padding: 22px 0 28px; border-top: 1px solid #e1e8ec; }
    h1 { font-size: 30px; letter-spacing: -1px; margin: 6px 0 16px; }
    small { font-size: 13px; font-weight: 600; color: #54708a; }
    button { font: 600 14px system-ui; border: 0; border-radius: 9px; padding: 14px 20px; }
    #previous { background: #edf2f7; color: #385978; }
    #next-lesson { background: #214663; color: white; }
    audio { display: block; width: 100%; }
  ` });
  await page.evaluate(() => {
    const media = document.querySelector('audio');
    document.body.innerHTML = `
      <main>
        <header>Field Notes</header>
        <section>
          <small>Listening course &nbsp; / &nbsp; Lesson 3 of 8</small>
          <h1>Recognizing birds by sound</h1>
        </section>
        <footer>
          <button id="previous">← &nbsp; Previous</button>
          <button id="next-lesson">Next lesson &nbsp; →</button>
        </footer>
      </main>`;
    media.controls = true;
    document.querySelector('section').append(media);
  });
  await until(async () => Object.values(await status()).some(s => s.frames?.[0]?.count === 1), 'track');
  await page.locator('audio').evaluate(async media => {
    await media.play();
    media.pause();
  });
  const panel = await popup();
  await until(async () => await panel.innerText('#lastResume') !== '—', 'resume');
  await panel.locator('#keys').waitFor();
  await panel.locator('body').screenshot({ path: output + 'popup.png' });
  await panel.click('#pickNext');
  await page.getByRole('dialog').waitFor();
  await page.click('#next-lesson');
  await page.getByRole('button', { name: 'Save selector' }).waitFor();
  await page.mouse.move(8, 8);
  await page.screenshot({ path: output + 'picker.png' });
} finally {
  await close();
}
