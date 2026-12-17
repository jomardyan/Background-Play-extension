import { configured, launch, lesson, video, until } from '../../tests/browser.js';
import { ruleFor } from '../../extension/settings.js';
import { logo, render, waveform } from './artwork.js';

const copy = {
  en: {
    hero: 'Switch tabs.<br><b>Keep listening.</b>',
    intro: 'Let your lecture or podcast play while you work in another window.',
    next: 'Next lesson,<br><b>no extra click.</b>',
    delay: 'Choose how long to wait after a video ends.',
    choose: 'Choose your <b>sites.</b>',
    rules: 'Turn on playback for a course and leave other sites alone.',
    stop: 'Set a <b>stopping point.</b>',
    limit: 'Pause automatic navigation after a set number of lessons.',
    course: 'Field recordings', series: 'Soundscapes', topic: 'Waves on the coast',
    chapter: 'Lesson 3 of 8', back: 'Previous', forward: 'Next lesson',
  },
  pl: {
    hero: 'Zmień kartę.<br><b>Słuchaj dalej.</b>',
    intro: 'Słuchaj wykładu lub podcastu podczas pracy w innym oknie.',
    next: 'Kolejna lekcja<br><b>bez klikania.</b>',
    delay: 'Ustal, ile czasu ma upłynąć od zakończenia filmu do następnej lekcji.',
    choose: 'Ty wybierasz <b>witryny.</b>',
    rules: 'Włącz odtwarzanie w tle tylko na stronie kursu.',
    stop: 'Ustaw <b>limit przejść.</b>',
    limit: 'Wybierz, po ilu lekcjach zatrzymać automatyczne przechodzenie dalej.',
    course: 'Nagrania terenowe', series: 'Pejzaże dźwiękowe', topic: 'Fale na wybrzeżu',
    chapter: 'Lekcja 3 z 8', back: 'Wstecz', forward: 'Kolejna lekcja',
  },
};

const css = `<style>
  body { font-family: "Liberation Sans", Arial, sans-serif; color: #0c303e; }
  main { width:1280px; height:800px; position:relative; overflow:hidden; isolation:isolate;
    background:radial-gradient(ellipse at 10% 12%,#f7fffb 0%, #def9f1 57%, #b4ebdf 100%); }
  .dark { color:white; background:radial-gradient(ellipse at 88% 40%,#097778 0%,#074456 43%,#062338 93%); }
  .brand { display:flex; align-items:center; gap:15px; font-size:29px; font-weight:700; letter-spacing:-1px;
    position:absolute; top:66px; left:76px; }
  .brand img { width:54px; }
  h1 { margin:0; font-size:84px; line-height:1.04; letter-spacing:-4px; }
  h1 b { color:#00776f; }
  .dark h1 b { color:#78f3d9; }
  p { color:#27505e; font-size:30px; line-height:1.32; max-width:515px; margin:30px 0 0;
    letter-spacing:-.7px; text-wrap:balance; }
  .dark p { color:#ceebea; }
  article { position:absolute; left:76px; top:245px; }
  .capture {position:absolute; border-radius:24px; box-shadow:0 36px 68px -15px #08394436,0 6px 12px #08394412}
  .dark .capture {box-shadow:0 34px 72px #00162055,0 10px 24px #00162040}
  .rings { width:1700px; height:1700px; border-radius:100%; position:absolute; z-index:-1;
    top:-450px; left:128px; opacity:.17;
    background:repeating-radial-gradient(circle closest-side,transparent 0 74px,#78ffec 75px,transparent 76px); }
  .sound {position:absolute; z-index:-1; left:0; bottom:22px; }
  .features .brand { left:675px; }
  .features article { left:675px; top:273px; }
  .features h1 { font-size:76px; letter-spacing:-3.8px; }
  .features p { max-width:505px; }
  .features .rings { left:-480px; opacity:.20; background:repeating-radial-gradient(circle closest-side,
    transparent 0 52px,#008279 53px,transparent 54px); }
  .top .brand { top:58px; }
  .top article { top:161px; }
  .top h1 { font-size:74px; }
  .top p { margin-top:17px; max-width:1120px; font-size:29px; }
  .top .sound { left:744px; top:20px; bottom:auto; }
  .top .capture { border-radius:16px; }
  .top .rings { left:375px; top:-785px; }
</style>`;
const darkSound = ['#156b85', '#66eed4', '#98eeca', '#1ab6b7', '#38dfbe', '#147880'];
const mintSound = ['#b2eee1', '#30bba8', '#008b82', '#18bc9e', '#97dfcc'];

function layout(theme, title, caption, image, position, wave) {
  return `${css}<main class="${theme}">
    <div class="rings"></div><div class="sound">${wave}</div>
    <div class="brand"><img src="${logo}">Background Play</div>
    <article><h1>${title}</h1><p>${caption}</p></article>
    <img class="capture" style="${position}" src="${image}">
  </main>`;
}

// A local example lesson. Only the page beneath the real picker is staged.
async function course(page, text) {
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.addStyleTag({ content: `
    *{box-sizing:border-box}body{margin:0;background:#e6f4f4;color:#0d3244;font:16px system-ui}
    header {height:303px;background:linear-gradient(160deg,#092941,#04616f);color:#e8fffe;
      overflow:hidden;position:relative}
    header strong {display:block;padding:28px 42px;font-size:19px;letter-spacing:-.6px}
    header svg {position:absolute;bottom:0;left:0}
    main {position:relative;background:white;margin:-57px 70px 0; border-radius:22px;
      padding:36px 44px;box-shadow:0 16px 55px #163b4b12}
    small {color:#116860;letter-spacing:.03em;font-size:15px;font-weight:600}
    h1 {margin:8px 0 27px;font-size:38px;letter-spacing:-1.6px}
    audio {display:block;width:100%}
    footer {margin-top:32px;padding-top:24px;border-top:1px solid #d8e6e9;display:flex;justify-content:space-between}
    button {padding:13px 21px;border:0;border-radius:10px;font:600 16px system-ui;background:#ecf3f5;color:#224453}
    #next-lesson {color:white;background:#103b53}
  ` });
  await page.evaluate(t => {
    const player = document.querySelector('audio');
    document.body.innerHTML = `
      <header><strong>${t.series}</strong>
        <svg width="1024" height="303" viewBox="0 0 1024 303">
          <circle cx="842" cy="127" r="51" fill="#ffe59c"/>
          <path fill="#148487" d="M0 133 Q164 92 342 148 T729 164 T1024 117 V303 H0Z"/>
          <path fill="#37aba6" d="M0 189 Q178 87 423 176 T811 163 T1024 172 V303 H0Z"/>
          <path fill="#94e9d8" d="M0 168 Q164 242 423 195 T811 172 T1024 173 V303 H0Z"/>
          <path fill="#107679" d="M0 210 Q160 153 401 212 T808 204 T1024 212 V303 H0Z"/>
          <path fill="#075668" d="M0 231 Q116 206 392 232 T768 232 T1024 217 V303 H0Z"/>
        </svg>
      </header>
      <main>
        <small>${t.course} &nbsp; / &nbsp; ${t.chapter}</small><h1>${t.topic}</h1>
        <footer><button>← &nbsp; ${t.back}</button><button id="next-lesson">${t.forward} &nbsp; →</button></footer>
      </main>`;
    player.controls = true;
    document.querySelector('footer').before(player);
  }, text);
}

const snapshot = async locator =>
  'data:image/png;base64,' + (await locator.screenshot()).toString('base64');

export async function screenshots(canvas, lang) {
  const t = copy[lang];
  const output = 'store/screenshots/' + lang + '/';
  const picture = (name, html) => render(canvas, html, output + name + '.png', 1280, 800);
  const { page, options, popup, save, status, close, errors } = await launch({
    locale: lang === 'pl' ? 'pl' : 'en-US', deviceScaleFactor: 2,
  });
  try {
    const settings = configured({
      autoNext: true, delayMs: 2500, frameOrigins: [video], nextSelector: '#next-lesson',
    }, { safetyStop: 5 });
    for (const [site, enabled] of [['https://radio.example', true], ['https://news.example', false]]) {
      settings.sites[site] = { ...ruleFor(settings, site), enabled };
    }
    await save(settings);
    await options.setViewportSize({ width: 1240, height: 1080 });
    await options.reload();
    await options.waitForSelector('#sites tr');
    const rules = await snapshot(options.locator('.rules'));
    const defaults = await snapshot(options.locator('#defaults'));

    await page.goto(lesson);
    await page.bringToFront();
    await course(page, t);
    await until(async () => Object.values(await status()).some(s => s.frames?.[0]?.count === 1), 'track');
    await page.locator('audio').evaluate(async media => {
      await media.play();
      media.pause();
    });
    const panel = await popup();
    await until(async () => (await panel.innerText('#lastResume')) !== '—', 'resume');
    await panel.locator('#keys').waitFor();
    const toolbar = await snapshot(panel.locator('body'));
    const quick = await snapshot(panel.locator('#quick'));
    await picture('01-background-play', layout('dark', t.hero, t.intro, toolbar,
      'width:456px;right:84px;top:50%;transform:translateY(-50%)',
      waveform(1280, 178, 113, darkSound, .15)));
    await picture('02-auto-next', layout('features', t.next, t.delay, quick,
      'width:550px;left:66px;top:50%;transform:translateY(-50%)',
      waveform(740, 152, 59, mintSound, -.2)));

    await panel.click('#pickNext');
    await page.getByRole('dialog').waitFor();
    await page.click('#next-lesson');
    await page.getByRole('dialog').locator('code').waitFor();
    await page.mouse.move(8, 8);
    const picker = await snapshot(page);
    await picture('03-picker', `<img width="1280" src="${picker}">`);
    await picture('04-site-rules', layout('top', t.choose, t.rules, rules,
      'width:1130px;left:75px;top:354px', waveform(536, 130, 45, mintSound, .7)));
    await picture('05-safety-stop', layout('dark top', t.stop, t.limit, defaults,
      'width:1130px;left:75px;top:354px', waveform(536, 130, 45, darkSound, .7)));
    if (errors.length) throw new Error(errors.join('\n'));
  } finally {
    await close();
  }
}
