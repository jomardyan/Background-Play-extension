import { readFileSync, readdirSync } from 'node:fs';

const base = 'https://github.com/jomardyan/Background-Play-extension';
const escape = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const read = path => readFileSync('store/' + path + '.txt', 'utf8').trim();

function field(label, value, open = false) {
  return `<details ${open ? 'open' : ''}>
    <summary>${label}</summary>
    <div class="field"><button type="button" aria-label="Copy ${label}">Copy</button><pre>${escape(value)}</pre></div>
  </details>`;
}

function listing(lang) {
  const values = name => read('listings/' + lang + '/' + name);
  return `<div data-lang="${lang}">
    <div class="gallery">${readdirSync('store/screenshots/' + lang).sort().map((name, i) => {
      const file = 'store/screenshots/' + lang + '/' + name;
      return `<a href="${file}" target="_blank"><img src="${file}" alt="Screenshot ${i + 1}"><span>${['Playback', 'Auto-next', 'Picker', 'Site rules', 'Safety stop'][i]}</span></a>`;
    }).join('')}</div>
    ${field('Description', values('description'), true)}
    ${field('Short description from the manifest', values('short-description'))}
    <div class="edge">${field('Search terms', values('search-terms'))}</div>
    ${field('Release notes', values('release-notes'))}
  </div>`;
}

export function guide(version, zipName) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Background Play · Store submission</title>
<link rel="icon" href="store/artwork/chrome-128x128.png">
<style>
*{box-sizing:border-box}body{margin:0;background:#f3f8f8;color:#123246;font:16px/1.5 system-ui,sans-serif}
main,header{width:min(1080px,94%);margin:auto}header,.row,.brand,nav,.gallery{display:flex;align-items:center;gap:12px}
header{height:80px;justify-content:space-between}.brand{font-weight:700;font-size:19px;letter-spacing:-.6px}
nav{gap:4px;padding:4px;border:1px solid #d5e0e0;border-radius:12px;background:white}
button,a.cta{cursor:pointer;background:#00766c;color:white;border:0;border-radius:9px;padding:10px 16px;font:600 14px system-ui;text-decoration:none}
button:hover,a.cta:hover{background:#005e55}nav button[aria-pressed=false]{background:white;color:#315569}
nav button[aria-pressed=false]:hover{background:#ebf9f8}
a{color:#006e65;font-weight:600;overflow-wrap:anywhere}
.hero{background:#082c3e;color:white;display:grid;grid-template-columns:55% 45%;align-items:center;overflow:hidden;padding:0;border:0}
.hero div{padding:34px}.hero img{width:100%;height:100%;object-fit:cover}.hero p{color:#c7e9ed;margin:10px 0 23px;font-size:16px}
h1,h2,h3,p{margin:0}h1{font-size:clamp(28px,4vw,40px);line-height:1.13;letter-spacing:-1.6px}
h2{font-size:24px;letter-spacing:-.6px;line-height:1.25}h3{font-size:16px}p,small,li{color:#486377}p{margin-top:8px}
section{padding:28px 32px;background:white;border:1px solid #d9e5e6;border-radius:19px;margin-bottom:20px}
.hero .cta{display:inline-block;background:#8df2d6;color:#0c353b}.hero .cta:hover{background:#c9fff1}
.row{flex-wrap:wrap;justify-content:space-between}ul,ol{padding-left:22px;margin-bottom:0}li{margin:8px 0}
.assets{display:grid;grid-template-columns:1fr 1.5fr 2fr;gap:15px;margin-top:22px}
.assets a,.gallery a{text-align:center;text-decoration:none;font-size:14px}
.assets img{background:#f2f7f8;width:100%;height:156px;object-fit:contain;display:block;margin-bottom:8px;border-radius:10px}
.gallery{display:grid;grid-template-columns:repeat(5,1fr);margin:22px 0}
.gallery img{width:100%;border-radius:8px;display:block;margin-bottom:6px}
.gallery a:hover,.assets a:hover{text-decoration:underline}
details{border-top:1px solid #d8e6e9}details:first-of-type{margin-top:12px}
summary{cursor:pointer;padding:14px 0;font-weight:600}
pre{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;font:15px/1.55 system-ui}
.field{background:#eff7f7;padding:18px;border-radius:12px;margin-bottom:16px;display:flex;align-items:flex-start;gap:14px;flex-direction:row-reverse;justify-content:space-between}
.field button{flex:none;padding:7px 12px}
footer{padding:0 12px 36px}code{overflow-wrap:anywhere}
body[data-store=chrome] .edge,body[data-store=edge] .chrome,body[data-locale=en] [data-lang=pl],body[data-locale=pl] [data-lang=en]{display:none}
@media(max-width:800px){header{height:auto;flex-wrap:wrap;padding:16px 0}.hero{grid-template-columns:1fr}.hero img{display:none}.assets,.gallery{grid-template-columns:repeat(2,1fr)}section,.hero div{padding:20px}.field{display:block}.field button{margin-bottom:10px}nav button{padding:9px 10px}}
</style></head>
<body data-store="chrome" data-locale="en">
<header><div class="brand"><img width="39" alt="" src="store/artwork/edge-300x300.png">Background Play <small>v${version}</small></div>
<nav aria-label="Store" data-setting="store"><button value="chrome" aria-pressed="true">Chrome Web Store</button><button value="edge" aria-pressed="false">Edge Add-ons</button></nav></header>
<main><section class="hero"><div>
<h1>Upload the extension</h1>
<p>Choose <strong>store/upload/${zipName}</strong> in the package field. Keep that file zipped. Both stores use the same build.</p>
<a class="cta chrome" target="_blank" rel="noreferrer" href="https://chrome.google.com/webstore/devconsole">Open Chrome dashboard ↗</a>
<a class="cta edge" target="_blank" rel="noreferrer" href="https://partner.microsoft.com/dashboard/microsoftedge/overview">Open Partner Center ↗</a>
</div><img src="store/artwork/promo-440x280.png" alt=""></section>

<section><h2>Store artwork</h2>
<p class="chrome">Suggested category · Education. The package already includes the 128 px icon.</p>
<p class="edge">Suggested category · Productivity. Use the 300 px logo for both languages.</p>
<p>The promotional images work in either language. Select an image to view it at full size.</p>
<div class="assets">
<a class="chrome" target="_blank" href="store/artwork/chrome-128x128.png"><img alt="" src="store/artwork/chrome-128x128.png">Store icon · 128 × 128</a>
<a class="edge" target="_blank" href="store/artwork/edge-300x300.png"><img alt="" src="store/artwork/edge-300x300.png">Logo · 300 × 300</a>
<a target="_blank" href="store/artwork/promo-440x280.png"><img alt="" src="store/artwork/promo-440x280.png">Small tile · 440 × 280</a>
<a target="_blank" href="store/artwork/promo-1400x560.png"><img alt="" src="store/artwork/promo-1400x560.png">Large tile · 1400 × 560</a></div>
</section>
<section><div class="row"><h2>Localized listing</h2><nav aria-label="Language" data-setting="locale"><button value="en" aria-pressed="true">English</button><button value="pl" aria-pressed="false">Polski</button></nav></div>
<p>Use the five numbered screenshots in order. The extension name and summary come from the manifest.</p>
${listing('en')}${listing('pl')}</section>
<section><h2>Privacy and permissions</h2>
<p>Review the policy and dashboard definitions before selecting data categories. The extension handles site origins, interaction timing and page controls locally. Saved settings may sync through the browser account.</p>
${field('Privacy policy URL', base + '/blob/main/PRIVACY.md', true)}
${field('Polish privacy policy URL', base + '/blob/main/store/privacy-pl.md')}
${field('Support URL', base + '/issues')}
${[['Single purpose','single-purpose'],['activeTab','activeTab'],['scripting','scripting'],['storage','storage'],['notifications','notifications'],['Host access','host-access'],['Remote code','remote-code'],['Data use','data-use']].map(([label,key])=>field(label,read('review/'+key))).join('')}
</section>
<section><h2>Reviewer instructions</h2>
<p>The included demo runs locally with no sign-in. From the extracted kit root, serve the demo folder and visit <a target="_blank" href="http://127.0.0.1:8765/">127.0.0.1:8765</a>.</p>
${field('Local demo command','python3 -m http.server 8765 --bind 127.0.0.1 --directory store/demo')}
${field('Testing notes', read('review/testing-notes'))}
</section>
<section><h2>Before you submit</h2>
<ol><li>Confirm your publisher details, support channel, intended visibility and markets.</li>
<li>Check that both language listings have the right description, logo and screenshots.</li>
<li>Review the <a target="_blank" rel="noreferrer" href="${base}/blob/main/PRIVACY.md">public privacy policy</a>, permissions and data handling. Complete the certifications yourself.</li>
<li>Preview the listing in the selected store. Submit there when ready.</li></ol></section>
<footer><small>This guide works offline. It cannot publish the extension or sign in to a store. The external links require a connection.</small></footer></main>
<script>
for(const nav of document.querySelectorAll('nav')) {
  nav.addEventListener('click', event => {
    if(!event.target.matches('button')) return;
    document.body.dataset[nav.dataset.setting] = event.target.value;
    for(const action of nav.children) action.setAttribute('aria-pressed', action===event.target);
  });
}
for(const button of document.querySelectorAll('.field button')) {
  button.addEventListener('click', async () => {
    const field = button.nextElementSibling;
    try {
      await navigator.clipboard.writeText(field.textContent);
      button.textContent = 'Copied';
    } catch {
      const selection = getSelection();
      selection.selectAllChildren(field);
      button.textContent = 'Selected';
    }
    setTimeout(() => {button.textContent = 'Copy'}, 1800);
  });
}
</script></body></html>`;
}
