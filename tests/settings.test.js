import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  configFor, defaultSettings, originOf, patternFor, permissionFor, requiredOrigins,
  ruleFor, validateSettings,
} from '../extension/settings.js';

const site = 'https://course.example';
const player = 'https://player.example';

function withRule(overrides = {}, key = site) {
  const settings = defaultSettings();
  settings.sites[key] = { ...ruleFor(settings, key), enabled: true, ...overrides };
  return settings;
}

test('fresh installs are opt-in with the documented defaults and no host access', () => {
  const settings = defaultSettings();
  assert.deepEqual(settings.defaults, {
    intentMs: 1000, delayMs: 2500, safetyStop: 0, globalMode: false, autoNext: false, harden: false,
  });
  assert.equal(ruleFor(settings, site).enabled, false);
  assert.deepEqual(requiredOrigins(settings), []);
  const schema = JSON.parse(readFileSync(new URL('../docs/settings.schema.json', import.meta.url)));
  assert.equal(settings.version, schema.properties.version.const);
  for (const [key, spec] of Object.entries(schema.properties.defaults.properties)) {
    assert.equal(settings.defaults[key], spec.default);
  }
});

test('normalizes HTTP(S) URLs and rejects unsupported schemes, wildcards and invalid URLs', () => {
  assert.equal(originOf('HTTPS://COURSE.example:443/a?b#c'), site);
  assert.equal(originOf('http://[::1]:8080/video'), 'http://[::1]:8080');
  for (const url of [null, undefined, 'garbage', 'chrome://extensions', 'file:///path',
    'https://*', 'blob:https://example.org/id', 'edge://settings']) {
    assert.equal(originOf(url), '');
  }
});

test('an explicit site rule overrides global defaults on that origin alone', () => {
  const settings = withRule({ enabled: false, delayMs: 0, frameOrigins: [player] });
  Object.assign(settings.defaults, { globalMode: true, autoNext: true, safetyStop: 2 });
  const config = configFor(settings, site + '/lesson');
  assert.equal(config.enabled, false);
  assert.equal(config.autoNext, false);
  assert.equal(config.delayMs, 0);
  assert.equal(config.safetyStop, 2);
  config.frameOrigins.push('https://new.example');
  assert.deepEqual(settings.sites[site].frameOrigins, [player]);
  assert.equal(ruleFor(settings, site + ':9443').enabled, true);
  assert.equal(ruleFor(settings, player).autoNext, true);
  assert.equal(ruleFor(settings, 'about:blank').enabled, false);
  assert.deepEqual(requiredOrigins(settings), ['http://*/*', 'https://*/*']);
});

test('content script matches and permission requests only cover enabled origins', () => {
  assert.equal(patternFor(site), site + ':443/*');
  assert.equal(patternFor('http://localhost'), 'http://localhost:80/*');
  assert.equal(patternFor('http://[::1]:4000'), 'http://[::1]:4000/*');
  assert.equal(permissionFor('http://[::1]:4000'), 'http://[::1]:4000/*');
  const settings = withRule({ frameOrigins: [player, site + ':9443', site] });
  settings.sites[player] = ruleFor(settings, player);
  settings.sites['https://off.example'] = { ...ruleFor(settings, 'https://off.example'), frameOrigins: ['http://off.example'] };
  assert.deepEqual(requiredOrigins(settings), [site + ':443/*', player + ':443/*', site + ':9443/*']);
});

test('valid JSON imports normalize keys and deduplicate frames without mutating the input', () => {
  const input = withRule({
    nextSelector: '  #go  ', frameOrigins: [player, player + ':443/', 'http://localhost:8000'],
  }, 'HTTPS://Course.Example/');
  const settings = validateSettings(input);
  assert.deepEqual(settings.sites[site].frameOrigins, [player, 'http://localhost:8000']);
  assert.equal(settings.sites[site].nextSelector, '#go');
  assert.equal(input.sites['HTTPS://Course.Example/'].nextSelector, '  #go  ');
  assert.deepEqual(validateSettings(JSON.parse(JSON.stringify(settings))), settings);
  input.sites[site] = ruleFor(input, site);
  assert.throws(() => validateSettings(input), { code: 'invalidOrigin' });
});

test('rejects malformed, ambiguous or overbroad site and frame origins', () => {
  for (const origin of ['https://*', 'https://*.example', 'https://%2A', 'https://user@host',
    'https://host?', 'https://host#', 'https://host/path', 'https://host/.', 'https://host:99999',
    'https://host\\', 'file:///local', 'chrome://flags', 'data:text/html,test', 'constructor', '']) {
    assert.throws(() => validateSettings(withRule({}, origin)), { code: 'invalidOrigin' });
    assert.throws(() => validateSettings(withRule({ frameOrigins: [origin] })), { code: 'invalidOrigin' });
  }
});

test('validation checks all required keys, exact types and numeric ranges', () => {
  const invalid = { code: 'invalidSettings' };
  for (const bad of [null, [], {}, { ...defaultSettings(), version: 2 },
    { ...defaultSettings(), unrecognized: true }, { ...defaultSettings(), sites: [] }]) {
    assert.throws(() => validateSettings(bad), invalid);
  }
  for (const [name, max] of Object.entries({ delayMs: 60000, intentMs: 10000, safetyStop: 1000 })) {
    const settings = defaultSettings();
    for (const bad of [-1, 0.1, max + 1, '1', null, NaN, Infinity]) {
      settings.defaults[name] = bad;
      assert.throws(() => validateSettings(settings), invalid);
    }
    for (const ok of [0, max]) {
      settings.defaults[name] = ok;
      assert.deepEqual(validateSettings(settings), settings);
    }
  }
  for (const bad of [{ delayMs: 60001 }, { enabled: 1 }, { autoNext: 'true' },
    { extra: 'unexpected' }, { frameOrigins: player }]) {
    assert.throws(() => validateSettings(withRule(bad)), invalid);
  }
  const settings = withRule();
  delete settings.sites[site].nextSelector;
  assert.throws(() => validateSettings(settings), invalid);
  assert.throws(() => validateSettings(withRule({ nextSelector: 'x'.repeat(513) })), { code: 'invalidSelector' });
});
