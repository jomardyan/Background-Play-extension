import { chromium } from 'playwright';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { defaultSettings, ruleFor } from '../extension/settings.js';

export const lesson = 'https://learn.example';
export const video = 'https://video.example';
export const unrelated = 'https://other.example';

// A tiny, real PCM WAV makes pause and ended events browser-generated. No
// third-party site, external media download or paid course account is needed.
function audio() {
  const size = 8000 * 8;
  const wav = Buffer.alloc(44 + size, 128);
  wav.write('RIFF');
  wav.writeUInt32LE(36 + size, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(size, 40);
  return 'data:audio/wav;base64,' + wav.toString('base64');
}

const prefix = `<!doctype html><meta charset="utf-8"><script>
  window.guardedAtStart = Object.hasOwn(document, 'hidden');
  window.clicks = [];
</script>`;

function fixture(url) {
  const frames = url.pathname === '/frames'
    ? `<iframe src="/player"></iframe><iframe src="${video}/player"></iframe>
       <iframe src="${unrelated}/player"></iframe>` : '';
  return prefix + `<body>
    <audio id="audio" preload="auto" src="${audio()}"></audio>
    <input id="field"><button id="pause" onclick="document.querySelector('audio').pause()">Pause</button>
    <button id="lesson" onclick="clicks.push('next')">Next lesson →</button>
    <button id="custom" onclick="clicks.push('custom')">Go on</button>${frames}`;
}

export async function until(check, label, timeout = 6000) {
  const end = Date.now() + timeout;
  do {
    if (await check()) return;
    await sleep(50);
  } while (Date.now() < end);
  throw new Error('Timed out waiting for ' + label);
}

export async function launch({ pregrant = true, locale = 'en-US', deviceScaleFactor = 1 } = {}) {
  await mkdir('.playwright', { recursive: true });
  const dir = await mkdtemp(resolve('.playwright', 'test-'));
  const root = resolve(dir, 'extension');
  await cp('extension', root, { recursive: true });
  if (pregrant) {
    // Pre-approve hosts only in the disposable test copy. The native grant
    // dialog is outside the DOM. A separate smoke test uses the real manifest.
    const path = resolve(root, 'manifest.json');
    const manifest = JSON.parse(await readFile(path));
    manifest.host_permissions = manifest.optional_host_permissions;
    delete manifest.optional_host_permissions;
    await writeFile(path, JSON.stringify(manifest));
  }
  const context = await chromium.launchPersistentContext(resolve(dir, 'profile'), {
    channel: 'chromium', headless: true, locale, deviceScaleFactor, executablePath: process.env.BROWSER_PATH,
    args: ['--disable-extensions-except=' + root, '--load-extension=' + root,
      '--autoplay-policy=no-user-gesture-required', '--lang=' + locale],
  });
  const errors = [];
  context.setDefaultTimeout(6000);
  context.on('weberror', err => errors.push(err.error().message));
  await context.route('https://**/*', route => {
    const url = new URL(route.request().url());
    if (!url.hostname.endsWith('.example')) return route.abort();
    return route.fulfill({ contentType: 'text/html', body: fixture(url) });
  });
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const url = name => worker.url().replace('background.js', name + '.html');
  const page = context.pages()[0];
  const options = await context.newPage();
  await options.goto(url('options'));
  await options.waitForSelector('#editor:enabled');

  async function popup() {
    const panel = await context.newPage();
    await page.bringToFront();
    await panel.goto(url('popup'));
    await panel.waitForFunction(() => document.getElementById('origin').textContent.length > 0);
    return panel;
  }

  const save = settings => options.evaluate(async value => {
    const { saveSettings } = await import('./ui-api.js');
    return saveSettings(value);
  }, settings);
  const status = () => options.evaluate(async () => chrome.storage.session.get(null));
  const close = async () => {
    await context.close();
    await rm(dir, { recursive: true, force: true });
  };
  return { context, worker, page, options, popup, save, status, errors, close };
}

export function configured(rule = {}, defaults = {}) {
  const settings = defaultSettings();
  Object.assign(settings.defaults, defaults);
  settings.sites[lesson] = { ...ruleFor(settings, lesson), enabled: true, ...rule };
  return settings;
}
