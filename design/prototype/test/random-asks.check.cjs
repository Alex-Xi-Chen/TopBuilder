// Asks for changes, confirms, refuses and waits at random, and reads every page for sentences that contradict each other.
// Usage, from the root of the repository (needs Playwright with Chromium, no dev server):
//   node design/prototype/test/random-asks.check.cjs [seconds] [pages at the same time] [seed] [list skipped steps]
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const seconds = +(process.argv[2] || 45),
  lanes = +(process.argv[3] || 4),
  seed0 = +(process.argv[4] || 1);
function random(seed) {
  let x = (seed * 2654435761) % 4294967296;
  return () => {
    x = (x * 1664525 + 1013904223) % 4294967296;
    return x / 4294967296;
  };
}
const STARTS = ['see-waiting', 'see-looking', 'see-question', 'see-introduced', 'see-none', 'see-late', 'see-again', 'test-3'];
const AGAINST = [
  ['Thank you. Your request has been changed', 'your request stays as it is'],
  ['Nothing was changed', 'Thank you. Your request has been changed'],
  ['Nothing was changed', 'your request stays as it is'],
  ['You do not need to do anything', 'Check your email to confirm'],
  ['You do not need to do anything', 'One more to confirm'],
  ['You do not need to do anything', 'You can still confirm it'],
  ['There is nothing to confirm', 'open the page and confirm'],
  ['We are sending you an email', 'We sent you an email'],
  ['no longer counts', 'This date replaces the one'],
  ['We do not have a new date yet', 'We will email you our answer by'],
  ['We need your answer', 'You do not need to do anything'],
  ['is closed', 'Check your email to confirm'],
];
(async () => {
  const { srv, base } = await serve(),
    browser = await chromium.launch(),
    until = Date.now() + seconds * 1000,
    bad = new Map(),
    did = {},
    skips = new Map();
  let steps = 0,
    rounds = 0;
  async function lane(number) {
    for (let round = 0; Date.now() < until; round++) {
      rounds++;
      const r = random(seed0 * 1000 + number * 100 + round + 7),
        pick = (l) => l[Math.floor(r() * l.length)],
        width = pick([390, 1280]),
        log = [];
      const context = await browser.newContext({ viewport: { width, height: 800 }, reducedMotion: 'reduce' });
      await context.clock.install();
      const p = await context.newPage();
      p.setDefaultTimeout(2500);
      const note = (what) => {
        const key = what.slice(0, 170);
        if (!bad.has(key)) bad.set(key, `lane ${number} round ${round} width ${width}: ` + log.join(' > '));
      };
      p.on('pageerror', (e) => note('ERROR ' + e.message));
      const go = async (sel) => {
        await p.clock.runFor(700);
        await p.locator(sel).first().click();
        await p.evaluate(() => new Promise((f) => setTimeout(f, 30))).catch(() => p.waitForTimeout(60));
      };
      const has = (sel) => p.locator(sel).first().isVisible(),
        text = async () => (await p.innerText((await has('.ml-read h1')) ? '.ml-read' : '#main')).replace(/\u00a0/g, ' ');
      const shut = async () => {
        if (!(await has('#jump[open]'))) return;
        await p.clock.runFor(3000);
        if (await p.locator('#jump[open] button', { hasText: 'Open your email' }).first().isVisible())
          await go('#jump[open] button:has-text("Open your email")');
        else if (await has('#jump[open]')) await go('#jump[open]');
      };
      const read = async (where) => {
        const t = await text();
        for (const pair of AGAINST) if (pair.every((x) => t.includes(x))) note(`${where}: ` + pair.join(' + '));
        const dates = t.match(/undefined|NaN|Invalid/);
        if (dates) note('ODD ' + dates[0]);
        return t;
      };
      const site = async () => {
        await shut();
        await go('.p-tabs a:nth-child(1)');
        if (!/#request/.test(p.url())) {
          await p.evaluate(() => {
            location.hash = '#request';
          });
          await p.waitForTimeout(60);
        }
      };
      const inbox = async () => {
        await go('.p-tabs a:nth-child(2)');
        if (await has('.ml-back')) await go('.ml-back');
      };
      const start = pick(STARTS);
      log.push(start);
      await p.goto(base + '#' + start);
      await p.waitForSelector('#main');
      await p.waitForTimeout(150);
      await shut();
      for (let i = 0; i < 16 && Date.now() < until; i++) {
        steps++;
        const dice = r();
        try {
          if (dice < 0.4) {
            await site();
            const kinds = [];
            for (const k of ['change', 'close', 'someone-else']) if (await has(`[href="#${k}"]`)) kinds.push(k);
            if (!kinds.length) {
              log.push('nothing to ask');
              await read('page');
              if (await has('.p-time button')) i += 4;
              continue;
            }
            const kind = r() < 0.65 && kinds.includes('change') ? 'change' : pick(kinds);
            await go(`[href="#${kind}"]`);
            if (kind === 'change') {
              const what = [];
              if (r() < 0.5) {
                await p.locator('#f-new-start').selectOption({ index: 1 + Math.floor(r() * 3) });
                what.push('start');
              }
              if (r() < 0.5) {
                await p.locator('#f-new-budget').selectOption({ index: 1 + Math.floor(r() * 3) });
                what.push('budget');
              }
              if (r() < 0.4 || !what.length) {
                await p.fill('#f-new-text', pick(['Also the hallway.', 'It is a house.', 'Keep the sink.']));
                what.push('text');
              }
              log.push('ask change ' + what.join('+'));
            } else {
              if (kind === 'someone-else' && r() < 0.5 && (await has('.form textarea'))) await p.locator('.form textarea').first().fill('Too expensive.');
              log.push('ask ' + kind);
            }
            await go('.form button[type=submit]');
            did.ask = (did.ask || 0) + 1;
            await read('after asking');
          } else if (dice < 0.75) {
            await inbox();
            const list = p.locator('.ml-list a'),
              n = await list.count(),
              all = [];
            for (let k = 0; k < Math.min(n, 9); k++) if (/confirm/i.test(await list.nth(k).innerText())) all.push(k);
            if (!all.length) {
              log.push('no email to confirm');
              continue;
            }
            const k = r() < 0.6 ? all[0] : pick(all);
            await list.nth(k).click();
            await p.waitForTimeout(40);
            await read('email');
            if (!(await has('.ml-body .ml-btn'))) continue;
            await go('.ml-body .ml-btn');
            const yes = p.locator('#main button', { hasText: /^Yes/ }).first(),
              no = p.locator('#main button, #main a', { hasText: /^No,/ }).first();
            if (!(await yes.isVisible())) {
              log.push(`email ${k}: nothing to answer`);
              did.used = (did.used || 0) + 1;
              await read('page after an email');
              continue;
            }
            await read('page that asks');
            await p.clock.runFor(700);
            if (r() < 0.7) {
              log.push(`email ${k}: yes`);
              did.yes = (did.yes || 0) + 1;
              await yes.click();
            } else {
              log.push(`email ${k}: no`);
              did.no = (did.no || 0) + 1;
              await no.click();
            }
            await p.waitForTimeout(60);
            const t = await read('page after the answer');
            // What the page says is waiting must be there, and its button must still do something.
            if (/Check your email to confirm|One more to confirm/.test(t)) {
              did.more = (did.more || 0) + 1;
              await inbox();
              let found = false;
              for (const j of all) {
                if (j >= (await list.count())) break;
                await list.nth(j + 1 < (await list.count()) && /confirm/i.test(await list.nth(j).innerText()) ? j : j + 1).click();
                await p.waitForTimeout(40);
                if ((await has('.ml-body .ml-btn')) && /open the page and confirm|nothing to confirm/.test(await text())) found = true;
                if (await has('.ml-back')) await go('.ml-back');
                if (found) break;
              }
              if (!found) note('SAYS THAT SOMETHING WAITS, BUT THERE IS NO EMAIL FOR IT');
            }
          } else if (dice < 0.93) {
            if (!(await has('.p-time button')) || (await p.locator('.p-time button').first().isDisabled())) continue;
            await go('.p-time button');
            await p.waitForTimeout(80);
            if (await has('#sheet[open] [data-event]')) {
              const e = p.locator('#sheet [data-event]'),
                k = Math.floor(r() * (await e.count()));
              log.push('day: ' + (await e.nth(k).getAttribute('data-event')));
              await p.clock.runFor(700);
              await e.nth(k).click();
            } else log.push('day');
            await p.waitForTimeout(80);
            if (await has('#sheet[open]')) {
              log.push('advice');
              await p.keyboard.press('Escape');
              continue;
            }
            await shut();
            did.day = (did.day || 0) + 1;
            await read('after a day');
            await inbox();
            await p.locator('.ml-list a').first().click();
            await p.waitForTimeout(40);
            await read('first email of the day');
          } else {
            await site();
            log.push('look');
            await read('page');
          }
        } catch (e) {
          if (!/Timeout|detached|not attached|intercepts|closed|Execution context|outside of the viewport/.test(e.message))
            note('STEP ' + e.message.split('\n')[0]);
          else {
            did.skipped = (did.skipped || 0) + 1;
            const why =
              log.at(-1) +
              ' | ' +
              e.message
                .split('\n')
                .filter((l) => /waiting for|intercepts|Timeout/.test(l))
                .join(' ')
                .replace(/\s+/g, ' ')
                .slice(0, 230);
            skips.set(why, (skips.get(why) || 0) + 1);
          }
        }
      }
      await context.close();
    }
  }
  await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i)));
  console.log(`${rounds} rounds, ${steps} steps, ${bad.size} kinds of trouble`, JSON.stringify(did));
  for (const [w, h] of bad) console.log('- ' + w + '\n    ' + h);
  if (process.argv[5]) for (const [w, n] of skips) console.log(n + ' x skipped: ' + w);
  await browser.close();
  srv.close();
  process.exit(bad.size ? 1 : 0);
})();
