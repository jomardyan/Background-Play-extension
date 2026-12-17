import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { configured, launch, lesson, video, unrelated } from './browser.js';
import { defaultSettings } from '../extension/settings.js';

const stored = page => page.evaluate(async () => (await import('./ui-api.js')).getSettings());

async function submit(page) {
  await page.locator('#save').click();
  await page.waitForSelector('#editor:enabled');
  assert.equal(await page.locator('#notice').innerText(), 'Changes saved.');
}

test('options create, edit, export and remove a rule while keeping defaults', async t => {
  const { options, close, errors } = await launch();
  t.after(close);
  assert.ok(await options.locator('#empty').isVisible());
  for (const id of ['globalMode', 'autoNext', 'harden']) await options.locator('#' + id).check();
  await options.locator('#intentMs').fill('1200');
  await options.locator('#delayMs').fill('3000');
  await options.locator('#safetyStop').fill('4');
  await options.locator('#addSite').click();

  const first = options.locator('#sites tr').first();
  const field = name => first.locator('[name="' + name + '"]');
  assert.ok(await field('enabled').isChecked());
  assert.ok(await field('autoNext').isChecked());
  assert.equal(await field('delayMs').inputValue(), '3000');
  await field('origin').fill(lesson + '/');
  await field('nextSelector').fill('#custom');
  await field('frameOrigins').fill(video + ', ' + unrelated);
  await field('delayMs').fill('1500');
  assert.ok(await options.isVisible('#dataUse'));
  await submit(options);

  const expected = configured(
    { autoNext: true, delayMs: 1500, nextSelector: '#custom', frameOrigins: [video, unrelated] },
    { globalMode: true, autoNext: true, harden: true, intentMs: 1200, delayMs: 3000, safetyStop: 4 },
  );
  assert.deepEqual(await stored(options), expected);
  await options.reload();
  await options.waitForSelector('#editor:enabled');
  assert.equal(await field('origin').inputValue(), lesson);
  assert.equal(await field('frameOrigins').inputValue(), video + ', ' + unrelated);
  assert.equal(await field('nextSelector').inputValue(), '#custom');

  const pending = options.waitForEvent('download');
  await options.locator('#export').click();
  const file = await pending;
  assert.equal(file.suggestedFilename(), 'background-play.json');
  assert.deepEqual(JSON.parse(await readFile(await file.path(), 'utf8')), expected);

  await field('enabled').uncheck();
  await field('autoNext').uncheck();
  await submit(options);
  Object.assign(expected.sites[lesson], { enabled: false, autoNext: false });
  assert.deepEqual(await stored(options), expected);

  await first.locator('button').click();
  await submit(options);
  assert.deepEqual(await stored(options), { ...expected, sites: {} });
  assert.ok(await options.locator('#empty').isVisible());
  assert.deepEqual(errors, []);
});

test('invalid imports leave settings intact and valid imports require an explicit save', async t => {
  const { options, close, errors } = await launch();
  t.after(close);
  const upload = data => options.locator('#importFile').setInputFiles({
    name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(data),
  });
  for (const [data, message] of [
    ['{', 'Check the settings format'],
    [JSON.stringify(configured({ nextSelector: '[' })), 'Enter a valid CSS selector'],
    [JSON.stringify(configured({ delayMs: -1 })), 'Check the settings format'],
    [JSON.stringify(configured({ frameOrigins: [video + '/path'] })), 'Enter an HTTP or HTTPS origin'],
  ]) {
    await upload(data);
    await options.locator('#notice.error').filter({ hasText: message }).waitFor();
    assert.ok(await options.locator('#empty').isVisible());
    assert.deepEqual(await stored(options), defaultSettings());
  }

  const settings = configured({ nextSelector: '#lesson' });
  await upload(JSON.stringify(settings));
  await options.locator('#notice').filter({ hasText: 'Review the imported settings' }).waitFor();
  assert.equal(await options.locator('#sites [name=nextSelector]').inputValue(), '#lesson');
  assert.deepEqual(await stored(options), defaultSettings());
  await options.locator('#discard').click();
  await options.locator('#empty').waitFor();
  await upload(JSON.stringify(settings));
  await options.locator('#sites tr').waitFor();
  await submit(options);
  assert.deepEqual(await stored(options), settings);

  await options.locator('#addSite').click();
  await options.locator('#sites [name=origin]').last().fill(lesson + '/');
  await options.locator('#save').click();
  assert.equal(await options.locator('#notice').innerText(), 'This site already has a rule.');
  assert.deepEqual(await stored(options), settings);
  assert.deepEqual(errors, []);
});

test('Polish settings and unsupported-tab popup work with the shipped permissions', async t => {
  const { popup, options, close, errors } = await launch({ pregrant: false, locale: 'pl' });
  t.after(close);
  const panel = await popup(); // The fixture starts on about:blank.
  assert.ok(await panel.locator('#enabled').isDisabled());
  assert.ok(await panel.locator('#controls').isHidden());
  assert.ok(await panel.locator('#options').isEnabled());
  assert.equal(await options.locator('h1').innerText(), 'Ustawienia');
  await options.click('#addSite');
  assert.ok(await options.isVisible('#dataUse'));
  assert.match(await options.getAttribute('#dataUse a', 'href'), /store\/privacy-pl\.md$/);
  assert.equal(await panel.locator('#origin').innerText(), 'Niedostępne tutaj');
  assert.equal(await panel.locator('#options').innerText(), 'Ustawienia');
  assert.deepEqual(errors, []);
});

test('toolbar, settings and picker share system fonts independently of page typography', async t => {
  const { page, options, popup, save, close, errors } = await launch();
  t.after(close);
  await save(configured({ delayMs: 60000 }));
  await page.goto(lesson);
  await page.addStyleTag({ content: 'body { font: 24px serif }' });
  const panel = await popup();

  const font = locator => locator.evaluate(element => {
    const { fontFamily, fontSize } = getComputedStyle(element);
    return { fontFamily, fontSize };
  });
  const base = await font(options.locator('body'));
  assert.match(base.fontFamily, /\bsystem-ui\b/);
  assert.equal(base.fontSize, '16px');
  assert.deepEqual(await font(panel.locator('body')), base);
  for (const element of [options.locator('#save'), panel.locator('#delayMs'), panel.locator('kbd')]) {
    assert.equal((await font(element)).fontFamily, base.fontFamily);
  }

  const delay = panel.locator('#delayMs');
  assert.equal(await delay.inputValue(), '60000');
  assert.ok(await delay.evaluate(input => input.scrollWidth <= input.clientWidth));

  await panel.click('#pickNext');
  const dialog = page.getByRole('dialog');
  assert.deepEqual(await font(dialog), base);
  await page.click('#lesson');
  assert.equal((await font(dialog.locator('code'))).fontFamily, base.fontFamily);
  assert.equal((await font(dialog.getByRole('button').first())).fontFamily, base.fontFamily);
  assert.deepEqual(await font(page.locator('body')), { fontFamily: 'serif', fontSize: '24px' });
  assert.deepEqual(errors, []);
});
