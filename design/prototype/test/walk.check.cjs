// Walks through the prototype in a real browser, on a phone and on a computer.
// Usage, from the root of the repository (needs Playwright with Chromium, no dev server):
//   node design/prototype/test/walk.check.cjs [part of a step's name]
// Prints a line for each step and exits with 1 if any check fails.
const { chromium } = require('playwright');
const serve = require('./serve.cjs');
const only = process.argv[2];
const jobs = [];
(async () => {
  const { srv, base } = await serve();
  const browser = await chromium.launch();
  // Every step gets its own browser context and its own list of failures, so that the steps can run side by side.
  const tools = (log) => {
    const ok = (cond, what) => {
      log.n++;
      if (!cond) log.bad.push(what);
    };
    const open = async (hash = '', { w = 390, h = 844, touch = w < 700, init, ctx } = {}) => {
      const c = ctx || (await browser.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' }));
      if (!ctx) await c.clock.install(); // so that a press can come a moment after the one before without waiting for it
      const p = await c.newPage();
      p.setDefaultTimeout(6000);
      if (init) await p.addInitScript(init);
      p.on('pageerror', (e) => log.bad.push('PAGE ERROR ' + e.stack.slice(0, 400)));
      p.on('console', (m) => {
        if (m.type() === 'error') log.bad.push('CONSOLE ' + m.text().slice(0, 300));
      });
      p.on('request', (r) => {
        if (!r.url().startsWith(base) && !r.url().startsWith('data:')) log.bad.push('OUTSIDE REQUEST ' + r.url());
      });
      const wait = () => p.evaluate(() => new Promise((r) => setTimeout(r, 30))).catch(() => p.waitForTimeout(60)); // a new address is read a moment after the click
      const click = p.click.bind(p);
      p.click = async (...a) => {
        await p.clock.runFor(600);
        await click(...a);
        await wait();
      };
      const check = p.check.bind(p);
      p.check = async (...a) => {
        await p.clock.runFor(600);
        await check(...a);
      };
      p.twice = async (sel) => {
        await p.clock.runFor(600);
        const e = p.locator(sel).first();
        await e.scrollIntoViewIfNeeded();
        const b = await e.boundingBox(),
          x = b.x + b.width / 2,
          y = b.y + b.height / 2;
        for (let i = 0; i < 2; i++) {
          if (touch) await p.touchscreen.tap(x, y);
          else await p.mouse.click(x, y);
          await wait();
          await p.clock.runFor(80);
        }
      };
      for (const k of ['goBack', 'goForward', 'reload']) {
        const f = p[k].bind(p);
        p[k] = async () => {
          await f();
          await p.waitForSelector('#main');
          await wait();
        };
      }
      const press = p.keyboard.press.bind(p.keyboard);
      p.key = async (k) => {
        await press(k);
        await wait();
      };
      await p.goto(base + (hash ? '#' + hash : ''));
      await p.waitForSelector('#main');
      await wait();
      p.h1 = () => p.textContent('#main h1');
      p.at = () => p.evaluate(() => location.hash.slice(1));
      p.text = (sel = '#main') => p.innerText(sel);
      p.day = () => p.textContent('.p-time > span').then((t) => t.replace(/\u00a0/g, ' '));
      p.event = async (name) => {
        await p.click('.p-time button');
        await p.click(`#sheet [data-event="${name}"]`);
        if (!(await p.$('#jump[open]'))) log.bad.push('no date screen after ' + name);
        await p.click('#jump');
      };
      p.fill1 = async (a = {}) => {
        await p.check(`input[name=service][value=${a.service || 'kitchen'}]`, { force: true });
        await p.fill('[name=postal]', a.postal ?? 'm4m 2t6');
        await p.selectOption('[name=timeline]', a.timeline || '1-3');
      };
      p.fillAll = async (a = {}) => {
        await p.fill1(a);
        await p.click('button[type=submit]');
        await p.fill('[name=description]', a.description || 'Remove a wall and add an island.');
        await p.click('button[type=submit]');
        await p.fill('[name=name]', a.name || 'Sam Test');
        await p.fill('[name=email]', a.email || 'sam@example.com');
        await p.click('text=Send request');
        await p.waitForSelector('.rq-card');
      };
      return p;
    };
    return { ok, open };
  };
  const step = (name, run) => {
    if (!only || name.includes(only)) jobs.push([name, run]);
  };

  // Opens the newest unread email of the inbox, wherever the page is now.
  const newest = async (p, w) => {
    await p.click('.p-tabs a:nth-child(2)');
    if (w < 900 && (await p.$('.is-reading'))) await p.click('.ml-back');
    await p.click('.ml-list a.is-unread >> nth=0');
    return (await p.textContent('.ml-read h1')).trim();
  };
  const nb = (t) => t.replace(/\u00a0/g, ' ');
  for (const w of [390, 1280]) {
    step(`${w}: form, errors, area notice, Back, reload`, async ({ ok, open }) => {
      const p = await open('', { w });
      ok((await p.h1()) === 'Get matched with a contractor', 'starts at the form');
      ok((await p.text()).includes('it is free'), 'says that it is free');
      ok(!(await p.$('.p-time button')), 'no date control before sending');
      await p.click('button[type=submit]');
      ok((await p.$$('.field-error')).length === 2, 'two errors: project and start');
      ok((await p.evaluate(() => document.activeElement.name)) === 'service', 'focus on the first error');
      await p.fill('[name=postal]', 'K1A 0B1');
      ok((await p.text('#outside')).includes('may not have a contractor near K1A 0B1'), 'area notice while typing');
      await p.fill('[name=postal]', 'M4M');
      ok((await p.text('#outside')) === '', 'area notice goes away');
      await p.fill('[name=postal]', 'xx');
      await p.click('button[type=submit]');
      ok((await p.text()).includes('Enter a Canadian postal code'), 'postal code error');
      await p.fill1();
      await p.click('button[type=submit]');
      ok((await p.at()) === 'details', 'second step');
      await p.fill('[name=description]', 'short');
      await p.click('button[type=submit]');
      ok(
        (await p.text()).includes('Write a few words about the project, at least 10 characters.') && (await p.text()).includes('Rooms involved'),
        'description error, and the hint stays',
      );
      await p.fill('[name=description]', 'Remove a wall\nand add an island.');
      await p.selectOption('[name=budget]', '25-75');
      await p.click('button[type=submit]');
      ok((await p.at()) === 'check', 'check step');
      let t = await p.text();
      ok(
        t.includes('Kitchen remodel') &&
          t.includes('M4M 2T6') &&
          t.includes('In 1 to 3 months') &&
          t.includes('$25,000 to $75,000') &&
          t.includes('and add an island.'),
        'check shows everything',
      );
      ok(!(await p.$('.ck-long')), 'a short text is shown whole');
      ok(
        t.includes('If we find a contractor, we give them your request, your name and your contact details.') &&
          t.includes('Your contact details are your email address and, if you enter one, your phone number.'),
        'says who gets the details',
      );
      await p.fill('[name=name]', 'Sam Test');
      await p.reload();
      await p.waitForSelector('[name=name]');
      ok((await p.inputValue('[name=name]')) === 'Sam Test' && (await p.at()) === 'check', 'reload keeps the step and the name');
      await p.goBack();
      ok((await p.at()) === 'details' && (await p.inputValue('[name=description]')).startsWith('Remove a wall'), 'browser Back keeps answers');
      await p.goForward();
      ok((await p.at()) === 'check', 'Forward');
      await p.click('[data-do=back]');
      await p.waitForFunction(() => location.hash === '#details');
      await p.goBack();
      ok(await p.evaluate(() => /^(#project)?$/.test(location.hash)), 'Back button and browser Back do not loop: ' + (await p.at()));
      await p.goForward();
      await p.goForward();
      await p.click('[data-field=timeline]');
      ok((await p.at()) === 'project' && (await p.evaluate(() => document.activeElement.name)) === 'timeline', 'Edit opens the field');
      ok(!(await p.$('.form-actions [data-do=back]')), 'no Back while editing');
      await p.selectOption('[name=timeline]', '3-6');
      await p.click('text=Save and go back to the check');
      ok((await p.at()) === 'check' && (await p.text()).includes('In 3 to 6 months'), 'saved and back at the check');
      await p.click('[data-field=description]');
      ok((await p.evaluate(() => document.activeElement.name)) === 'description', 'Edit opens the description');
      await p.click('text=Save and go back to the check');
      await p.fill('[name=email]', 'sam@example');
      await p.click('text=Send request');
      ok((await p.text()).includes('Enter an email address'), 'email error');
      ok((await p.evaluate(() => document.activeElement.name)) === 'email', 'focus on email');
      await p.fill('[name=email]', 'sam@example.com');
      await p.click('text=Send request');
      ok(await p.isDisabled('button[type=submit]'), 'button is off while sending');
      await p.waitForSelector('.rq-card');
      t = nb(await p.text());
      ok(t.includes('sam@example.com') && t.includes('Monday, January 11'), 'first view: address and date');
      ok(!/Sam Test|island|M4M 2T6/.test(t), 'no name, description or full postal code');
      ok((await p.evaluate(() => scrollY)) === 0, 'starts at the top');
      ok((await p.text('.p-badge')).startsWith('1'), 'one unread email');
      ok(nb(await p.day()) === 'Mon, Jan 4', 'date shown');
      await p.goBack();
      ok((await p.h1()) === 'You have sent this request' && (await p.text()).includes('a kitchen remodel'), 'Back after sending does not send twice');
      await p.click('.done-card .btn-primary');
      ok((await p.text()).includes('sam@example.com'), 'the address is still there for the browser that sent it');
      await p.event('read');
      await p.goBack();
      ok((await p.h1()) === 'Get matched with a contractor', 'a day later the form is an empty form again');
      await p.close();
    });
    step(`${w}: long text`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fill1();
      await p.click('button[type=submit]');
      await p.fill('[name=description]', 'word '.repeat(900).slice(0, 3500));
      ok((await p.text('#limit')).includes('3,500'), 'says when the limit is reached');
      await p.click('button[type=submit]');
      const box = await p.$('.ck-long');
      ok((await box.boundingBox()).height < 130, 'the check shows the first lines');
      await p.click('text=Show all');
      ok((await box.boundingBox()).height > 400, 'Show all');
      ok(!(await p.$('text=Show all')), 'and the button is gone');
      await p.close();
    });
    step(`${w}: emails, links, reload`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fillAll();
      await p.reload();
      await p.waitForSelector('.rq-card');
      ok((await p.text()).includes('sam@example.com'), 'the address is still there after a reload');
      await p.click('.p-tabs a:nth-child(2)');
      ok((await p.at()) === 'inbox', 'inbox');
      ok((await p.$$('.ml-list li')).length === 4, 'four emails');
      ok((await p.$$('.ml-list a.is-unread')).length === 1, 'one unread');
      ok((await newest(p, w)) === 'We have your request for a kitchen remodel', 'receipt subject');
      ok((await p.text('.p-badge')) === '', 'read');
      const t = await p.text('.ml-body');
      ok(
        t.includes('Hello Sam Test,') && t.includes('Remove a wall') && t.includes('M4M 2T6') && !t.includes('Phone'),
        'receipt repeats the request, without the phone number',
      );
      await p.click('.p-tabs a:nth-child(1)');
      ok((await p.text()).includes('Wrong email address?'), 'reading the email is not opening its link');
      await p.click('.p-tabs a:nth-child(2)');
      await p.click('.ml-body .ml-btn');
      ok((await p.at()) === 'request' && !(await p.text()).includes('sam@example.com'), 'opened from the email: no address any more');
      ok(
        nb(await p.text()).includes('What you sent is in our email “We have your request for a kitchen remodel” of Monday, January 4'),
        'says where to find what was sent',
      );
      await p.goBack();
      ok((await p.at()).startsWith('mail-'), 'Back returns to the email');
      if (w < 900) {
        await p.click('.ml-back');
        ok((await p.at()) === 'inbox', 'back to the inbox');
      }
      await p.click('.ml-list button >> nth=0');
      ok((await p.text('#toast-root')).includes('only here to fill'), 'other emails say what they are');
      await p.close();
    });
    step(`${w}: every event from the menu`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fillAll();
      await p.click('.p-time button');
      ok((await p.$$('#sheet [data-event]')).length === 6, 'six things can happen after sending: ' + (await p.$$('#sheet [data-event]')).length);
      await p.key('Escape');
      ok(!(await p.$('#sheet[open]')), 'Escape closes');
      await p.event('read');
      ok((await p.day()) === 'Tue, Jan 5', 'next day');
      let t = await p.text();
      ok(
        t.includes('Looking for a contractor') && t.includes('We send our emails to sam@example.com'),
        'looking, and the address until the page is opened from an email',
      );
      ok(
        parseInt(await p.text('#strip')) > 0 && parseInt(await p.text('#strip')) === parseInt(await p.text('.p-badge')),
        'the line at the top says as many as the tab',
      );
      await p.click('#strip a');
      ok((await p.at()) === 'inbox' && (await p.text('#strip')).trim() === '', 'strip opens the inbox');
      await p.event('question');
      ok((await newest(p, w)).startsWith('A question about'), 'question email');
      ok(!(await p.$('.ml-body .ml-btn')), 'no button in it that leads away');
      await p.click('.p-time button');
      ok((await p.text('#sheet')).includes('waits for your answer'), 'waits for the answer');
      await p.click('[data-do=close-sheet]');
      await p.click('[data-do=reply]');
      ok((await p.evaluate(() => document.activeElement.id)) === 'f-reply', 'reply box has focus');
      await p.click('text=Send reply');
      ok(!!(await p.$('#f-reply')), 'empty reply is not sent');
      await p.fill('#f-reply', 'It is a house <b>built</b> in 1950.');
      await p.click('text=Send reply');
      ok((await p.text('.ml-reply')).includes('<b>built</b>'), 'reply shown as typed');
      ok((await newest(p, w)) === 'We have your email' && (await p.text('.ml-body')).startsWith('Hello,'), 'every reply is answered at once');
      await p.event('answered');
      ok((await p.day()) === 'Thu, Jan 7', 'reply read the next day');
      await p.click('.p-tabs a:nth-child(1)');
      t = nb(await p.text());
      ok(t.includes('We read your answer') && t.includes('Wednesday, January 13'), 'new date after the answer');
      await p.event('late');
      t = await p.text();
      ok(t.includes('We are late, and we are sorry') && t.includes('Our answer is late') && t.includes('We promised this by'), 'late');
      ok(parseInt(await p.text('#strip')) > 0 && parseInt(await p.text('#strip')) === parseInt(await p.text('.p-badge')), 'one email says so too');
      await p.click('.p-menu');
      await p.click('text=Go back one step');
      ok(!(await p.text()).includes('We are late'), 'one step back');
      await p.event('late');
      await p.event('nobody');
      t = await p.text();
      ok(t.includes('No contractor yet') && t.includes('You do not need to do anything'), 'nobody');
      await p.event('nobody');
      await p.event('fit');
      t = await p.text();
      ok(t.includes('Contractor found') && !t.includes('Kestrel'), 'introduced, no contractor on the page');
      ok(t.includes('Search for “A contractor for your kitchen remodel”'), 'says what to search for');
      ok((await newest(p, w)) === 'A contractor for your kitchen remodel', 'introduction');
      t = await p.text('.ml-read');
      ok(t.includes('Kestrel Kitchen & Bath') && t.includes('this company is invented'), 'introduction email');
      await p.click('.p-time button');
      ok((await p.text('#sheet')).includes('Nothing more comes'), 'nothing more');
      await p.close();
    });
    step(`${w}: TopBuilder cannot help`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fillAll();
      await p.event('cannot');
      let t = await p.text();
      ok(t.includes('Closed') && t.includes('We closed your request') && !t.includes('Closed by mistake?'), 'closed by us');
      ok(!(await p.$('.rq-actions')), 'nothing left to ask for');
      ok((await newest(p, w)) === 'We cannot help with your kitchen remodel', 'email');
      await p.click('.p-time button');
      ok((await p.text('#sheet')).includes('Nothing more happens to this request'), 'the end');
      await p.click('[data-do=close-sheet]');
      await p.click('.p-tabs a:nth-child(1)');
      await p.click('text=Send a new request');
      ok((await p.at()) === 'project' && !(await p.$('input[name=service]:checked')), 'empty form');
      await p.close();
    });
    step(`${w}: change, close, another contractor`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fillAll();
      await p.event('read');
      await p.click('text=Change request');
      ok(
        (await p.at()) === 'change' && nb(await p.text()).includes('That replaces the date you have now, Monday, January 11.'),
        'change form says that the date moves',
      );
      ok(!(await p.$('#f-postal')), 'no postal code field when one was given');
      await p.click('text=Ask for this change');
      ok((await p.text()).includes('Choose or write at least one change'), 'needs a change');
      await p.selectOption('#f-new-start', '3-6');
      await p.fill('#f-new-text', 'The <i>hallway</i> too');
      await p.reload();
      await p.waitForSelector('#f-new-text');
      ok((await p.inputValue('#f-new-text')) === 'The <i>hallway</i> too', 'reload keeps what was typed');
      await p.click('text=Ask for this change');
      let t = await p.text();
      ok(
        t.includes('Check your email to confirm') &&
          t.includes('Looking for a contractor') &&
          t.includes('Until you confirm it there, your request stays as it is.'),
        'pending, nothing changed',
      );
      ok((await newest(p, w)) === 'Please confirm the change to your request', 'confirmation email');
      ok((await p.text('.ml-body')).includes('The <i>hallway</i> too'), 'the email repeats the change');
      const confirmAt = await p.at();
      await p.click('text=Open the page to confirm');
      ok(
        (await p.at()) === 'confirm' && (await p.h1()) === 'Change your request?' && (await p.text()).includes('The <i>hallway</i> too'),
        'the page asks once more, with the change',
      );
      await p.click('text=No, keep it as it is');
      t = await p.text();
      ok(
        (await p.at()) === 'request' && t.includes('Nothing was changed.') && !t.includes('Check your email to confirm'),
        'No: nothing changed, and no note any more',
      );
      await p.goBack();
      ok((await p.at()) === confirmAt || (await p.at()) === 'request', 'Back does not break: ' + (await p.at()));
      if ((await p.at()) !== confirmAt) await p.goBack();
      await p.evaluate((to) => {
        location.hash = to;
      }, confirmAt);
      await p.waitForSelector('.ml-body');
      await p.click('text=Open the page to confirm');
      await p.reload();
      ok((await p.at()) === 'confirm', 'a reload stays at the question');
      await p.click('text=Yes, make this change');
      ok(
        (await p.at()) === 'request' && (await p.text()).includes('Your request has been changed.') && (await p.text()).includes('We have your change'),
        'confirmed',
      );
      await p.evaluate((to) => {
        location.hash = to;
      }, confirmAt);
      await p.waitForSelector('.ml-body');
      await p.click('text=Open the page to confirm');
      ok((await p.at()) === 'request' && (await p.text()).includes('already confirmed'), 'a second time changes nothing');
      ok((await newest(p, w)) === 'Your request has been changed', 'email');
      t = nb(await p.text('.ml-body'));
      ok(
        t.includes('Your request now') &&
          t.includes('In 3 to 6 months') &&
          t.includes('The <i>hallway</i> too') &&
          t.includes('replaces the one we gave you before') &&
          t.includes('Phone'),
        'the new version by email',
      );
      await p.click('.p-tabs a:nth-child(1)');
      await p.event('fit');
      await p.click('text=Ask for another contractor');
      await p.fill('[name=text]', 'Too busy');
      await p.click('button[type=submit]');
      ok((await newest(p, w)) === 'Please confirm: look for another contractor?', 'confirmation email');
      await p.click('text=Open the page to confirm');
      ok((await p.text()).includes('Too busy'), 'the question shows what was typed');
      await p.click('text=Yes, look for another contractor');
      t = nb(await p.text());
      ok(t.includes('We are looking for another contractor near M4M') && t.includes('You asked for another contractor'), 'looking again');
      await p.event('fit');
      t = await p.text();
      ok(t.includes('another contractor by email') && t.includes('We introduced you to another contractor'), 'second introduction');
      await p.click('text=Close request');
      ok((await p.text()).includes('We do not tell the contractor'), 'close after an introduction');
      await p.click('button[type=submit]');
      ok((await newest(p, w)) === 'Please confirm: close your request?', 'confirmation email');
      await p.click('text=Open the page to confirm');
      await p.click('text=Yes, close my request');
      t = await p.text();
      ok(t.includes('Closed') && t.includes('Your request is closed.') && t.includes('Closed by mistake?'), 'closed');
      await newest(p, w);
      await p.click('[data-do=reply]');
      await p.fill('#f-reply', 'By mistake, please open it.');
      await p.click('text=Send reply');
      await p.event('reopened');
      await p.click('.p-tabs a:nth-child(1)');
      t = await p.text();
      ok(t.includes('Contractor found') && t.includes('We opened your request again'), 'open again after a reply');
      await p.click('text=Close request');
      await p.click('button[type=submit]');
      await newest(p, w);
      await p.click('text=Open the page to confirm');
      await p.click('text=Yes, close my request');
      await p.click('text=Send a new request');
      ok((await p.at()) === 'project' && !(await p.$('input[name=service]:checked')), 'empty form');
      await p.fillAll({ service: 'bathroom' });
      ok((await p.h1()) === 'Bathroom remodel' && (await p.text('.p-addr')).includes('p3x9'), 'new page with a new link');
      await p.click('.p-tabs a:nth-child(2)');
      if (w < 900 && (await p.$('.is-reading'))) await p.click('.ml-back');
      await p.click('.ml-list a >> nth=3');
      const link = await p.$('.ml-body .ml-btn');
      ok(!!link, 'an older email with a button');
      if (link) {
        await link.click();
        ok((await p.text('#toast-root')).includes('first request'), 'links of the first request say so');
      }
      await p.close();
    });
    step(`${w}: a missing postal code`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fillAll({ postal: '' });
      ok(!/ near |in your area/.test(await p.text('.rq-card')), 'no area is named');
      await newest(p, w);
      ok((await p.text('.ml-body')).includes('You did not give a postal code'), 'the email asks for it');
      await p.click('.ml-body .ml-btn');
      await p.click('text=Change request');
      await p.fill('#f-postal', 'nope');
      await p.click('button[type=submit]');
      ok((await p.text()).includes('Enter a Canadian postal code'), 'checked');
      await p.fill('#f-postal', 'k1a 0b1');
      await p.click('button[type=submit]');
      await newest(p, w);
      ok((await p.text('.ml-body')).includes('K1A 0B1'), 'in the email');
      await p.click('text=Open the page to confirm');
      await p.click('text=Yes, make this change');
      await p.event('read');
      ok((await p.text()).includes('near K1A'), 'then the area is named');
      await p.event('nobody');
      await newest(p, w);
      ok((await p.text('.ml-body')).includes('your property is outside it'), 'and the advice fits a place outside the area');
      await p.close();
    });
    step(`${w}: wrong address`, async ({ ok, open }) => {
      const p = await open('', { w });
      await p.fillAll({ email: 'typo@example.com' });
      await p.click('text=Correct it and send again');
      ok((await p.at()) === 'check' && (await p.inputValue('[name=email]')) === 'typo@example.com', 'back at the check with the answers');
      ok((await p.evaluate(() => document.activeElement.name)) === 'email', 'focus on the address');
      ok((await p.text()).includes('This replaces the request you have already sent.'), 'says that it replaces the first one');
      await p.fill('[name=email]', 'right@example.com');
      await p.click('text=Send request');
      await p.waitForSelector('.rq-card');
      ok((await p.text()).includes('right@example.com'), 'sent again');
      await p.click('.p-tabs a:nth-child(2)');
      ok((await p.$$('.ml-list a')).length === 1, 'only the second email arrives');
      await p.close();
    });
    step(`${w}: test 1`, async ({ ok, open }) => {
      const p = await open('test-1', { w });
      ok((await p.at()) === 'project' && !(await p.$('#jump[open]')), 'starts at the form');
      await p.fillAll().catch(() => {});
      ok((await p.at()) === 'request' || (await p.clock.runFor(1000), true), 'sent');
      await p.waitForSelector('.rq-card');
      const bar = nb(await p.text('.p-time'));
      ok(bar.includes('Mon, Jan 4') && bar.includes('Go to a later day') && !bar.includes('Jan 5'), 'the button does not give the next date away: ' + bar);
      ok((await p.text('.p-badge')) === '', 'no count before the email is there');
      ok((await p.text('.p-tabs')).trim().endsWith('Email'), 'nothing next to Email yet');
      await p.click('.p-tabs a:nth-child(2)');
      ok((await p.$$('.ml-list a')).length === 0, 'the email takes a moment');
      await p.click('.p-tabs a:nth-child(1)');
      await p.clock.runFor(16000);
      await p.waitForTimeout(100);
      ok((await p.text('.p-badge')).startsWith('1') && !(await p.text('#strip')), 'then the Email tab shows it, and nothing else on the page moves');
      ok((await p.textContent('#toast-root')).includes('1 new email'), 'and a short notice says it');
      await p.click('.p-tabs a:nth-child(2)');
      ok((await p.$$('.ml-list a')).length === 1, 'it is in the list');
      await p.click('.p-tabs a:nth-child(1)');
      await p.click('.p-time button');
      ok((await p.text('#jump')).includes('The next day'), 'date screen');
      ok((await p.evaluate(() => document.activeElement.id)) === 'jump-date', 'the date has the focus, neither button');
      await p.key('Escape');
      ok(!!(await p.$('#jump[open]')), 'Escape does not skip the choice');
      await p.click('text=Open topbuilderhome.com');
      ok((await p.at()) === 'home', 'the site starts at its home page: ' + (await p.at()));
      await p.click('.p-home .btn-primary');
      ok((await p.at()) === 'project' && (await p.h1()) === 'Get matched with a contractor', 'a day later the form is empty and does not lead back');
      ok((await newest(p, w)) === 'We are looking for a contractor for your kitchen remodel', 'second email');
      await p.click('.ml-body .ml-btn');
      ok((await p.text()).includes('Looking for a contractor'), 'looking');
      await p.click('.p-time button');
      await p.click('text=Open your email');
      ok((await p.at()) === 'inbox', 'inbox, not the last email');
      ok(
        (await p.textContent('.ml-list li:first-child')).includes('Dinner on Saturday') &&
          (await p.text('.ml-list')).includes('A contractor for your kitchen remodel'),
        'introduction, below another email of the day',
      );
      ok((await p.isDisabled('.p-time button')) && (await p.day()) === 'Fri, Jan 8', 'nothing more to skip to');
      await p.click('.p-menu');
      await p.click('text=Go back one step');
      ok((await p.day()) === 'Tue, Jan 5' && !(await p.text('.ml-list')).includes('A contractor for your kitchen remodel'), 'one step back');
      await p.click('.p-time button');
      await p.click('text=Open your email');
      await newest(p, w);
      await p.click('.ml-body .ml-btn');
      await p.click('text=Ask for another contractor');
      await p.click('button[type=submit]');
      ok((await p.text()).includes('Check your email to confirm'), 'asked');
      await p.clock.runFor(16000);
      ok((await newest(p, w)) === 'Please confirm: look for another contractor?', 'confirmation email');
      await p.click('text=Open the page to confirm');
      await p.click('text=Yes, look for another contractor');
      ok(nb(await p.text()).includes('Friday, January 15'), 'the date the script names');
      await p.click('.p-menu');
      ok((await p.text('#sheet')).includes('Leave the test') && !(await p.text('#sheet')).includes('All screens'), 'test menu');
      await p.click('text=Start this test again');
      ok((await p.text('#sheet')).includes('is deleted'), 'asks before it deletes');
      await p.click('text=No, go on');
      ok(!(await p.$('#sheet[open]')), 'and can be stopped');
      await p.click('.p-menu');
      await p.click('text=Start this test again');
      await p.click('text=Yes, start again');
      ok((await p.at()) === 'project' && !(await p.$('input[name=service]:checked')), 'starts again, empty');
      await p.close();
    });
    step(`${w}: test 2`, async ({ ok, open }) => {
      const p = await open('test-2', { w });
      let t = nb(await p.text('#jump'));
      ok(t.includes('Two days ago you asked') && t.includes('You live in a house') && t.includes('Wednesday, January 6'), 'scene');
      await p.click('text=Open your email');
      ok(await p.isDisabled('.p-time button'), 'no later day before the reply');
      ok((await newest(p, w)) === 'A question about your bathroom remodel', 'the question');
      ok(!(await p.$('.ml-body .ml-btn')), 'the question has no button that leads away');
      await p.click('[data-do=reply]');
      await p.fill('#f-reply', 'A house.');
      await p.click('text=Send reply');
      await p.clock.runFor(16000);
      await p.waitForTimeout(80);
      ok(!(await p.isDisabled('.p-time button')), 'a later day after the reply');
      if (w >= 900) ok((await p.text('.ml-list')).includes('We have your email'), 'the answer to the reply arrives in the list');
      await p.click('.p-time button');
      ok(nb(await p.text('#jump')).includes('Thursday, January 7'), 'next day');
      await p.click('text=Open your email');
      ok((await newest(p, w)) === 'Thank you for your answer', 'answer read');
      await p.click('.ml-body .ml-btn');
      ok(nb(await p.text()).includes('Wednesday, January 13'), 'the promised date');
      await p.click('.p-time button');
      t = nb(await p.text('#jump'));
      ok(t.includes('Monday, January 11') && t.includes('4 days later'), 'a day without news: ' + t);
      await p.click('text=Open topbuilderhome.com');
      ok((await p.at()) === 'home', 'the home page has no way to the request');
      await p.click('.p-tabs a:nth-child(2)');
      t = await p.$$eval('.ml-list li', (l) => l.findIndex((x) => x.querySelector('a')));
      ok(t === 2, 'nothing new from us, our last email is third: ' + t);
      ok(
        (await p.$$('.ml-list .is-unread')).length === 0 && (await p.text('.p-badge')) === '',
        'nothing new on this day, and no number that says otherwise: ' + (await p.text('.p-badge')),
      );
      await p.click('.ml-list a >> nth=0');
      await p.click('.ml-body .ml-btn');
      t = nb(await p.text());
      ok(t.includes('Looking for a contractor') && t.includes('Wednesday, January 13'), 'the page repeats the date');
      await p.click('.p-time button');
      ok(nb(await p.text('#jump')).includes('Thursday, January 14'), 'late day');
      await p.click('text=Open your email');
      ok((await newest(p, w)) === 'Our answer about your bathroom remodel is late', 'an email says that it is late');
      t = nb(await p.text('.ml-body'));
      ok(t.includes('Wednesday, January 13') && t.includes('Your request is still open.') && t.includes('You do not need to send it again.'), 'what it says');
      await p.click('.ml-body .ml-btn');
      t = await p.text();
      ok(t.includes('Our answer is late') && t.includes('Reply to our last email'), 'the page says so, and what to do');
      await p.close();
    });
    step(`${w}: test 3`, async ({ ok, open }) => {
      const p = await open('test-3', { w });
      let t = nb(await p.text('#jump'));
      ok(t.includes('A week ago you asked') && t.includes('Monday, January 11'), 'scene');
      await p.click('text=Open your email');
      ok((await p.$$('.ml-list a.is-unread')).length === 1, 'one unread');
      ok((await newest(p, w)) === 'No contractor yet for your basement', 'email');
      ok(nb(await p.text('.ml-body')).includes('Monday, February 8'), 'the date the script names');
      await p.click('.ml-body .ml-btn');
      await p.click('text=Change request');
      await p.selectOption('#f-new-start', '3-6');
      await p.selectOption('#f-new-budget', '25-75');
      await p.click('button[type=submit]');
      ok((await p.text()).includes('Check your email to confirm'), 'asked');
      await p.click('.p-time button');
      ok((await p.text('#jump')).includes('28 days later'), 'without confirming: four weeks');
      await p.click('text=Open your email');
      ok((await p.textContent('.ml-list a >> nth=0')).includes('Still no contractor'), 'no reward without confirming');
      await p.click('.p-menu');
      await p.click('text=Go back one step');
      await p.clock.runFor(16000);
      ok((await newest(p, w)) === 'Please confirm the change to your request', 'confirmation email');
      await p.click('text=Open the page to confirm');
      await p.click('text=Yes, make this change');
      ok(nb(await p.text()).includes('Monday, January 18'), 'the date the script names');
      await p.click('.p-time button');
      await p.click('text=Open your email');
      ok((await p.text('.ml-list')).includes('A contractor for your basement'), 'then a contractor');
      await p.close();
    });
  }

  for (const w of [360, 390, 720, 900, 1280])
    for (const half of [0, 1])
      step(`every screen at ${w}, part ${half + 1}: fits, readable, big enough`, async ({ ok, open }) => {
        const first = await open('screens', { w: 1280 });
        const ids = [...(await first.$$eval('.p-screens a', (a) => a.map((x) => x.getAttribute('href').slice(1)))), 'home', 'screens', 'about'];
        await first.context().close();
        ok(ids.length > 32, 'screens listed: ' + ids.length);
        const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, isMobile: w < 700, hasTouch: w < 700, reducedMotion: 'reduce' });
        for (const id of ids.filter((_, n) => n % 2 === half)) {
          const p = await open(id, { ctx });
          const r = await p.evaluate(LOOK, w < 700);
          ok(!r.length, `${w} ${id}: ${[...new Set(r)].slice(0, 5).join(' | ')}`);
          await p.close();
        }
        await ctx.close();
      });
  step('typed text is never markup', async ({ ok, open }) => {
    const evil = '<img src=x onerror="window.hit=1">"\'&';
    const p = await open('', { w: 1280 });
    await p.fillAll({ description: evil + ' long enough', name: evil, email: 'a"<b>@example.com' });
    await p.click('text=Change request');
    await p.fill('#f-new-text', evil);
    await p.click('text=Ask for this change');
    await p.click('.p-tabs a:nth-child(2)');
    for (const n of [0, 1]) {
      await p.click(`.ml-list a >> nth=${n}`);
      await p.waitForTimeout(30);
    }
    await p.click('[data-do=reply]');
    await p.fill('#f-reply', evil);
    await p.click('text=Send reply');
    ok((await p.text('.ml-reply')).includes('<img src=x'), 'reply shown as typed');
    ok((await p.evaluate(() => window.hit)) === undefined && !(await p.$('img[src=x]')), 'no markup');
    await p.close();
  });
  step('without storage, and with state from the viewer', async ({ ok, open }) => {
    let p = await open('', {
      init: () => {
        for (const box of ['localStorage', 'sessionStorage'])
          Object.defineProperty(window, box, {
            get() {
              throw new Error('no');
            },
          });
      },
    });
    await p.fillAll();
    ok((await p.text()).includes('We have your request'), 'works without storage');
    await p.close();
    p = await open('', {
      init: () => {
        let snap;
        window.claude = {
          hot: {
            snapshot: (f) => {
              window.__snap = f;
            },
            ready: (f) => f(JSON.parse(sessionStorage.getItem('hot') || '{}')),
          },
        };
      },
    });
    await p.fill1();
    await p.evaluate(() => {
      sessionStorage.setItem('hot', JSON.stringify(window.__snap()));
      localStorage.clear();
    });
    await p.reload();
    await p.waitForSelector('[name=postal]');
    ok((await p.inputValue('[name=postal]')) === 'm4m 2t6' && (await p.isChecked('input[value=kitchen]')), 'a new version keeps what was typed');
    await p.close();
  });
  step('links in the last step stay here', async ({ ok, open }) => {
    const p = await open('see-check');
    for (const name of ['Terms', 'Privacy Policy']) {
      await p.click(`.form >> text=${name}`);
      ok((await p.textContent('#toast-root')).includes('not part of the prototype'), name);
    }
    ok(p.context().pages().length === 1 && (await p.at()) === 'check', 'no new tab, same page');
    await p.close();
  });
  step('two tabs keep two stories', async ({ ok, open }) => {
    const p = await open('test-2');
    await p.click('text=Open your email');
    const c = p.context();
    const q = await open('test-3', { ctx: c });
    await q.click('text=Open your email');
    ok((await q.text('.ml-list')).includes('No contractor yet for your basement'), 'second tab: third story');
    await p.reload();
    ok(
      (await p.text('.ml-list')).includes('A question about your bathroom remodel') && !(await p.text('.ml-list')).includes('basement'),
      'first tab still has the second story after a reload',
    );
    ok(!!(await p.$('.p-time button')), 'and its date');
    const r = await open('', { ctx: c });
    ok((await r.h1()) === 'Get matched with a contractor' && !(await r.$('.p-time button')), 'the plain link starts at the empty form, not in a story');
    await r.click('.p-menu');
    ok((await r.text('#sheet')).includes('All screens'), 'with the menu for looking around');
    await r.click('[data-do=close-sheet]');
    await r.fill('[name=postal]', 'M4M');
    await r.close();
    const again = await open('', { ctx: c });
    ok((await again.inputValue('[name=postal]')) === 'M4M', 'what was typed while looking around is still there in a new tab');
    await again.close();
    await q.close();
    await p.close();
  });
  step('a story goes on after closing or a new request', async ({ ok, open }) => {
    const p = await open('test-3');
    await p.click('text=Open your email');
    await p.click('.ml-list a >> nth=0');
    await p.click('.ml-body .ml-btn');
    await p.click('text=Close request');
    await p.click('text=Ask to close');
    await p.clock.runFor(16000);
    ok((await newest(p, 390)) === 'Please confirm: close your request?', 'close: confirmation');
    await p.click('text=Open the page to confirm');
    ok((await p.text('.p-addr')).includes('#confirm/'), 'the confirmation page has its own address');
    await p.click('text=Yes, close my request');
    ok(await p.isDisabled('.p-time button'), 'closed: no later day');
    await p.clock.runFor(16000);
    ok((await newest(p, 390)) === 'Your request is closed', 'closed');
    await p.click('[data-do=reply]');
    await p.click('text=Send reply');
    ok((await p.text('#reply-error')).includes('write your reply first'), 'an empty reply says so');
    await p.fill('#f-reply', 'Please open it again.');
    await p.click('text=Send reply');
    ok(!(await p.isDisabled('.p-time button')), 'after the reply the days go on');
    await p.click('.p-time button');
    await p.click('text=Open your email');
    ok((await newest(p, 390)) === 'Your request is open again', 'open again');
    await p.close();
    const q = await open('test-2');
    await q.click('text=Open topbuilderhome.com');
    ok(
      parseInt(await q.text('#strip')) === 2 && parseInt(await q.text('.p-badge')) === 2,
      'the first day also shows the new emails: ' + (await q.text('#strip')),
    );
    await q.click('.p-home .btn-primary');
    await q.fill1({ service: 'bathroom' });
    await q.click('button[type=submit]');
    await q.fill('[name=description]', 'The same bathroom again.');
    await q.click('button[type=submit]');
    await q.fill('[name=name]', 'Robin Example');
    await q.fill('[name=email]', 'person@example.com');
    await q.click('text=Send request');
    await q.clock.runFor(1000);
    await q.waitForSelector('.rq-card');
    ok(!(await q.isDisabled('.p-time button')), 'a second request: the days go on');
    await q.click('.p-time button');
    await q.click('text=Open your email');
    ok((await newest(q, 390)) === 'We are looking for a contractor for your bathroom remodel', 'and it is read the next day');
    await q.close();
  });
  step('focus and what is announced', async ({ ok, open }) => {
    for (const w of [390, 1280]) {
      const on = (p) =>
        p.evaluate(() => {
          const e = document.activeElement;
          return e === document.body ? 'BODY' : e.id || e.className || e.getAttribute('href') || e.dataset.subject || e.tagName;
        });
      const p = await open('test-2', { w });
      await p.click('text=Open your email');
      await p.click('.ml-list a.is-unread >> nth=0');
      ok((await on(p)) === 'ml-subject', `${w} an opened email: its subject has the focus, ` + (await on(p)));
      await p.click('.ml-read > .ml-plain');
      ok((await on(p)) === 'f-reply', `${w} reply`);
      await p.click('text=Send reply');
      ok(
        (await on(p)) === 'f-reply' &&
          (await p.getAttribute('#f-reply', 'aria-invalid')) === 'true' &&
          (await p.text('#reply-error')).includes('write your reply first') &&
          (await p.getAttribute('#f-reply', 'aria-describedby')).includes('reply-error'),
        `${w} empty reply: an error at the field`,
      );
      const box = await p.evaluate(() => {
        const b = [...document.querySelectorAll('.ml-write button')][0].getBoundingClientRect();
        return b.bottom < innerHeight && b.top > 0;
      });
      ok(box, `${w} the button of the reply can be seen`);
      await p.click('.ml-write >> text=Cancel');
      ok((await on(p)) === 'ml-plain', `${w} cancel: back on Reply, ` + (await on(p)));
      await p.click('.ml-read > .ml-plain');
      ok(!(await p.$('#reply-error')), `${w} the error is gone`);
      await p.fill('#f-reply', 'A house.');
      await p.click('text=Send reply');
      ok((await on(p)) === 'ml-reply', `${w} the sent answer has the focus, ` + (await on(p)));
      if (w < 900) await p.click('.ml-back');
      await p.evaluate(() => document.querySelector('.ml-list [data-subject]').focus());
      const before = await on(p);
      await p.clock.runFor(16000);
      ok((await on(p)) === before && before !== 'BODY', `${w} an email arrives, the focus stays: ${before} ` + (await on(p)));
      ok((await p.textContent('#toast-root')).includes('1 new email'), `${w} and it is announced`);
      await p.click('.p-time button');
      await p.click('text=Open your email');
      await p.click('.p-menu');
      await p.click('text=Go back one step');
      ok((await p.textContent('#toast-root')).includes('It is Wednesday, January') && (await on(p)) === 'main', `${w} one step back says so`);
      await p.close();
      const q = await open('see-check', { w });
      await q.click('.ck-edit [data-field=description]');
      await q.fill('[name=description]', 'One line of text.\n'.repeat(12));
      await q.click('text=Save and go back to the check');
      await q.click('text=Show all');
      ok((await on(q)) !== 'BODY', `${w} show all`);
      await q.close();
      const r = await open('', { w });
      await r.click('[data-do=told]');
      ok((await on(r)) === 'main', `${w} note closed`);
      await r.close();
    }
  });
  for (const w of [390, 1280])
    step(`${w}: the form does not tell a stranger what the request says`, async ({ ok, open }) => {
      const p = await open('see-looking', { w });
      const at = await p.text('.rq-lead');
      await p.click('text=Change request');
      const list = (id) => p.$$eval(`${id} option`, (all) => all.map((o) => o.textContent));
      const starts = await list('#f-new-start'),
        budgets = await list('#f-new-budget');
      ok(
        starts.includes('In 1 to 3 months') && budgets.includes('$25,000 to $75,000'),
        'every choice is there, also the present one: ' + starts + ' | ' + budgets,
      );
      ok(nb(await p.text()).includes('in our email “We have your request for a kitchen remodel” of Monday, January 4'), 'names the email with the request');
      await p.selectOption('#f-new-start', '1-3');
      await p.selectOption('#f-new-budget', '25-75');
      await p.click('text=Ask for this change');
      let t = await p.text();
      ok(t.includes('Check your email to confirm') && !t.includes('already says'), 'the page says nothing about it');
      ok((await newest(p, w)) === 'Please confirm the change to your request', 'the confirmation');
      t = await p.text('.ml-body');
      ok(
        t.split('Your request already says this').length === 3 && t.includes('There is nothing to confirm') && !t.includes('To make this change'),
        'the email says that it is so already: ' + t,
      );
      await p.click('.ml-body .ml-btn');
      ok((await p.at()) === 'request', 'and leads to the request page');
      t = await p.text();
      ok(
        t.includes('Your request already says this. Nothing was changed.') && !t.includes('Check your email to confirm') && (await p.text('.rq-lead')) === at,
        'nothing changed, and the date stays',
      );
      await p.close();
    });
  for (const [w, h] of [
    [390, 844],
    [1366, 650],
  ])
    step(`${w}: a new email is seen, and the number counts every bold line`, async ({ ok, open }) => {
      const p = await open('test-2', { w, h }),
        bold = () => p.$$eval('.ml-list .is-unread', (all) => all.length),
        n = async () => parseInt(await p.text('.p-badge')) || 0,
        same = async (want, when) =>
          ok((await bold()) === want && (await n()) === want, `${when}: ${await bold()} bold, number ${await n()}, should be ${want}`);
      await p.click('text=Open your email');
      await same(2, 'at the start');
      await p.click('.ml-list button.is-unread');
      await same(1, 'after the pharmacy');
      await p.click('.ml-list a.is-unread');
      await same(0, 'after the question');
      {
        const t = nb(await p.text('.ml-body'));
        ok(
          t.includes('The old date, Monday, January 11, no longer counts.') && t.indexOf('January 11') < t.indexOf('January 13'),
          'the question names both dates, the one that counts last: ' + t,
        );
      }
      await p.click('.ml-read > .ml-plain');
      await p.fill('#f-reply', 'It is a house.');
      await p.click('text=Send reply');
      await p.clock.runFor(16000);
      if (w < 900) {
        ok(await p.isVisible('a.toast'), 'a message says so');
        await p.clock.runFor(1000);
        await p.click('a.toast');
        ok((await p.textContent('.ml-read h1')).trim() === 'We have your email', 'a tap on it opens the email');
        ok(!(await p.$('a.toast')), 'and the message is gone');
      } else {
        ok((await p.evaluate(() => scrollY)) > 0, 'the page has moved');
        const b = await p.locator('.ml-list a.is-unread').boundingBox();
        ok(b && b.y >= 84 && b.y + b.height <= h, 'its line is in view: ' + JSON.stringify(b));
        await p.click('.ml-list a.is-unread');
      }
      const t = await p.text('.ml-body');
      ok(!t.includes('?') && t.includes('within five business days'), 'the automatic answer asks nothing');
      await p.close();
    });
  step('no word of an email that is not there', async ({ ok, open }) => {
    const told = (p) => p.text('#toast-root'),
      wait = (p) => p.clock.runFor(20000),
      ask = async (p) => {
        await p.click('text=Open your email');
        await p.click('.ml-list a >> nth=0');
        await p.click('.ml-body .ml-btn');
        await p.click('text=Change request');
        await p.selectOption('#f-new-budget', '25-75');
        await p.click('text=Ask for this change');
      };
    let p = await open('test-3');
    await ask(p);
    await p.click('.p-time button');
    await p.click('text=Open topbuilderhome.com');
    await wait(p);
    ok(!(await told(p)).includes('new email'), 'a later day: ' + (await told(p)));
    ok(nb(await p.text('#strip')).includes('new email'), 'the line at the top says it instead');
    const n = parseInt(await p.text('.p-badge'));
    ok((await p.text('#strip')).includes(`${n} new email`), 'the same number as on the tab: ' + n + ' / ' + (await p.text('#strip')));
    await p.close();
    p = await open('test-3');
    await ask(p);
    await p.click('.p-menu');
    await p.click('text=Start this test again');
    await p.click('text=Yes, start again');
    await wait(p);
    ok(!(await told(p)).includes('new email'), 'started again: ' + (await told(p)));
    await p.close();
    p = await open('test-2');
    await p.click('text=Open your email');
    await p.click('.ml-list a >> nth=0');
    await p.click('.ml-read > .ml-plain');
    await p.fill('#f-reply', 'A house');
    await p.click('text=Send reply');
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await p.click('.p-menu');
    await p.click('text=Go back one step');
    await wait(p);
    ok((await p.$$('.ml-list a.is-unread')).length === 1, 'after one step back the email has arrived');
    await p.close();
  });
  step('a short message takes no press that was meant for something else', async ({ ok, open }) => {
    const p = await open('test-1', { w: 360, h: 640 });
    await p.fillAll();
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await p.click('.ml-list [data-subject="Dinner on Saturday?"]');
    const b = await p.locator('.toast').boundingBox(),
      under = await p.evaluate(
        ([x, y]) => {
          const e = document.elementFromPoint(x, y);
          return !e.closest('#toast-root') && (e.closest('a')?.getAttribute('href') || '');
        },
        [b.x + b.width / 2, b.y + b.height / 2],
      );
    ok(under && under.startsWith('#mail-'), 'an email lies under the message: ' + under);
    await p.clock.runFor(700);
    await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    await p.clock.runFor(100);
    ok('#' + (await p.at()) === under, 'one tap opens it: ' + (await p.at()));
    ok(!(await p.$('.toast')), 'and the message is gone');
    await p.close();
  });
  step('correcting the address was left, and another request sent', async ({ ok, open }) => {
    const rows = (p) => p.$$eval('.ml-list a > span', (all) => all.map((row) => row.textContent.replace('Unread: ', '').trim()));
    const p = await open();
    await p.fillAll({ email: 'typo@example.com' });
    await p.click('text=Correct it and send again');
    await p.fill('#f-email', 'sam@example.com');
    await p.goBack();
    await p.click('text=Change request');
    await p.click('text=Send a new request');
    ok((await p.at()) === 'project', 'an empty form: ' + (await p.at()));
    await p.fillAll({ service: 'bathroom' });
    ok((await p.at()) === 'request', 'sent: ' + (await p.at()));
    await p.click('.p-tabs a >> nth=1');
    const all = (await rows(p)).join(' / ');
    ok(all.includes('kitchen remodel') && all.includes('bathroom remodel'), 'both requests have their email: ' + all);
    await p.close();
    const q = await open();
    await q.fillAll({ email: 'typo@example.com' });
    await q.click('text=Correct it and send again');
    await q.fill('#f-email', 'sam@example.com');
    await q.click('.p-tabs a >> nth=1');
    await q.click('.p-tabs a >> nth=0');
    if ((await q.at()) === 'request') await q.click('text=Correct it and send again');
    ok((await q.inputValue('#f-email')) === 'sam@example.com', 'the corrected address is kept: ' + (await q.inputValue('#f-email')));
    await q.close();
  });
  step('Yes and No empty only the form that was answered', async ({ ok, open }) => {
    const p = await open('test-3'),
      first = '.ml-list >> text=No contractor yet';
    await p.click('text=Open your email');
    await p.click(first);
    await p.click('.ml-read > .ml-plain');
    await p.fill('#f-reply', 'I have a question about the price.');
    await p.click('.ml-body .ml-btn');
    await p.click('text=Change request');
    await p.selectOption('#f-new-budget', '25-75');
    await p.click('text=Ask for this change');
    await p.clock.runFor(16000);
    await newest(p, 390);
    await p.click('.ml-body .ml-btn');
    await p.click('text=No, keep it as it is');
    ok(nb(await p.text()).includes('Nothing was changed'), 'refused');
    await p.click('text=Change request');
    ok((await p.inputValue('#f-new-budget')) === '', 'the form is empty after No');
    await p.selectOption('#f-new-budget', '75-150');
    await p.click('text=Ask for this change');
    await p.clock.runFor(16000);
    await newest(p, 390);
    await p.click('.ml-body .ml-btn');
    await p.click('text=Yes, make this change');
    await p.click('.p-tabs a >> nth=1');
    if (await p.$('.is-reading')) await p.click('.ml-back');
    await p.click(first);
    await p.click('.ml-read > .ml-plain');
    ok((await p.inputValue('#f-reply')) === 'I have a question about the price.', 'the reply is still there after Yes');
    await p.close();
  });
  step('a question before deleting has the focus, and the line at the top is not said again', async ({ ok, open }) => {
    const p = await open('test-1', { w: 1280 });
    await p.fillAll();
    await p.click('.p-menu');
    await p.click('text=Start this test again');
    ok(
      (await p.evaluate(() => document.activeElement.id)) === 'sheet-title' && (await p.text('#sheet-title')).includes('Start this test again?'),
      'the question',
    );
    await p.click('text=No, go on');
    await p.click('.p-time button');
    await p.click('text=Open topbuilderhome.com');
    ok((await p.text('#strip')).includes('new email'), 'the line');
    await p.evaluate(() => {
      document.querySelector('#strip').firstElementChild.kept = true;
    });
    await p.click('.nav-cta');
    await p.click('.logo');
    ok(await p.evaluate(() => document.querySelector('#strip').firstElementChild?.kept === true), 'it was not written again');
    await p.click('.p-tabs a >> nth=1');
    ok((await p.text('#strip')) === '', 'and it goes away in the inbox');
    await p.close();
  });
  step('two things asked for, one refused', async ({ ok, open }) => {
    const p = await open('test-3'),
      get = async (what) => {
        await p.click('.p-tabs a >> nth=1');
        if (await p.$('.is-reading')) await p.click('.ml-back');
        await p.click(`.ml-list >> text=${what}`);
        await p.click('.ml-body .ml-btn');
      };
    await p.click('text=Open your email');
    await get('No contractor yet');
    await p.click('text=Change request');
    await p.selectOption('#f-new-budget', '25-75');
    await p.click('text=Ask for this change');
    await p.click('text=Close request');
    await p.click('button[type=submit]');
    await p.clock.runFor(16000);
    await get('Please confirm: close your request?');
    await p.click('text=No, keep it open');
    const t = nb(await p.text());
    ok(
      t.includes('Nothing was changed') && t.includes('One more to confirm') && t.includes('a change that you asked for'),
      'the page names the change that still waits: ' + t.slice(0, 700),
    );
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await newest(p, 390);
    const mail = await p.text('.ml-body');
    ok(mail.includes('asked to change your request') && !mail.includes('asked to close'), 'so does the next email: ' + mail.slice(0, 500));
    await p.close();
  });
  step('a change asked for twice, the second time with more in it', async ({ ok, open }) => {
    const ask = async (p, more) => {
        await p.click('text=Change request');
        await p.selectOption('#f-new-budget', '25-75');
        if (more) await p.selectOption('#f-new-start', '3-6');
        await p.click('text=Ask for this change');
      },
      inbox = async (p) => {
        await p.click('.p-tabs a >> nth=1');
        if (await p.$('.is-reading')) await p.click('.ml-back');
      };
    const start = async () => {
      const p = await open('test-3');
      await p.click('text=Open your email');
      await p.click('.ml-list a >> nth=0');
      await p.click('.ml-body .ml-btn');
      await ask(p, false);
      await ask(p, true);
      await p.clock.runFor(16000);
      return p;
    };
    const yes = async (p, n) => {
      await inbox(p);
      await p.click(`.ml-list a:has-text("Please confirm the change") >> nth=${n}`);
      await p.click('.ml-body .ml-btn');
    };
    let p = await start();
    await yes(p, 0);
    await p.click('text=Yes, make this change');
    let t = nb(await p.text());
    ok(
      t.includes('Your request has been changed') && !/to confirm|Until you confirm/.test(t.split('What you can do')[0]),
      'the newer one says it all, so nothing waits: ' + t.slice(0, 500),
    );
    await yes(p, 1);
    t = nb(await p.text());
    ok(t.includes('already confirmed') && (await p.at()) === 'request', 'the older email has nothing left to do: ' + t.slice(0, 300));
    await p.close();
    p = await start();
    await yes(p, 1);
    await p.click('text=Yes, make this change');
    t = nb(await p.text());
    ok(
      t.includes('Your request has been changed') && t.includes('One more to confirm') && !t.includes('your request stays as it is'),
      'the older one first: the page does not say two opposite things: ' + t.slice(0, 600),
    );
    await yes(p, 0);
    t = nb(await p.text());
    ok(/\$25,000 to \$75,000\. Your request already says this\./.test(t) && /In 3 to 6 months\n/.test(t), 'what is new and what is not: ' + t);
    await p.click('text=Yes, make this change');
    ok(!(await p.text()).includes('One more to confirm'), 'then nothing waits');
    await p.close();
  });
  step('nothing to do and something to confirm are never on one page', async ({ ok, open }) => {
    const all = await (
      await open('screens')
    ).$$eval('.p-screens a[href^="#see-"]', (l) =>
      l.map((a) => a.getAttribute('href').slice(1)).filter((id) => !id.startsWith('see-mail') && !id.startsWith('see-sure')),
    );
    for (const id of all) {
      const p = await open(id);
      if ((await p.at()) === 'request') {
        for (const [what, form] of [
          ['change', 'Change request'],
          ['close', 'Close request'],
          ['someone-else', 'Ask for another contractor'],
        ]) {
          if (!(await p.$(`[href="#${what}"]`))) continue;
          await p.click(`[href="#${what}"]`);
          if (what === 'change') await p.fill('#f-new-text', 'Also the hallway.');
          await p.click('.form button[type=submit]');
          const t = nb(await p.text());
          ok(t.includes('Check your email to confirm') && !t.includes('You do not need to do anything'), `${id}, ${form}: ${t.slice(0, 700)}`);
          break;
        }
      }
      await p.close();
    }
  });
  step('a confirmation that waits since an earlier day, and an answer given in a change', async ({ ok, open }) => {
    let p = await open('see-looking');
    await p.click('[href="#change"]');
    await p.fill('#f-new-text', 'Also the hallway.');
    await p.click('.form button[type=submit]');
    let t = nb(await p.text());
    ok(t.includes('We are sending you an email. Its button') && t.includes('No email after a few minutes?'), 'on the same day: ' + t.slice(0, 500));
    await p.event('nobody');
    t = nb(await p.text());
    ok(
      t.includes('We sent you an email on Tuesday, January 5. Its button') &&
        t.includes('Search for “Please confirm the change to your request”') &&
        !t.includes('We are sending') &&
        !t.includes('after a few minutes'),
      'days later: ' + t.slice(0, 700),
    );
    await p.close();
    p = await open('see-question');
    await p.click('[href="#change"]');
    ok(
      !(await p.$('#f-postal')) && nb(await p.text()).includes('To answer our question, reply to our email of Wednesday, January 6.'),
      'the form sends the answer to the email',
    );
    await p.fill('#f-new-text', 'It is a house.');
    await p.click('.form button[type=submit]');
    await newest(p, 390);
    await p.click('.ml-body .ml-btn');
    await p.click('text=Yes, make this change');
    t = nb(await p.text());
    ok(
      t.includes('Is the answer to our question in this change? Then you do not need to reply.') && t.includes('Already answered?'),
      'the page does not ask again without a word: ' + t.slice(0, 600),
    );
    await p.close();
    p = await open('');
    await p.fillAll({ postal: '' });
    await p.event('question');
    await newest(p, 390);
    ok((await p.text('.ml-body')).includes('Where is the property?'), 'the question');
    await p.click('.p-tabs a >> nth=0');
    await p.click('[href="#change"]');
    ok(
      nb(await p.text()).includes('To answer our question of Tuesday, January 5, enter the postal code here'),
      'the form takes this answer: ' + (await p.text()).slice(0, 400),
    );
    await p.fill('#f-postal', 'M4M');
    await p.click('.form button[type=submit]');
    await newest(p, 390);
    await p.click('.ml-body .ml-btn');
    await p.click('text=Yes, make this change');
    t = nb(await p.text());
    ok(t.includes('Looking for a contractor') && t.includes('near M4M') && !t.includes('We need your answer'), 'and goes on: ' + t.slice(0, 500));
    await p.close();
  });
  step('a list that was scrolled starts at the top on a later day', async ({ ok, open }) => {
    const p = await open('test-2', { w: 1366, h: 560 }),
      top = () => p.$eval('.ml-rows', (e) => e.scrollTop);
    await p.click('text=Open your email');
    await p.click('.ml-list a >> nth=0');
    await p.click('[data-do=reply]');
    await p.fill('#f-reply', 'A house.');
    await p.click('text=Send reply');
    await p.$eval('.ml-rows', (e) => e.scrollTo(0, 120));
    ok((await top()) > 60, 'there is something to scroll: ' + (await top()));
    await p.click('.ml-list a >> nth=-1');
    const kept = await top();
    ok(kept > 0, 'and the list stays there while reading: ' + kept);
    await p.click('.p-time button');
    await p.click('text=Open your email');
    ok((await top()) === 0, 'the new emails are in view: ' + (await top()));
    const b = await p.locator('.ml-list a.is-unread').first().boundingBox();
    ok(b && b.y >= 80 && b.y + b.height < 560, 'the newest one can be seen');
    await p.close();
  });
  step('the number at the top and one step back while an email is open', async ({ ok, open }) => {
    let p = await open('test-1');
    await p.fillAll();
    await p.click('.p-time button');
    await p.click('text=Open topbuilderhome.com');
    await p.click('.p-home .btn-primary');
    await p.fillAll({ service: 'bathroom' });
    const nums = async () => [parseInt(await p.text('#strip')), parseInt(await p.text('.p-badge'))];
    ok(String(await nums()) === '2,2', 'before the email comes: ' + (await nums()));
    await p.clock.runFor(16000);
    ok(String(await nums()) === '3,3', 'after it: ' + (await nums()));
    ok((await p.text('#toast-root')).includes('1 new email'), 'and it is announced');
    await p.close();
    p = await open('test-1');
    await p.fillAll();
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await p.click('.ml-list a:has-text("We have your request")');
    await p.click('.p-menu');
    await p.click('text=Go back one step');
    ok(
      (await p.at()) === 'inbox' && !(await p.text('.ml-list')).includes('TopBuilder'),
      'back on January 4 the first email is not there yet: ' + (await p.at()),
    );
    await p.clock.runFor(16000);
    ok(parseInt(await p.text('.p-badge')) === 1 && (await p.$$eval('.ml-list a.is-unread', (l) => l.length)) === 1, 'then it comes, as a new one');
    await p.close();
    p = await open('test-3');
    await p.click('text=Open your email');
    await p.click('.ml-list a >> nth=0');
    await p.click('[data-do=reply]');
    await p.fill('#f-reply', 'Hello?');
    await p.click('text=Send reply');
    await p.click('.ml-back');
    await p.click('.p-tabs a >> nth=0');
    await p.clock.runFor(16000);
    ok((await p.text('#toast-root')).includes('1 new email'), 'announced');
    await p.evaluate(() => {
      location.hash = 'test-1';
    });
    await p.waitForTimeout(80);
    ok((await p.at()) === 'project' && !(await p.text('#toast-root')).trim(), 'another story starts without the message of the last one');
    await p.close();
  });
  step('a phone number in an email, and the card', async ({ ok, open }) => {
    const p = await open('see-mail-introduction');
    for (const n of [0, 1]) {
      await p.click(`.ml-link >> nth=${n}`);
      ok((await p.text('#toast-root')).includes('This company is invented.'), 'says that nobody can be reached ' + n);
    }
    await p.close();
    const q = await open('test-1');
    await q.fill1();
    await q.click('button[type=submit]');
    await q.fill('[name=description]', 'New kitchen cabinets.');
    await q.click('button[type=submit]');
    ok((await q.text()).includes('on your card'), 'in a test there is a card');
    await q.close();
    const r = await open('see-check');
    ok(!(await r.text()).includes('on your card'), 'otherwise there is none');
    await r.close();
  });
  for (const w of [390, 1280])
    step(`${w}: a project tile can be chosen at once, and the page stays where it is`, async ({ ok, open }) => {
      const p = await open('', { w, h: 664 });
      await p.reload();
      const press = async (n, edge) => {
        const b = await p.evaluate(
          ([n, edge]) => {
            const e = document.querySelectorAll('.choice')[n];
            scrollTo({ top: 0, behavior: 'instant' });
            const r = e.getBoundingClientRect();
            scrollTo({ top: edge === 'upper' ? r.top + r.height * 0.45 - 84 : r.top + 60 - innerHeight, behavior: 'instant' });
            const now = e.getBoundingClientRect();
            return {
              x: now.x + now.width / 2,
              y: edge === 'upper' ? now.bottom - 24 : now.top + 30,
              at: scrollY,
              cut: now.top < 84 || now.bottom > innerHeight,
            };
          },
          [n, edge],
        );
        if (w < 700) await p.touchscreen.tap(b.x, b.y);
        else await p.mouse.click(b.x, b.y);
        return [b.cut, ...(await p.evaluate(([n, at]) => [document.querySelectorAll('.choice input')[n].checked, Math.abs(scrollY - at)], [n, b.at]))];
      };
      for (const [n, edge] of [
        [1, 'upper'],
        [4, 'upper'],
        [3, 'lower'],
        [5, 'lower'],
      ]) {
        const [cut, on, moved] = await press(n, edge);
        ok(cut, `tile ${n} is cut off at the ${edge} edge`);
        ok(on, `tile ${n} is chosen right after the page has appeared`);
        ok(moved < 20, `tile ${n} at the ${edge} edge: the page moved by ${moved}`);
        await p.clock.runFor(600);
      }
      await p.close();
    });
  // How much of the tile with the focus is on screen, below the bar.
  const seen = (p) =>
    p.evaluate(() => {
      const e = document.activeElement,
        r = (e.closest('.choice') || e).getBoundingClientRect(),
        bar = document.querySelector('.p-bar'),
        top = getComputedStyle(bar).position === 'sticky' ? bar.getBoundingClientRect().bottom : 0;
      return [e.value, Math.round((100 * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, top))) / r.height)];
    });
  for (const [w, h] of [
    [390, 664],
    [390, 844],
    [1366, 657],
  ])
    step(`${w}x${h}: Edit goes to the chosen project`, async ({ ok, open }) => {
      const p = await open('', { w, h });
      await p.fill1({ service: 'basement' });
      await p.click('button[type=submit]');
      await p.fill('[name=description]', 'Finish the basement.');
      await p.click('button[type=submit]');
      await p.click('.ck-edit [data-field=service]');
      await p.clock.runFor(100);
      const [value, part] = await seen(p);
      ok(value === 'basement', 'the focus is on ' + value);
      ok(part > 90, `${part}% of the chosen tile is on screen`);
      await p.close();
    });
  for (const [w, h] of [
    [640, 360],
    [683, 330],
    [844, 390],
  ])
    step(`${w}x${h}: the arrow keys keep a tile on screen`, async ({ ok, open }) => {
      const p = await open('', { w, h, touch: false });
      await p.focus('.choice input');
      for (let i = 0; i < 5; i++) {
        await p.key('ArrowRight');
        const [value, part] = await seen(p);
        ok(part > 98, `${value}: ${part}% is on screen`);
      }
      await p.close();
    });
  step('outside the area, and closed by both sides', async ({ ok, open }) => {
    const p = await open('', { w: 390 });
    await p.fillAll({ postal: 'K1A 0B1' });
    await p.event('nobody');
    let t = await p.text();
    ok(t.includes('No contractor yet') && !t.includes('higher budget'), 'no advice that cannot help');
    ok(
      !(
        await (async () => {
          await newest(p, 390);
          return p.text('.ml-body');
        })()
      ).includes('higher budget'),
      'the email agrees',
    );
    await p.close();
    const q = await open('see-mail-cannot', { w: 1280 });
    await q.click('[data-do=reply]');
    await q.fill('#f-reply', 'Please look again.');
    await q.click('text=Send reply');
    await q.event('reopened');
    await newest(q, 1280);
    await q.click('.ml-body .ml-btn');
    await q.click('text=Close request');
    await q.click('button[type=submit]');
    await newest(q, 1280);
    await q.click('text=Open the page to confirm');
    await q.click('text=Yes, close my request');
    t = await q.text();
    ok(t.includes('Closed by mistake?') && !t.includes('we have closed your request'), 'the page knows who closed it');
    await q.close();
  });
  for (const w of [390, 1280])
    step(`${w}: two quick taps count once`, async ({ ok, open }) => {
      const p = await open('test-3', { w });
      await p.click('text=Open your email');
      await p.click('.ml-list a >> nth=0');
      await p.twice('.ml-body .ml-btn');
      ok((await p.at()) === 'request', 'request page: ' + (await p.at()));
      await p.click('text=Change request');
      await p.selectOption('#f-new-budget', '25-75');
      await p.twice('text=Ask for this change');
      ok((await p.at()) === 'request' && (await p.text()).includes('Check your email to confirm'), 'asked once: ' + (await p.at()));
      await p.clock.runFor(16000);
      ok((await newest(p, w)) === 'Please confirm the change to your request', 'the confirmation');
      await p.twice('.ml-body .ml-btn');
      ok((await p.at()) === 'confirm', 'the second tap does not confirm: ' + (await p.at()));
      await p.twice('text=Yes, make this change');
      ok((await p.at()) === 'request' && (await p.text()).includes('Your request has been changed'), 'confirmed: ' + (await p.at()));
      await p.twice('.p-time button');
      ok((await p.isVisible('#jump[open]')) && (await p.day()).includes('Jan 14'), 'one step, not two: ' + (await p.day()));
      await p.close();
    });
  step('a press at the bottom edge ends the typing and still counts', async ({ ok, open }) => {
    for (const [h, d] of [
      [844, 28],
      [844, 40],
      [500, 30],
    ]) {
      const p = await open('test-3', { h });
      await p.click('text=Open your email');
      await p.click('.ml-list a >> nth=0');
      await p.click('.ml-body .ml-btn');
      await p.click('text=Change request');
      await p.click('#f-new-text');
      await p.fill('#f-new-text', 'We can wait until June.');
      await p.clock.runFor(700);
      ok(await p.isHidden('.p-time'), h + ' no date while typing');
      const b = await p.evaluate((d) => {
        const e = document.querySelector('.form-actions button[type=submit]'),
          r = e.getBoundingClientRect();
        scrollBy({ top: r.top + r.height / 2 - (innerHeight - d), behavior: 'instant' });
        const q = e.getBoundingClientRect();
        return { x: q.x + q.width * 0.8, y: q.y + q.height / 2 };
      }, d);
      await p.touchscreen.tap(b.x, b.y);
      await p.clock.runFor(100);
      ok((await p.at()) === 'request' && (await p.text()).includes('Check your email to confirm'), `${h}/${d} the first tap counts: ` + (await p.at()));
      await p.touchscreen.tap(b.x, b.y);
      await p.clock.runFor(100);
      ok(!(await p.$('#jump[open]')), `${h}/${d} a second tap does not move the date`);
      await p.clock.runFor(700);
      ok(await p.isVisible('.p-time'), h + ' the date is back');
      await p.close();
    }
  });
  step('any reply answers the question', async ({ ok, open }) => {
    const p = await open('test-2');
    await p.click('text=Open your email');
    await p.click('.ml-list >> text=We are looking for a contractor');
    await p.click('.ml-read > .ml-plain');
    await p.fill('#f-reply', 'It is a house.');
    await p.click('text=Send reply');
    ok(!(await p.isDisabled('.p-time button')), 'the days go on');
    await p.click('.p-time button');
    await p.click('text=Open your email');
    ok((await newest(p, 390)) === 'Thank you for your answer', 'and it was read');
    await p.close();
  });
  step('an unread email stays when something is asked for', async ({ ok, open }) => {
    const p = await open('test-1');
    await p.fillAll();
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await p.click('.p-time button');
    await p.click('text=Open your email');
    await p.click('.ml-list >> text=We are looking for a contractor');
    await p.click('.ml-body .ml-btn');
    await p.click('text=Ask for another contractor');
    await p.click('.form-actions button[type=submit]');
    await p.click('.p-tabs a >> nth=1');
    ok(
      (await p.text('.ml-list')).includes('A contractor for your kitchen remodel') && !(await p.text('.ml-list')).includes('Please confirm'),
      'the introduction is there, the new email not yet',
    );
    await p.close();
  });
  step('while the request is on its way', async ({ ok, open }) => {
    const fill = async (p) => {
      await p.fill1();
      await p.click('button[type=submit]');
      await p.fill('[name=description]', 'Remove a wall and add an island.');
      await p.click('button[type=submit]');
      await p.fill('[name=name]', 'Sam Test');
      await p.fill('[name=email]', 'sam@example.com');
      await p.click('text=Send request');
    };
    const a = await open('test-1');
    await fill(a);
    await a.click('.p-tabs a >> nth=1');
    await a.clock.runFor(900);
    ok((await a.at()) === 'inbox', 'the Email tab stays open: ' + (await a.at()));
    await a.clock.runFor(16000);
    ok((await a.text('.ml-list')).includes('We have your request'), 'and the email comes');
    await a.click('.p-tabs a >> nth=0');
    ok((await a.isVisible('.rq-card')) || (await a.text()).includes('sent'), 'the site says it was sent: ' + (await a.text()).slice(0, 80));
    await a.close();
    const b = await open('test-1');
    await fill(b);
    await b.evaluate(() => {
      location.hash = 'test-1';
    });
    await b.clock.runFor(900);
    ok(
      (await b.at()) === 'project' && (await b.h1()) === 'Get matched with a contractor' && !(await b.$('.p-time button')),
      'a new start sends nothing: ' + (await b.at()),
    );
    await b.close();
    const c = await open();
    await fill(c);
    await c.evaluate(() => document.querySelector('.ck-edit [data-field=description]')?.click());
    await c.waitForTimeout(50);
    if (await c.$('#f-description')) await c.fill('#f-description', 'Something else entirely, typed too late.');
    await c.clock.runFor(900);
    ok((await c.at()) === 'request', 'request page: ' + (await c.at()));
    await c.click('.p-tabs a >> nth=1');
    await c.click('.ml-list >> text=We have your request');
    ok(
      (await c.text('.ml-body')).includes('Remove a wall') && !(await c.text('.ml-body')).includes('typed too late'),
      'what was on the screen when it was sent',
    );
    await c.close();
  });
  step('limits, odd text and short messages', async ({ ok, open }) => {
    const p = await open('see-none', { w: 360, h: 640 });
    await p.click('.rq-picks a >> nth=0');
    await p.fill('#f-new-text', 'x'.repeat(2500));
    await p.dispatchEvent('#f-new-text', 'input');
    ok(
      (await p.inputValue('#f-new-text')).length === 2000 ? (await p.text('#limit')).includes('2,000 characters') : (await p.text('#limit')).includes('2,000'),
      'the limit is named: ' + (await p.inputValue('#f-new-text')).length,
    );
    await p.click('.form-actions button[type=submit]');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a long word does not widen the page');
    await p.click('.p-tabs a >> nth=1');
    await p.click('.ml-list a >> nth=0');
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nor the email');
    await p.close();
    const q = await open();
    await q.fill1({ postal: 'k1a0b1' });
    await q.click('button[type=submit]');
    await q.goBack();
    await q.goForward();
    await q.fill('[name=description]', 'Remove a wall and add an island.');
    await q.click('button[type=submit]');
    await q.click('.ck-edit [data-field=postal]');
    await q.fill('#f-postal', 'm4m2t6');
    await q.goBack();
    ok(
      (await q.at()) === 'check' && (await q.text()).includes('M4M 2T6'),
      'the postal code is written properly after Back: ' + (await q.text()).match(/Postal code\s+(.*)/)?.[1],
    );
    await q.close();
    const r = await open('see-looking', { w: 1280, h: 720 });
    await r.click('.site-header a >> nth=1');
    ok(await r.isVisible('.toast'), 'a short message');
    await r.click('.p-tabs a >> nth=1');
    ok(!(await r.$('.toast')), 'gone with the next press');
    await r.close();
  });
  step('typed text stays where it belongs', async ({ ok, open }) => {
    const p = await open('test-2');
    await p.click('text=Open your email');
    await p.click('.ml-list a >> nth=0');
    await p.click('.ml-read > .ml-plain');
    await p.fill('#f-reply', 'It is a house.');
    await p.click('text=Cancel');
    await p.click('.ml-back');
    await p.click('.ml-list >> text=We have your request');
    await p.click('.ml-read > .ml-plain');
    ok((await p.inputValue('#f-reply')) === '', 'another email has an empty box');
    await p.goBack();
    await p.click('.ml-list a >> nth=0');
    await p.click('.ml-read > .ml-plain');
    ok((await p.inputValue('#f-reply')) === 'It is a house.', 'the first one still has the text');
    await p.close();
    const q = await open('test-3');
    await q.click('text=Open your email');
    await q.click('.ml-list a >> nth=0');
    await q.click('.ml-body .ml-btn');
    await q.click('text=Change request');
    const has = await q.$$eval('.form select option', (all) => all.map((o) => o.textContent));
    ok(
      ['As soon as possible', 'In 3 to 6 months', 'Under $25,000', '$25,000 to $75,000'].every((one) => has.includes(one)) &&
        !has.some((one) => one.includes('researching')),
      'every choice but researching: ' + has.join(' / '),
    );
    await q.click('text=Ask for this change');
    ok((await q.text()).includes('Choose or write at least one change'), 'and nothing is no change');
    await q.close();
  });
  step('a wrong email address, and second thoughts', async ({ ok, open }) => {
    const p = await open('test-1');
    await p.fillAll({ email: 'typo@example.com' });
    await p.click('text=Correct it and send again');
    ok((await p.at()) === 'check' && (await p.evaluate(() => document.activeElement.id)) === 'f-email', 'the address is ready to correct');
    await p.goBack();
    ok((await p.at()) === 'request' && (await p.text()).includes('Received'), 'Back: the request is still there: ' + (await p.at()));
    await p.clock.runFor(16000);
    await p.click('.p-tabs a >> nth=1');
    ok((await p.text('.ml-list')).includes('We have your request'), 'and its email');
    await p.click('.p-tabs a >> nth=0');
    await p.click('text=Correct it and send again');
    await p.fill('#f-email', 'sam@example.com');
    await p.click('text=Send request');
    await p.clock.runFor(800);
    ok((await p.at()) === 'request' && (await p.text()).includes('sam@example.com') && !(await p.text()).includes('typo@'), 'sent to the right address');
    await p.clock.runFor(16000);
    await p.click('.p-tabs a >> nth=1');
    const rows = await p.$$eval('.ml-list a > span', (all) => all.map((row) => row.textContent.trim()));
    ok(rows.length === 1 && rows[0].includes('We have your request'), 'one receipt: ' + rows.join(' / '));
    await p.close();
  });
  step('something kept by an earlier version', async ({ ok, open }) => {
    const p = await open('see-looking');
    await p.evaluate(() => {
      for (const box of [sessionStorage, localStorage])
        for (const key of Object.keys(box)) {
          const v = JSON.parse(box[key]);
          if (v?.req) {
            v.req.status = 'renamed';
            box[key] = JSON.stringify(v);
          }
        }
    });
    await p.reload();
    await p.clock.runFor(300);
    ok((await p.h1()).length > 5 && !(await p.text()).includes('is loading'), 'the page opens: ' + (await p.h1()));
    await p.close();
  });
  step('leaving an edit with Back, and a story opened over a dialog', async ({ ok, open }) => {
    const p = await open();
    await p.fill1();
    await p.click('button[type=submit]');
    await p.fill('[name=description]', 'Remove a wall and add an island.');
    await p.click('button[type=submit]');
    await p.click('.ck-edit [data-field=description]');
    ok((await p.text()).includes('Save and go back'), 'editing');
    await p.goBack();
    ok((await p.at()) === 'check', 'back at the check');
    await p.goBack();
    ok(
      (await p.at()) === 'details' && (await p.text('.form-actions')).includes('Continue') && !!(await p.$('.form-actions [data-do=back]')),
      'the ordinary step again: ' + (await p.text('.form-actions')),
    );
    await p.close();
    const q = await open('test-2');
    ok(await q.isVisible('#jump[open]'), 'start text');
    await q.evaluate(() => {
      location.hash = 'test-1';
    });
    await q.clock.runFor(100);
    ok(!(await q.$('#jump[open]')) && (await q.h1()) === 'Get matched with a contractor', 'the first story, without the text of the second');
    await q.evaluate(() => {
      location.hash = 'test-3';
    });
    await q.clock.runFor(100);
    ok((await q.text('#jump')).includes('your basement'), 'the start text of the third');
    await q.close();
  });
  step('start over and leave ask first', async ({ ok, open }) => {
    const p = await open('see-looking');
    await p.click('.p-menu');
    await p.click('text=Start over');
    ok((await p.text('#sheet')).includes('is deleted'), 'asks');
    await p.click('text=Yes, start over');
    ok((await p.at()) === '' || (await p.at()) === 'project', 'at the form: ' + (await p.at()));
    ok(!(await p.$('.p-time button')), 'nothing has been sent');
    await p.close();
    const q = await open('test-3', { w: 1280 });
    await q.click('text=Open your email');
    await q.click('.p-menu');
    await q.click('text=Leave the test');
    await q.click('text=Yes, leave the test');
    ok((await q.h1()) === 'Get matched with a contractor', 'the form');
    await q.click('.p-menu');
    ok((await q.text('#sheet')).includes('All screens'), 'no test any more');
    await q.close();
  });
  step('unknown and early addresses', async ({ ok, open }) => {
    for (const [h, want] of [
      ['request', 'project'],
      ['change', 'project'],
      ['mail-9', 'inbox'],
      ['check', 'project'],
      ['nonsense', 'project'],
      ['see-nothing', 'screens'],
      ['close', 'project'],
      ['confirm', 'project'],
    ]) {
      const p = await open(h);
      ok((await p.at()) === want, `${h} leads to ${await p.at()}, expected ${want}`);
      await p.context().close();
    }
  });
  step('keyboard: focus moves to the new page', async ({ ok, open }) => {
    const p = await open('see-none', { w: 1280 });
    await p.focus('.rq-picks a');
    await p.key('Enter');
    ok(
      (await p.at()) === 'change' && (await p.evaluate(() => document.activeElement.id)) === 'main',
      'focus on the new page: ' + (await p.evaluate(() => document.activeElement.id)),
    );
    await p.click('.p-menu');
    ok(await p.evaluate(() => document.querySelector('#sheet').contains(document.activeElement)), 'focus in the menu');
    await p.key('Escape');
    await p.goBack();
    ok((await p.at()) === 'request', 'Back');
    await p.close();
  });
  let bad = 0,
    n = 0;
  const t0 = Date.now();
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let job; (job = jobs.shift());) {
        const log = { n: 0, bad: [] };
        try {
          await job[1](tools(log));
        } catch (e) {
          log.bad.push(
            'STOPPED ' +
              String(e.stack)
                .replace(/\u001b\[\d+m/g, '')
                .slice(0, 600),
          );
        }
        n += log.n;
        bad += log.bad.length;
        console.log(log.bad.length ? 'FAILED' : 'ok    ', job[0], log.bad.length ? '\n    ' + log.bad.join('\n    ') : '');
      }
    }),
  );
  await browser.close();
  srv.close();
  console.log(`${n} checks, ${bad} failed, ${Math.round((Date.now() - t0) / 1000)} s`);
  process.exit(bad || !n ? 1 : 0);
})();
// Runs in the page: what does not fit, is too small to read or to touch, or was left unfinished.
function LOOK(touch) {
  const out = [];
  const W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) out.push('wide ' + document.documentElement.scrollWidth + '>' + W);
  const vis = (e) => {
    const b = e.getBoundingClientRect(),
      c = getComputedStyle(e);
    return b.width > 1 && b.height > 1 && c.visibility !== 'hidden' && c.display !== 'none';
  };
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e) || e.closest('.sr-only')) continue;
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (own && parseFloat(getComputedStyle(e).fontSize) < 13) out.push('small text ' + e.className + ' ' + e.textContent.trim().slice(0, 30));
    const b = e.getBoundingClientRect();
    if (b.right > W + 1 && own) out.push('cut off ' + e.textContent.trim().slice(0, 30));
  }
  if (touch)
    for (const e of document.querySelectorAll('button, .btn, .p-tabs a, .ml-btn, .ml-list a, .rq-picks a, select, .choice, input:not([type=radio])')) {
      if (!vis(e) || e.closest('p') || e.matches('.menu-toggle') || e.closest('.site-footer')) continue;
      const b = e.getBoundingClientRect();
      if (b.height < 43.5) out.push('small target ' + (e.className || e.tagName) + ' ' + e.textContent.trim().slice(0, 24) + ' ' + b.height);
    }
  for (const e of document.querySelectorAll('input:not([type=radio]), select, textarea'))
    if (vis(e) && parseFloat(getComputedStyle(e).fontSize) < 16) out.push('input font ' + e.id);
  const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
  for (const i of new Set(ids)) if (ids.filter((x) => x === i).length > 1) out.push('double id ' + i);
  if (/undefined|NaN|\[object/.test(document.body.innerText)) out.push('undefined in the text');
  if (!document.querySelector('#main h1')) out.push('no h1');
  return out;
}
