// Random use of the prototype: presses anything that can be pressed, types, goes back, reloads.
// Reports script errors, requests to other hosts, odd words, empty pages, sideways scrolling and sentences that may not stand on one page.
// Usage, from the root of the repository (needs Playwright with Chromium, no dev server):
//   node design/prototype/test/random-use.check.cjs [seconds] [pages at the same time] [seed]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const seconds = +(process.argv[2] || 45),
  lanes = +(process.argv[3] || 5),
  seed0 = +(process.argv[4] || 1);

function random(seed) {
  let x = (seed * 2654435761) % 4294967296;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}

const TEXTS = [
  '',
  'M4M',
  'K1A 0B1',
  'person@example.com',
  '<b>x</b> & "y"',
  'Remove the wall, new island.',
  'Robin Example',
  'open it again please',
  'a'.repeat(1200),
];
const STARTS = [
  '',
  'test-1',
  'test-2',
  'test-3',
  'see-question',
  'see-none',
  'see-introduced',
  'see-late',
  'see-waiting',
  'see-closed',
  'see-check',
  'see-again',
  'see-gone',
];

function look() {
  const main = document.querySelector('#main'),
    text = document.body.innerText;
  return {
    odd: (text.match(/undefined|NaN|\[object|Invalid Date/) || [''])[0],
    empty: !main || main.innerText.trim().length < 20,
    wide: document.documentElement.scrollWidth > innerWidth + 1,
    h1: document.querySelectorAll('#main h1').length,
    // Sentences that may never stand on one page.
    against: [
      ['has been changed', 'your request stays as it is'],
      ['Nothing was changed', 'has been changed'],
      ['You do not need to do anything', 'Check your email to confirm'],
      ['You do not need to do anything', 'One more to confirm'],
      ['There is nothing to confirm', 'open the page and confirm'],
      ['We are sending you an email', 'We sent you an email'],
      ['no longer counts', 'This date replaces the one'],
      ['This was already confirmed', 'Until you confirm it'],
    ]
      .filter((pair) => main && pair.every((part) => main.innerText.replace(/\u00a0/g, ' ').includes(part)))
      .map((pair) => pair.join(' + '))
      .join('; '),
  };
}

async function main() {
  const { srv, base } = await serve();
  const browser = await chromium.launch();
  const until = Date.now() + seconds * 1000;
  const bad = new Map();
  let steps = 0;

  async function lane(number) {
    for (let round = 0; Date.now() < until; round++) {
      const r = random(seed0 * 1000 + number * 100 + round + 7);
      const pick = (list) => list[Math.floor(r() * list.length)];
      const width = pick([390, 390, 1280, 360]);
      const context = await browser.newContext({ viewport: { width, height: pick([844, 640, 800]) }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      page.setDefaultTimeout(1500);
      const log = [];
      const note = (what) => {
        const key = what.slice(0, 160);
        if (!bad.has(key)) bad.set(key, 'lane ' + number + ' round ' + round + ' width ' + width + ': ' + log.slice(-9).join(' > '));
      };
      page.on('pageerror', (e) => note('ERROR ' + e.message));
      page.on('console', (m) => {
        if (m.type() === 'error') note('CONSOLE ' + m.text());
      });
      page.on('request', (q) => {
        if (!q.url().startsWith(base) && !q.url().startsWith('data:')) note('REQUEST ' + q.url());
      });
      const start = pick(STARTS);
      log.push('#' + start);
      await page.clock.install();
      await page.goto(base + '#' + start);
      for (let i = 0; i < 70 && Date.now() < until; i++) {
        steps++;
        const dice = r();
        try {
          if (dice < 0.04) {
            log.push('back');
            await page.goBack({ timeout: 900 }).catch(() => {});
            if (!page.url().startsWith(base)) await page.goto(base);
          } else if (dice < 0.06) {
            log.push('reload');
            await page.reload();
          } else if (dice < 0.12) {
            log.push('wait');
            await page.clock.runFor(16000);
          } else {
            const scope = (await page.$('dialog[open]')) ? 'dialog[open] ' : '';
            const items = await page.$$(['a', 'button', 'input', 'textarea', 'select', 'label.choice'].map((t) => scope + t + ':visible').join(', '));
            if (!items.length) {
              await page.waitForTimeout(2600);
              if (await page.$('dialog[open]')) note('NOTHING TO PRESS ' + page.url());
              continue;
            }
            const item = pick(items);
            const about = await item.evaluate((x) => ({
              tag: x.tagName,
              type: x.type || '',
              name: x.name || '',
              off: !!x.disabled,
              text: (x.textContent || '').trim().slice(0, 28),
              href: x.getAttribute('href') || '',
              n: x.options ? x.options.length : 0,
            }));
            if (about.off || about.href.startsWith('http')) continue;
            log.push(about.tag + ':' + (about.name || about.text));
            if (about.tag === 'SELECT') await item.selectOption({ index: Math.floor(r() * about.n) });
            else if (about.tag === 'TEXTAREA' || (about.tag === 'INPUT' && about.type !== 'radio' && about.type !== 'checkbox')) await item.fill(pick(TEXTS));
            else await item.click({ timeout: 900 });
          }
        } catch (e) {
          if (!/Timeout|detached|not attached|intercepts|not visible|closed|Execution context/.test(e.message)) note('STEP ' + e.message.split('\n')[0]);
        }
        let seen = await page.evaluate(look).catch(() => null);
        if (seen && seen.h1 !== 1) {
          await page.waitForTimeout(80);
          seen = await page.evaluate(look).catch(() => null);
        } // the address changes a moment before the page
        if (!seen) continue;
        if (seen.odd) note('ODD WORD ' + seen.odd);
        if (seen.empty) note('EMPTY PAGE');
        if (seen.wide) note('SIDEWAYS SCROLL');
        if (seen.against) note('AGAINST EACH OTHER ' + seen.against);
        if (seen.h1 !== 1 && !(seen.h1 === 2 && page.url().includes('#mail'))) note('HEADINGS ' + seen.h1);
      }
      await context.close();
    }
  }

  await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i)));
  console.log(steps + ' steps, ' + bad.size + ' kinds of trouble');
  for (const [what, how] of bad) console.log('- ' + what + '\n    ' + how);
  await browser.close();
  srv.close();
  process.exit(bad.size ? 1 : 0);
}
main();
