import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { configured, launch, lesson, until } from './browser.js';

async function openLesson(t) {
  const browser = await launch();
  t.after(browser.close);
  t.after(() => assert.deepEqual(browser.errors, []));
  await browser.save(configured());
  await browser.page.goto(lesson);
  await browser.page.bringToFront();

  async function frame() {
    const state = Object.values(await browser.status()).find(entry => entry.origin === lesson);
    return state?.frames[0];
  }
  await until(async () => (await frame())?.count === 1, 'initial audio hook');
  return { ...browser, frame };
}

test('resumes site pauses, ignores synthetic input and honors trusted pointer and key pauses', async t => {
  const { page, status } = await openLesson(t);
  const audio = page.locator('#audio');
  await audio.evaluate(async media => {
    await media.play();
    window.dispatchEvent(new PointerEvent('pointerdown'));
    window.dispatchEvent(new KeyboardEvent('keydown'));
    media.pause();
  });
  await until(async () => Object.values(await status()).some(state => state.lastResume > 0),
    'successful resume');
  assert.equal(await audio.evaluate(media => media.paused), false);

  await page.click('#pause');
  await sleep(350); // Allow more than the guard's 150 ms resume delay.
  assert.equal(await audio.evaluate(media => media.paused), true);
  for (const key of ['k', 'MediaPlayPause']) {
    await sleep(800); // Let the previous 1 s input window expire.
    await audio.evaluate(async media => {
      await media.play();
      window.addEventListener('keydown', event => {
        event.preventDefault();
        media.pause();
      }, { once: true });
    });
    await page.keyboard.press(key);
    await sleep(350);
    assert.equal(await audio.evaluate(media => media.paused), true, key);
  }
});

test('tracks inserted video and late shadow roots, then releases removed media', async t => {
  const { page, frame } = await openLesson(t);
  await page.evaluate(() => {
    const video = document.createElement('video');
    video.src = document.querySelector('#audio').src;
    document.body.append(video, document.createElement('player-shell'));
  });
  await until(async () => (await frame()).count === 2, 'dynamic video');
  // Attaching an open root to a preexisting host does not notify the document observer.
  await page.evaluate(() => {
    const shadow = document.querySelector('player-shell').attachShadow({ mode: 'open' });
    shadow.append(document.querySelector('#audio').cloneNode());
  });
  await until(async () => (await frame()).count === 3, 'shadow audio');
  for (const selector of ['video', 'player-shell audio']) {
    const target = page.locator(selector);
    await target.evaluate(async media => {
      await media.play();
      media.pause();
    });
    await until(() => target.evaluate(media => !media.paused), 'resume ' + selector);
  }
  await page.evaluate(() => {
    document.querySelector('video').remove();
    document.querySelector('player-shell').remove();
  });
  await until(async () => (await frame()).count === 1, 'detached media cleanup');
});

test('the sixth site pause triggers a warning and ends the play/pause loop', async t => {
  const { page, frame, popup } = await openLesson(t);
  await page.evaluate(() => {
    const audio = document.querySelector('audio');
    window.plays = 0;
    audio.addEventListener('playing', () => {
      window.plays++;
      audio.pause();
    });
    return audio.play();
  });
  await until(async () => (await frame()).warning, 'loop guard');
  await sleep(350);
  assert.equal(await page.evaluate(() => window.plays), 6);
  const panel = await popup();
  assert.match(await panel.locator('#notice').innerText(), /Auto-resume stopped/);
  await page.locator('#audio').evaluate(media => media.remove());
  await until(async () => !(await frame()).warning, 'warning reset after removal');
});

test('picker intercepts navigation, checks live uniqueness, saves and cancels', async t => {
  const { page, options, popup } = await openLesson(t);
  const selector = () => options.evaluate(async origin => {
    const { getSettings } = await import('./ui-api.js');
    return (await getSettings()).sites[origin].nextSelector;
  }, lesson);
  const dialog = page.getByRole('dialog', { name: 'Pick Next' });
  const save = dialog.getByRole('button', { name: 'Save selector' });
  const panel = await popup();
  await panel.click('#pickNext');
  await dialog.waitFor();
  await page.click('#lesson');
  assert.equal(await dialog.locator('code').innerText(), '#lesson');
  assert.deepEqual(await page.evaluate(() => window.clicks), []);

  await page.evaluate(() => document.body.append(document.querySelector('#lesson').cloneNode(true)));
  await until(() => save.isDisabled(), 'duplicate selector rejection');
  assert.match(await dialog.innerText(), /Matches: 2/);
  await page.evaluate(() => document.querySelectorAll('#lesson')[1].remove());
  await save.click();
  await until(async () => await selector() === '#lesson', 'selector saved');
  await dialog.waitFor({ state: 'detached' });

  const other = await popup();
  await other.click('#pickNext');
  await dialog.waitFor();
  await page.locator('#custom').evaluate(element => {
    element.removeAttribute('id');
    element.dataset.testid = 'next-control';
    element.ariaLabel = 'Fallback';
  });
  await page.getByTestId('next-control').click();
  assert.equal(await dialog.locator('code').innerText(), '[data-testid="next-control"]');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await selector(), '#lesson');
  assert.deepEqual(await page.evaluate(() => window.clicks), []);
});
