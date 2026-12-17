import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { guide } from './guide.js';

const manifest = JSON.parse(readFileSync('extension/manifest.json'));
const { version } = manifest;
const name = `background-play-${version}.zip`;
const packagePath = 'dist/' + name;
const output = resolve(`store/background-play-store-kit-${version}.zip`);
const digest = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const assets = ['PRIVACY.md', 'store/README.md', 'store/privacy-pl.md', 'store/demo/index.html'];

function png(path, width, height, alpha = false) {
  const bytes = readFileSync(path);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', path);
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20), bytes[24], bytes[25]],
    [width, height, 8, alpha ? 6 : 2], path);
  assets.push(path);
}

png('store/artwork/chrome-128x128.png', 128, 128, true);
png('store/artwork/edge-300x300.png', 300, 300, true);
png('store/artwork/promo-440x280.png', 440, 280);
png('store/artwork/promo-1400x560.png', 1400, 560);
assert.equal(digest('extension/' + manifest.icons[128]), digest('store/artwork/chrome-128x128.png'));

for (const locale of ['en', 'pl']) {
  const shots = 'store/screenshots/' + locale;
  const images = readdirSync(shots).sort();
  assert.equal(images.length, 5);
  images.forEach((file, i) => {
    assert.ok(file.startsWith('0' + (i + 1) + '-'));
    png(shots + '/' + file, 1280, 800);
  });
  const messages = JSON.parse(readFileSync(`extension/_locales/${locale}/messages.json`));
  function listing(key) {
    const path = `store/listings/${locale}/${key}.txt`;
    const content = readFileSync(path, 'utf8').trim();
    assert.ok(content, path);
    assets.push(path);
    return content;
  }
  assert.equal(listing('name'), messages.extensionName.message);
  const summary = listing('short-description');
  assert.equal(summary, messages.extensionDescription.message);
  assert.ok(summary.length <= 132);
  const description = listing('description');
  assert.ok(description.length >= 250 && description.length <= 10000);
  const terms = listing('search-terms').split('\n');
  assert.ok(terms.length <= 7 && terms.every(term => term.length <= 30));
  assert.ok(terms.join(' ').split(/\s+/).length <= 21);
  assert.ok(listing('release-notes').includes(version));
}
for (const file of readdirSync('store/review').sort()) {
  assert.ok(file.endsWith('.txt'));
  assets.push('store/review/' + file);
}

// Compare every byte, including the manifest. The test-only permission
// overrides in tests/browser.js must never appear in a store build.
const entries = execFileSync('unzip', ['-Z1', packagePath], { encoding: 'utf8' }).trim().split('\n');
const source = readdirSync('extension', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile())
  .map(entry => join(entry.parentPath ?? entry.path, entry.name).slice('extension/'.length)).sort();
assert.deepEqual(entries.sort(), source);
for (const file of entries) {
  assert.deepEqual(execFileSync('unzip', ['-p', packagePath, file]), readFileSync('extension/' + file), file);
}
mkdirSync('store/upload', { recursive: true });
copyFileSync(packagePath, 'store/upload/' + name);
assets.push('store/upload/' + name);

const staging = mkdtempSync('dist/kit-');
try {
  for (const asset of assets) {
    const dest = join(staging, asset);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(asset, dest);
  }
  writeFileSync(join(staging, 'START.html'), guide(version, name));
  const files = ['START.html', ...assets.sort()];
  const sums = files.map(file => digest(join(staging, file)) + '  ' + file);
  writeFileSync(join(staging, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
  execFileSync('zip', ['-X', '-q', 'kit.zip', ...files, 'SHA256SUMS.txt'], { cwd: staging });
  execFileSync('unzip', ['-tq', 'kit.zip'], { cwd: staging });
  copyFileSync(join(staging, 'kit.zip'), output);
} finally {
  rmSync(staging, { recursive: true, force: true });
}
console.log(`Verified ${entries.length} runtime files, 14 images and two locales.`);
console.log('Extension SHA-256', digest(packagePath));
console.log('Kit SHA-256', digest(output));
console.log(output);
