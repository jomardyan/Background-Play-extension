import { readFile, writeFile } from 'node:fs/promises';

const icon = await readFile('docs/icon.svg');
export const logo = 'data:image/svg+xml;base64,' + icon.toString('base64');

// Smooth, symmetric amplitude envelopes with a repeating syncopated beat.
export function waveform(width, height, count, colors, phase = 0) {
  const bars = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const x = t * width;
    const amplitude = (0.03 + 0.97 * Math.abs(Math.sin(t * 15 + phase)) ** 2.4)
      * (0.5 + 0.32 * Math.sin(i * 3.9) + 0.18 * Math.sin(i * 1.43));
    const size = width / (count - 1) * 0.58;
    const h = Math.max(0, amplitude * (height - size));
    return `<path d="M${x.toFixed(2)} ${((height - h) / 2).toFixed(2)} v${h.toFixed(2)}" stroke-width="${size.toFixed(2)}"/>`;
  }).join('');
  return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="sound" gradientUnits="userSpaceOnUse" x1="0" x2="${width}">
      ${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}
    </linearGradient></defs>
    <g stroke="url(#sound)" stroke-linecap="round">${bars}</g></svg>`;
}

// The same artwork fits two aspect ratios without cropping the logo or
// stretching the waveform. The tiles need to work in both languages.
function promotionalTile(width, height) {
  const wide = width > 500;
  const span = wide ? 1400 : 880;
  const center = span / 2;
  const rings = [197, 237, 292, 368, 466, 592, 752].map((r, i) =>
    `<circle r="${r}" fill="none" stroke="#90ffee" stroke-width="${i % 2 ? 1 : 1.25}" opacity="${0.18 - i * .019}"/>`).join('');
  const spectrum = waveform(span, wide ? 394 : 318, wide ? 99 : 59,
    ['#0e80a2', '#4df7d4', '#d2ffb3', '#29f7d8', '#d2ffb3', '#4df7d4', '#0e80a2'], wide ? 0.2 : 0.43);
  const card = (x, y, angle, opacity) => `
    <g transform="translate(${x} ${y}) rotate(${angle})" opacity="${opacity}">
      <rect x="-163" y="-136" width="326" height="272" rx="39" fill="url(#glass)" stroke="#aefff1" stroke-width="2.5"/>
      <path d="M-163 -83 H163" stroke="#baffed" stroke-opacity=".65" stroke-width="2"/>
      <g fill="#e1fff6"><circle cx="-130" cy="-108" r="5"/><circle cx="-111" cy="-108" r="5"/><circle cx="-92" cy="-108" r="5"/></g>
    </g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${span} 560">
    <defs>
      <radialGradient id="sky" cx="47%" cy="28%" r="80%">
        <stop stop-color="#128f8e"/><stop offset=".58" stop-color="#045063"/><stop offset="1" stop-color="#051e37"/>
      </radialGradient>
      <linearGradient id="glass" x2="0.35" y2="1">
        <stop stop-color="#9ef7e0"/><stop offset=".24" stop-color="#1db2ae"/><stop offset="1" stop-color="#035379"/>
      </linearGradient>
      <linearGradient id="face" x1="0.1" y1="0" x2="0.65" y2="1">
        <stop stop-color="#1ad0bc"/><stop offset="1" stop-color="#006665"/>
      </linearGradient>
      <linearGradient id="edge" x2=".3" y2="1">
        <stop stop-color="#dffff5"/><stop offset="1" stop-color="#55b5ae"/>
      </linearGradient>
      <filter id="blur" x="-60%" y="-100%" width="220%" height="300%"><feGaussianBlur stdDeviation="17"/></filter>
      <filter id="shadow" x="-70%" y="-70%" width="240%" height="260%">
        <feDropShadow dx="0" dy="20" stdDeviation="19" flood-color="#002532" flood-opacity=".56"/>
      </filter>
    </defs>
    <rect width="${span}" height="560" fill="url(#sky)"/>
    <g transform="translate(${center} 280)">${rings}</g>
    <g transform="translate(0 ${wide ? 83 : 121})">
      <g filter="url(#blur)" opacity=".63">${spectrum}</g>${spectrum}
    </g>
    <g transform="translate(${center} 280)" filter="url(#shadow)">
      ${card(-56, -18, -13, .85)}
      ${card(57, -18, 13, .95)}
      <g filter="url(#shadow)">
        <rect x="-145" y="-119" width="290" height="290" rx="74" fill="#004e5a" stroke="#32a5ad" stroke-width="2"/>
        <rect x="-145" y="-129" width="290" height="290" rx="74" fill="url(#face)" stroke="url(#edge)" stroke-width="3"/>
        <g transform="translate(-147 -131) scale(2.3)">
          ${icon.toString().match(/<path[^>]+\/>/g).join('')}
        </g>
      </g>
    </g>
  </svg>`;
}

export async function render(page, markup, path, width, height, transparent = false) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0}svg,img{display:block}
  </style>${markup}`);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(image => image.decode()));
  });
  await page.screenshot({ path, omitBackground: transparent });
}

export async function artwork(page) {
  for (const [width, height] of [[440, 280], [1400, 560]]) {
    await render(page, promotionalTile(width, height),
      `store/artwork/promo-${width}x${height}.png`, width, height);
  }
  for (const [size, margin, store] of [[128, 16, 'chrome'], [300, 6, 'edge']]) {
    const face = size - 2 * margin;
    const mark = icon.toString().replace('0 0 128 128', '1 1 126 126')
      .replace('width="128" height="128"', `width="${face}" height="${face}" style="margin:${margin}px"`);
    const path = `store/artwork/${store}-${size}x${size}.png`;
    await render(page, mark, path, size, size, true);
    if (size === 128) await writeFile('extension/icons/icon128.png', await readFile(path));
  }
}
