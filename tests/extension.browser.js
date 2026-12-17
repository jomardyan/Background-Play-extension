import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';
import { configured, launch, lesson, video, unrelated, until } from './browser.js';
import { defaultSettings, ruleFor } from '../extension/settings.js';

async function setup(t, options) {
  const app = await launch(options);
  t.after(async () => {
    await app.close();
    assert.deepEqual(app.errors, []);
  });
  return app;
}

const guarded = frame => frame.evaluate(() => Object.hasOwn(document, 'hidden'));
const clicks = page => page.evaluate(() => window.clicks);
const tabState = async status => Object.entries(await status()).find(([key]) => key.startsWith('tab:'))?.[1];

async function finish(frame) {
  await frame.evaluate(async () => {
    const media = document.querySelector('audio');
    await media.play();
    media.currentTime = media.duration - 0.1;
    await new Promise(resolve => media.addEventListener('ended', resolve, { once: true }));
  });
}

test('the shipping manifest installs without any host grants or injected scripts', async t => {
  const { page, options, worker } = await setup(t, { pregrant: false });
  await page.goto(lesson);
  assert.equal(await guarded(page), false);
  assert.deepEqual(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), []);
  assert.deepEqual(await worker.evaluate(async () => (await chrome.permissions.getAll()).origins), []);
  assert.deepEqual(await options.evaluate(async () => (await import('./ui-api.js')).getSettings()), defaultSettings());
  assert.ok(await worker.evaluate(async () => (await chrome.commands.getAll()).some(c => c.name === 'toggle-site' && c.shortcut === 'Alt+Shift+Y')));
});

test('popup toggles live, updates quick controls, and persists document_start scripts scoped by port', async t => {
  const { page, worker, popup } = await setup(t);
  await page.goto(lesson);
  assert.equal(await guarded(page), false);
  const panel = await popup();
  assert.equal(await panel.isChecked('#enabled'), false);
  assert.ok(await panel.isVisible('#dataUse'));
  assert.match(await panel.getAttribute('#dataUse a', 'href'), /main\/PRIVACY\.md$/);
  await panel.click('#enabled');
  await until(async () => (await panel.textContent('#count')) === '1', 'popup count');
  assert.equal(await guarded(page), true);
  assert.ok(await panel.isHidden('#dataUse'));
  await panel.click('#autoNext');
  await panel.waitForSelector('#delayMs:enabled');
  await panel.fill('#delayMs', '450');
  await panel.press('#delayMs', 'Enter');
  await until(async () => worker.evaluate(async () =>
    Object.values(await chrome.storage.sync.get(null)).some(v => v.autoNext && v.delayMs === 450)), 'saved quick controls');

  const scripts = await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
  assert.deepEqual(scripts.map(s => s.world).sort(), ['ISOLATED', 'MAIN']);
  assert.ok(scripts.every(s => s.persistAcrossSessions && s.allFrames && s.runAt === 'document_start'));
  await page.goto(lesson + ':9443/');
  assert.equal(await guarded(page), false);
  await page.goto(lesson);
  assert.ok(await page.evaluate(() => window.guardedAtStart));
  assert.deepEqual(await page.evaluate(() => {
    const calls = [];
    window.addEventListener('blur', () => calls.push('window'));
    document.addEventListener('visibilitychange', () => calls.push('visibility'));
    document.onvisibilitychange = () => calls.push('handler');
    window.dispatchEvent(new Event('blur'));
    document.dispatchEvent(new Event('visibilitychange'));
    const field = document.getElementById('field');
    field.addEventListener('blur', () => calls.push('field'));
    field.focus();
    field.blur();
    return [document.hidden, document.webkitHidden, document.visibilityState,
      document.webkitVisibilityState, document.hasFocus(), calls];
  }), [false, false, 'visible', 'visible', true, ['field']]);

  await until(async () => await panel.isEnabled('#enabled') && await panel.isChecked('#enabled'), 'enabled site');
  await panel.click('#enabled');
  await until(async () => !await guarded(page), 'live teardown');
  assert.deepEqual(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), []);
  await page.reload();
  assert.equal(await guarded(page), false);
});

test('only approved frames participate, and an embedded end advances the top lesson once', async t => {
  const { page, save, status } = await setup(t);
  await save(configured({ frameOrigins: [video], autoNext: true, delayMs: 200 }));
  await page.goto(lesson + '/frames');
  const player = page.frame({ url: video + '/player' });
  await until(() => guarded(player), 'cross-origin guard');
  assert.ok(await guarded(page.frame({ url: lesson + '/player' })));
  assert.equal(await guarded(page.frame({ url: unrelated + '/player' })), false);
  await until(async () => Object.values((await tabState(status))?.frames ?? {})
    .reduce((sum, f) => sum + f.count, 0) === 3, 'frame counts');
  await finish(player);
  assert.deepEqual(await clicks(page), []);
  await until(async () => (await clicks(page)).length > 0, 'next lesson');
  assert.deepEqual(await clicks(page), ['next']);
  assert.deepEqual(await clicks(player), []);
  await page.goto(video);
  assert.equal(await guarded(page), false);
  await page.goto(unrelated);
  await page.evaluate(src => {
    const f = document.createElement('iframe');
    f.src = src;
    document.body.append(f);
  }, lesson + '/player');
  await until(() => page.frame({ url: lesson + '/player' }), 'unapproved parent');
  assert.equal(await guarded(page.frame({ url: lesson + '/player' })), false);
});

test('custom selector overrides automatic detection and safety stop survives navigation', async t => {
  const { page, save, status } = await setup(t);
  const settings = configured({ autoNext: true, delayMs: 50, nextSelector: '#custom' }, { safetyStop: 1 });
  await save(settings);
  await page.goto(lesson);
  await finish(page);
  await until(async () => (await tabState(status))?.stopped, 'safety stop');
  assert.deepEqual(await clicks(page), ['custom']);
  await page.goto(lesson + '/two');
  await finish(page);
  await sleep(350);
  assert.deepEqual(await clicks(page), []);
  assert.equal((await tabState(status)).stopped, true);
  settings.sites[lesson].autoNext = false;
  await save(settings);
  assert.ok(!(await tabState(status))?.stopped);
});

test('a missing selector never falls back to another control, and notices are throttled', async t => {
  const { page, save, status } = await setup(t);
  await save(configured({ autoNext: true, delayMs: 0, nextSelector: '#missing' }));
  await page.goto(lesson);
  await finish(page);
  const lastNotice = async () => Object.entries(await status()).find(([key]) => key.startsWith('notice:'))?.[1];
  await until(lastNotice, 'first failure notification');
  const stamp = await lastNotice();
  await finish(page);
  await sleep(250);
  assert.deepEqual(await clicks(page), []);
  assert.equal(await lastNotice(), stamp);
});

test('global mode respects exclusions for top-level pages and embedded players', async t => {
  const { page, save } = await setup(t);
  const settings = defaultSettings();
  settings.sites[video] = ruleFor(settings, video);
  settings.defaults.globalMode = true;
  settings.defaults.harden = true;
  await save(settings);
  await page.goto(lesson + '/frames');
  assert.equal(await guarded(page), true);
  assert.ok(await page.evaluate(() => document.hasFocus.toString().includes('[native code]')));
  await until(() => guarded(page.frame({ url: unrelated + '/player' })), 'global frame guard');
  assert.equal(await guarded(page.frame({ url: video + '/player' })), false);
  await page.goto(video + '/frames');
  assert.equal(await guarded(page), false);
  assert.equal(await guarded(page.frame({ url: unrelated + '/player' })), false);
  delete settings.sites[video];
  await save(settings);
  await page.reload();
  assert.equal(await guarded(page), true);
  await save(defaultSettings());
  assert.equal(await guarded(page), false);
});

test('auto-next survives worker shutdown, while manual input cancels a second countdown', async t => {
  const { page, context, worker, save, status } = await setup(t);
  await save(configured({ autoNext: true, delayMs: 1200 }));
  await page.goto(lesson);
  await page.bringToFront();
  const client = await context.newCDPSession(page);
  let version;
  let stopped = false;
  client.on('ServiceWorker.workerVersionUpdated', ({ versions }) => {
    for (const info of versions) {
      if (info.scriptURL !== worker.url()) continue;
      version = info;
      stopped ||= info.runningStatus === 'stopped';
    }
  });
  await client.send('ServiceWorker.enable');
  await until(() => version?.runningStatus === 'running', 'extension worker');
  const pending = async () => (await tabState(status))?.pending;
  await finish(page);
  await until(pending, 'pending advance');
  await client.send('ServiceWorker.stopWorker', { versionId: version.versionId });
  await until(() => stopped, 'worker shutdown');
  await until(async () => (await clicks(page)).length > 0, 'resumed auto-next');
  assert.deepEqual(await clicks(page), ['next']);
  await finish(page);
  await until(pending, 'second countdown');
  await page.click('#field');
  await until(async () => !await pending(), 'cancelled advance');
  await sleep(1300);
  assert.deepEqual(await clicks(page), ['next']);
});

test('a refused site grant and a sync from another device cannot silently enable access', async t => {
  const { page, worker, options, status } = await setup(t, { pregrant: false });
  await page.goto(lesson);
  // Replace only the UI's native permission dialog with a decline.
  const refused = await options.evaluate(async settings => {
    const { saveSettings } = await import('./ui-api.js');
    const original = chrome.permissions.request;
    let requested;
    chrome.permissions.request = async ({ origins }) => {
      requested = origins;
      return false;
    };
    try {
      await saveSettings(settings);
    } catch (error) {
      return [error.code, requested];
    } finally {
      chrome.permissions.request = original;
    }
  }, configured({ frameOrigins: [video] }));
  assert.deepEqual(refused, ['permissionDenied', [lesson + ':443/*', video + ':443/*']]);
  assert.deepEqual(await worker.evaluate(() => chrome.storage.sync.get(null)), {});
  await worker.evaluate(async ({ defaults, sites }) => {
    const [origin, rule] = Object.entries(sites)[0];
    await chrome.storage.sync.set({ defaults, ['site:' + origin]: rule });
  }, configured());
  await until(async () => (await status()).applied?.sites[lesson]?.enabled === false, 'local access check');
  await page.reload();
  assert.equal(await guarded(page), false);
  assert.deepEqual(await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts()), []);
});

test('the registered keyboard command toggles the active site and updates the badge', async t => {
  const { page, worker } = await setup(t);
  await page.goto(lesson);
  await page.bringToFront();
  // Dispatch at the browser command boundary. A DOM keypress alone cannot
  // exercise browser-level shortcuts in a headless profile.
  const toggle = () => worker.evaluate(async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.commands.onCommand.dispatch('toggle-site', tab);
    return tab.id;
  });
  const tabId = await toggle();
  const badge = () => worker.evaluate(tabId => chrome.action.getBadgeText({ tabId }), tabId);
  await until(async () => await badge() === '1', 'hooked player badge');
  assert.equal(await guarded(page), true);
  await toggle();
  await until(async () => !await guarded(page), 'keyboard disable');
  assert.equal(await badge(), 'OFF');
});
