import { mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const { version } = JSON.parse(readFileSync('extension/manifest.json'));
mkdirSync('dist', { recursive: true });
const out = resolve(`dist/background-play-${version}.zip`);
const files = readdirSync('extension', { recursive: true, withFileTypes: true })
  .filter(file => file.isFile() && /\.(js|css|html|json|png)$/.test(file.name))
  .map(file => resolve(file.parentPath ?? file.path, file.name).slice(resolve('extension').length + 1))
  .sort();
execFileSync('zip', ['-X', '-q', '-FS', out, ...files], { cwd: 'extension' });
console.log(out);
