// The rules of the prototype: dates, emails, confirmations, and what may happen next. No browser needed.
// Run with: npm --prefix design/prototype test
const assert = require('node:assert');
const test = require('node:test');
const F = require('../flow.js'),
  W = require('../words.js');
const run = (events, answers = F.SAMPLE) => F.play(F.fresh(), answers, events);
const plain = (s) => s.replace(/\u00a0/g, ' ');
const day = (d) => plain(F.long(d));
const body = (s, n = 0) => plain(W.mails[s.mails[n].kind].body(s.mails[n].m, F.long));

test('dates match the drafts', () => {
  assert.equal(day(F.START), 'Monday, January 4');
  let s = run([]);
  assert.equal(day(s.req.due), 'Monday, January 11');
  s = run(['read']);
  assert.equal(s.today, '2027-01-05');
  assert.equal(s.req.due, '2027-01-11');
  s = run(['read', 'fit']);
  assert.equal(day(s.today), 'Friday, January 8');
  s = run(['read', 'nobody']);
  assert.equal(s.today, '2027-01-11');
  assert.equal(day(s.req.due), 'Monday, February 8');
  s = run(['read', 'late']);
  assert.equal(s.today, '2027-01-12');
  assert.equal(s.req.due, '2027-01-11');
  assert.equal(s.req.late, true);
});
test('weekends and holidays do not count', () => {
  assert.equal(F.business('2027-01-08', 1), '2027-01-11');
  assert.equal(F.business('2027-02-12', 1), '2027-02-16');
  assert.equal(F.business('2027-03-25', 1), '2027-03-29');
  assert.equal(run(['read', 'nobody', ['change', { budget: '75-150' }], 'confirm', 'nobody']).req.due, '2027-02-16', 'four weeks later is Family Day');
});
test('a question stops the clock and a reply starts it again', () => {
  let s = run(['read', 'question']);
  assert.equal(s.today, '2027-01-06');
  assert.deepEqual(F.possible(s), []);
  F.reply(s, s.mails[0].id, 'A house');
  assert.equal(s.mails[0].kind, 'auto');
  assert.deepEqual(F.possible(s), ['answered']);
  F.happen(s, 'answered');
  assert.equal(s.today, '2027-01-07');
  assert.equal(s.req.due, '2027-01-13');
  assert.equal(s.req.status, 'looking');
  assert.ok(!F.possible(s).includes('question'), 'the same question is not asked twice');
});
test('nothing changes before the button on the page is pressed', () => {
  const s = run(['read']);
  F.ask(s, 'change', { timeline: '3-6', budget: '', text: 'Also the hallway' });
  const id = s.mails[0].id;
  assert.equal(s.mails[0].kind, 'confirmChange');
  assert.equal(F.visit(s, id), 'open');
  assert.equal(s.asking, id);
  assert.equal(s.req.a.timeline, '1-3');
  assert.equal(s.req.due, '2027-01-11');
  assert.equal(F.confirm(s, id), 'done');
  assert.equal(s.asking, 0);
  assert.equal(s.req.a.timeline, '3-6');
  assert.equal(s.req.a.budget, '25-75');
  assert.deepEqual(s.req.a.changes, ['Also the hallway']);
  assert.equal(s.req.due, '2027-01-12');
  assert.equal(s.req.copied, '2027-01-05');
  assert.equal(s.req.pending, null);
  assert.equal(s.mails[0].kind, 'changed');
  assert.equal(F.visit(s, id), 'used');
  assert.equal(F.confirm(s, id), 'used');
  assert.equal(s.req.a.changes.length, 1);
});
test('every confirmation email does what it says, in any order', () => {
  let s = run(['read']);
  F.ask(s, 'close');
  const close = s.mails[0].id;
  F.ask(s, 'change', { text: 'x' });
  const change = s.mails[0].id;
  assert.equal(F.confirm(s, change), 'done');
  assert.equal(s.req.status, 'looking');
  assert.equal(F.confirm(s, close), 'done');
  assert.equal(s.req.status, 'closed');
  s = run(['read']);
  F.ask(s, 'change', { text: 'x' });
  const first = s.mails[0].id;
  F.ask(s, 'close');
  const second = s.mails[0].id;
  assert.equal(F.confirm(s, first), 'done');
  assert.equal(s.req.pending.kind, 'close', 'the newer one still waits');
  assert.equal(F.confirm(s, second), 'done');
  assert.equal(F.confirm(s, first), 'used');
  s = run(['read']);
  F.ask(s, 'change', { text: 'x' });
  const old = s.mails[0].id;
  F.ask(s, 'close');
  F.confirm(s, s.mails[0].id);
  assert.equal(F.confirm(s, old), 'over');
  assert.equal(s.req.a.changes, undefined);
  s = run(['read', 'fit']);
  F.ask(s, 'other');
  const one = s.mails[0].id;
  F.ask(s, 'other');
  const two = s.mails[0].id;
  assert.equal(F.confirm(s, one), 'done');
  assert.equal(F.confirm(s, two), 'used');
  assert.equal(s.req.log.filter((x) => x.t === 'other').length, 1);
});
test('a change does not wipe out an open question', () => {
  let s = run(['read', 'question']);
  F.ask(s, 'change', { budget: '75-150' });
  F.confirm(s, s.mails[0].id);
  assert.equal(s.req.status, 'question');
  assert.deepEqual(F.possible(s), []);
  assert.match(body(s), /still need your answer/);
  assert.doesNotMatch(body(s), /email you our answer by/);
  F.ask(s, 'change', { text: 'It is a house.' });
  F.confirm(s, s.mails[0].id);
  assert.deepEqual(F.possible(s), ['answered'], 'the answer may be in the change');
});
test('a change confirmed after the introduction does not start a new search', () => {
  const s = run(['read']);
  F.ask(s, 'change', { budget: '75-150' });
  const id = s.mails[0].id;
  F.happen(s, 'fit');
  F.confirm(s, id);
  assert.equal(s.req.status, 'introduced');
  assert.match(body(s), /tell them about this change yourself/);
  assert.doesNotMatch(body(s), /email you our answer by/);
});
test('closing, opening again, and asking for someone else', () => {
  let s = run(['read', ['close'], 'confirm']);
  assert.equal(s.req.status, 'closed');
  assert.deepEqual(F.possible(s), []);
  F.reply(s, s.mails[0].id, 'Please open it again');
  assert.deepEqual(F.possible(s), ['reopened']);
  F.happen(s, 'reopened');
  assert.equal(s.req.status, 'looking');
  assert.equal(s.req.due, '2027-01-12');
  assert.equal(s.mails[0].kind, 'reopened');
  assert.equal(F.standing(s, s.mails.find((m) => m.kind === 'confirmClose').id), 'used', 'the old email does not close it again');
  s = run(['read', 'fit', ['close'], 'confirm']);
  assert.equal(s.req.log.filter((x) => x.t === 'introduced').length, 1, 'the first introduction is not called another one');
  F.reply(s, s.mails[0].id, 'x');
  F.happen(s, 'reopened');
  assert.equal(s.req.status, 'introduced');
  assert.doesNotMatch(body(s), /email you our answer by/);
  s = run(['read', 'fit', ['other', { text: 'Not free before fall' }], 'confirm']);
  assert.equal(s.req.status, 'looking');
  assert.equal(s.req.again, true);
  assert.equal(day(s.req.due), 'Friday, January 15');
  F.happen(s, 'fit');
  assert.equal(s.req.fits, 2);
  assert.equal(day(s.today), 'Wednesday, January 13');
  assert.notEqual(W.company(s.req.a, 1)[0], W.company(s.req.a, 2)[0]);
  F.ask(s, 'other');
  F.confirm(s, s.mails[0].id);
  assert.ok(!F.possible(s).includes('fit'), 'there is no third invented company');
});
test('the first search for someone else without a result is not called "still"', () => {
  const s = run(['read', 'nobody', 'fit', ['other'], 'confirm', 'nobody']);
  assert.equal(plain(W.mails.none.subject(s.mails[0].m)), 'No other contractor yet for your kitchen remodel');
});
test('saying no on the page changes nothing, and the email still works', () => {
  const s = run(['read']);
  F.ask(s, 'close');
  const id = s.mails[0].id;
  F.visit(s, id);
  F.decline(s, id);
  assert.equal(s.asking, 0);
  assert.equal(s.flash, 'kept');
  assert.equal(s.req.pending, null);
  assert.equal(s.req.status, 'looking');
  assert.equal(F.visit(s, id), 'open');
  assert.equal(F.confirm(s, id), 'done');
});
test('a missing postal code can be added later', () => {
  const s = run(['read'], { ...F.SAMPLE, postal: '' });
  assert.equal(W.near(s.req.a), '');
  assert.match(plain(W.mails.receipt.body(s.mails.at(-1).m, F.long)), /did not give a postal code/);
  F.ask(s, 'change', { postal: 'K1A 0B1', outside: true });
  assert.match(body(s), /K1A 0B1/);
  F.confirm(s, s.mails[0].id);
  assert.equal(W.near(s.req.a), ' near K1A');
  F.happen(s, 'nobody');
  assert.match(body(s), /your property is outside it/);
});
test('after a change the page does not claim that the change has been read', () => {
  const s = run(['read', ['change', { budget: '75-150' }], 'confirm']);
  assert.match(W.lead.looking(s.req, F.long), /have your change/);
  F.happen(s, 'question');
  assert.equal(s.req.changed, false);
});
test('TopBuilder can say no', () => {
  const s = run(['cannot']);
  assert.equal(s.req.status, 'closed');
  assert.equal(s.today, '2027-01-05');
  assert.equal(s.req.log.at(-1).t, 'closedByUs');
  assert.deepEqual(F.possible(s), []);
});
test('a second look keeps moving on', () => {
  const s = run(['read', 'nobody', 'nobody']);
  assert.equal(s.today, '2027-02-08');
  assert.equal(s.req.due, '2027-03-08');
  assert.equal(plain(W.mails.none.subject(s.mails[0].m)), 'Still no contractor for your kitchen remodel');
  F.happen(s, 'late');
  assert.equal(s.today, '2027-03-09');
  assert.equal(s.req.status, 'none');
  assert.equal(s.req.late, true);
  F.happen(s, 'fit');
  assert.equal(s.req.late, false);
  assert.equal(s.req.status, 'introduced');
});
test('when a date passes, one email says so, and it promises no new date', () => {
  for (const [events, words] of [
    [['late'], /an answer by <b>Monday, January 11<\/b>/],
    [['read', 'late'], /an answer by <b>Monday, January 11<\/b>/],
    [['read', 'nobody', 'late'], /an email by <b>Monday, February 8<\/b>/],
  ]) {
    const s = run(events),
      t = body(s);
    assert.equal(s.mails[0].kind, 'late');
    assert.equal(s.mails.filter((m) => m.kind === 'late').length, 1);
    assert.match(t, words);
    assert.match(t, /still open/);
    assert.ok(!F.possible(s).includes('late'), 'only once');
    assert.ok(!t.includes('business days'));
  }
});
test('something asked for and never confirmed is named in the next email', () => {
  const change = ['change', { budget: '75-150' }];
  for (const [events, words] of [
    [['read', change, 'nobody'], /asked to change your request. This change was not confirmed, so we have not made it/],
    [['read', change, 'fit'], /asked to change your request/],
    [[change, 'read'], /asked to change your request/],
    [['read', ['close'], 'nobody'], /asked to close your request. This was not confirmed, so it is still open/],
  ])
    assert.match(body(run(events)), words);
  for (const events of [
    ['read', change, 'confirm', 'nobody'],
    ['read', 'nobody'],
    ['read', 'fit'],
  ])
    assert.doesNotMatch(body(run(events)), /not confirmed/);
});
test('a late answer says so, also after a change or closing, and gives a new date', () => {
  let s = run(['late', 'read']);
  assert.equal(s.today, '2027-01-13');
  assert.equal(s.req.due, '2027-01-20');
  assert.equal(s.req.late, false);
  assert.match(body(s), /sorry/);
  for (const e of ['fit', 'nobody', 'cannot', 'question']) {
    s = run(['read', 'late', e]);
    assert.match(body(s), /sorry/, e);
    assert.equal(s.req.late, false, e);
    s = run(['read', e]);
    assert.doesNotMatch(body(s), /sorry/, e);
  }
  for (const a of [['change', { budget: '75-150' }], ['close']]) {
    s = run(['read', 'late', a, 'confirm']);
    assert.match(body(s), /sorry/, a[0]);
    assert.equal(s.req.late, false);
  }
});
const STATES = ['received', 'looking', 'question', 'introduced', 'none', 'closed'];
test('whatever is chosen: dates never go back, no promise lies in the past, every text can be written', () => {
  let n = 0;
  const seen = new Set();
  const check = (s, how) => {
    n++;
    const r = s.req;
    assert.ok(STATES.includes(r.status));
    if (['received', 'looking', 'none'].includes(r.status) && !r.late) assert.ok(r.due >= s.today, `${how}: promises ${r.due} on ${s.today}`);
    if (r.late) assert.ok(r.due < s.today, how);
    const key = JSON.stringify([s.mails[0].kind, { ...s.mails[0].m, due: 0, asked: !!s.mails[0].m.asked, introduced: 0 }]);
    if (seen.has(key)) return;
    seen.add(key);
    const t = W.mails[s.mails[0].kind].subject(s.mails[0].m) + body(s);
    assert.ok(!/undefined|null|NaN|\[object/.test(t), `${how}: ${t}`);
  };
  const walk = (s, depth, how) => {
    check(s, how);
    if (!depth) return;
    const step = (name, f) => {
      const t = JSON.parse(JSON.stringify(s));
      f(t);
      assert.ok(t.today >= s.today, `${how} ${name} went back`);
      walk(t, depth - 1, `${how} ${name}`);
    };
    for (const e of F.possible(s)) step(e, (t) => F.happen(t, e));
    const st = s.req.status;
    if (st !== 'closed' && st !== 'introduced')
      step('change', (t) => {
        F.ask(t, 'change', { text: 'x' });
        F.confirm(t, t.mails[0].id);
      });
    if (st === 'introduced')
      step('other', (t) => {
        F.ask(t, 'other', {});
        F.confirm(t, t.mails[0].id);
      });
    if (st !== 'closed')
      step('close', (t) => {
        F.ask(t, 'close');
        F.confirm(t, t.mails[0].id);
      });
    if (st === 'question' && !s.req.repliedOn) step('reply', (t) => F.reply(t, t.mails.find((m) => m.kind === 'question').id, 'x'));
    if (st === 'closed' && s.mails.some((m) => m.kind === 'closed') && !s.req.reopen)
      step('reopen', (t) => F.reply(t, t.mails.find((m) => m.kind === 'closed').id, 'x'));
  };
  walk(run([]), 6, '');
  assert.ok(n > 5000, String(n));
});
test('the stories end where the script expects', () => {
  const go = (id, steps) => {
    const s = F.stories[id].start();
    for (const step of steps) step(s);
    return s;
  };
  const skip = (s) => {
    const e = F.next(s);
    assert.ok(e, 'no next step');
    F.happen(s, e);
  };
  let s = go('test-1', [
    (s) => {
      s.draft = { ...F.SAMPLE };
      F.send(s);
    },
    skip,
    skip,
  ]);
  assert.equal(s.req.status, 'introduced');
  assert.equal(F.next(s), '');
  assert.equal(s.today, '2027-01-08');
  s = go('test-2', []);
  assert.equal(s.req.status, 'question');
  assert.equal(s.today, '2027-01-06');
  assert.equal(F.next(s), '');
  F.reply(s, s.mails[0].id, 'x');
  skip(s);
  assert.equal(s.req.status, 'looking');
  assert.equal(s.today, '2027-01-07');
  const had = s.mails.length;
  skip(s);
  assert.equal(s.today, '2027-01-11');
  assert.equal(s.mails.length, had, 'a day without an email');
  assert.equal(s.req.status, 'looking');
  assert.equal(s.req.late, false);
  assert.equal(s.req.due, '2027-01-13');
  skip(s);
  assert.equal(s.req.late, true);
  assert.equal(s.today, '2027-01-14');
  assert.equal(s.mails[0].kind, 'late');
  skip(s);
  assert.equal(s.req.status, 'none');
  s = go('test-3', []);
  assert.equal(s.req.status, 'none');
  assert.equal(s.today, '2027-01-11');
  assert.equal(s.mails.length, 3);
  assert.equal(s.mails.filter((m) => m.unread).length, 1);
});
test('only a confirmed change brings a contractor in the third story', () => {
  let s = F.stories['test-3'].start();
  F.ask(s, 'change', { timeline: '3-6', budget: '25-75' });
  F.happen(s, F.next(s));
  assert.equal(s.req.status, 'none');
  assert.equal(s.req.nones, 2);
  assert.equal(s.req.a.budget, 'under-25');
  assert.ok(s.req.pending, 'can still be confirmed');
  s = F.stories['test-3'].start();
  F.ask(s, 'change', { timeline: '3-6', budget: '25-75' });
  F.confirm(s, s.mails[0].id);
  assert.equal(s.req.due, '2027-01-18');
  F.happen(s, F.next(s));
  assert.equal(s.req.status, 'introduced');
});
test('one step back restores everything', () => {
  const s = run(['read']);
  const before = JSON.stringify({ ...s, undo: null });
  F.happen(s, 'nobody');
  assert.equal(s.req.status, 'none');
  F.undo(s);
  assert.equal(JSON.stringify({ ...s, undo: null }), before);
  F.undo(s);
  assert.equal(s.today, '2027-01-05');
});
test('the form says "already sent" only on the day itself', () => {
  let s = run([]);
  assert.equal(s.sent, true);
  F.happen(s, 'read');
  assert.equal(s.sent, false);
  s = run([]);
  F.ask(s, 'close');
  F.confirm(s, s.mails[0].id);
  assert.equal(s.sent, false);
});
test('a corrected request replaces the first one only when it is sent', () => {
  let s = run([]);
  F.resend(s);
  assert.equal(s.req.id, 'k7f2');
  assert.equal(s.mails.length, 1);
  assert.equal(s.draft.name, F.SAMPLE.name);
  s.draft.email = 'right@example.com';
  F.send(s);
  assert.equal(s.req.id, 'p3x9');
  assert.equal(s.mails.length, 1);
  assert.equal(s.mails[0].req, 'p3x9');
  assert.equal(s.replacing, false);
  s = run([]);
  F.resend(s);
  F.happen(s, 'read');
  assert.equal(s.replacing, false);
  assert.equal(s.draft.name, '');
  assert.equal(s.req.status, 'looking');
});
test('the same thing asked for twice is confirmed once', () => {
  let s = run(['read']);
  F.ask(s, 'change', { budget: '75-150' });
  F.ask(s, 'change', { budget: '75-150' });
  const [second, first] = s.mails;
  F.confirm(s, first.id);
  assert.equal(s.req.pending, null);
  assert.equal(F.standing(s, second.id), 'used');
  assert.equal(s.req.log.filter((step) => step.t === 'changed').length, 1);
  s = run(['read']);
  F.ask(s, 'change', { budget: '75-150' });
  F.ask(s, 'change', { timeline: '3-6' });
  F.confirm(s, s.mails[1].id);
  assert.ok(s.req.pending, 'something else is still waiting');
  assert.equal(F.standing(s, s.mails[1].id), 'open');
  F.confirm(s, s.mails[1].id);
  assert.equal(s.req.a.timeline, '3-6');
  assert.equal(s.req.a.budget, '75-150');
  assert.equal(s.req.pending, null);
});
test('no full postal code outside the emails that repeat the request', () => {
  for (const service of Object.keys(W.services))
    for (const postal of ['', 'M4M', 'M4M 2T6']) {
      const s = run(
        [
          'read',
          'question',
          'reply',
          'answered',
          'fit',
          ['other', { text: 'a' }],
          'confirm',
          'nobody',
          ['change', { text: 'b' }],
          'confirm',
          ['close'],
          'confirm',
        ],
        { ...F.SAMPLE, service, postal },
      );
      for (const { kind, m } of s.mails) {
        const t = W.mails[kind].subject(m) + W.mails[kind].body(m, F.long);
        assert.ok(!/undefined|null|NaN|\[object/.test(t), `${service} ${kind}: ${t}`);
        if (postal.length > 3) assert.ok(kind === 'receipt' || kind === 'changed' || !t.includes('2T6'), kind);
        if (!postal) assert.ok(!t.includes('near'), `${kind} names an area nobody gave: ${t}`);
      }
    }
});
test('a change that repeats what the request already says is no change', () => {
  let s = run(['read']);
  F.ask(s, 'change', { timeline: '1-3', budget: '25-75', text: '' });
  assert.equal((body(s).match(/Your request already says this/g) || []).length, 2);
  const before = JSON.stringify([s.req.a, s.req.due, s.req.log, s.req.copied, s.mails.length]);
  assert.equal(F.confirm(s, s.mails[0].id), 'same');
  assert.equal(s.flash, 'same');
  assert.equal(JSON.stringify([s.req.a, s.req.due, s.req.log, s.req.copied, s.mails.length]), before);
  assert.equal(s.req.pending, null);
  assert.equal(F.confirm(s, s.mails[0].id), 'used');
  s = run(['read']);
  F.ask(s, 'change', { timeline: '1-3', budget: '75-150' });
  assert.equal((body(s).match(/Your request already says this/g) || []).length, 1);
  assert.equal(F.confirm(s, s.mails[0].id), 'done');
  assert.equal(s.req.a.budget, '75-150');
  s = run(['read'], { ...F.SAMPLE, postal: '' });
  F.ask(s, 'change', { postal: 'M4M', timeline: '1-3' });
  assert.equal(F.confirm(s, s.mails[0].id), 'done');
  assert.equal(s.req.a.postal, 'M4M');
});
test('what was never confirmed is named once, whatever the next news is', () => {
  const change = ['change', { budget: '75-150' }],
    named = (s) => s.mails.filter((m) => m.m.waits && /not confirmed/.test(plain(W.mails[m.kind].body(m.m, F.long)))).map((m) => m.kind);
  assert.deepEqual(named(run(['read', change, 'question'])), ['question']);
  assert.deepEqual(named(run(['read', change, 'late'])), ['late']);
  assert.deepEqual(named(run(['read', 'question', change])), []);
  assert.deepEqual(named(run(['read', change, 'late', 'nobody', 'nobody'])), ['late']);
  assert.deepEqual(named(run(['read', change, 'nobody', change, 'nobody'])), ['none', 'none']);
  const s = run(['read', 'question', change]);
  F.reply(s, s.mails.find((m) => m.kind === 'question').id, 'A house');
  F.happen(s, 'answered');
  assert.deepEqual(named(s), ['answered']);
});
test('a request that TopBuilder closed and opened again can be closed by the homeowner', () => {
  const s = run(['cannot']);
  assert.equal(s.req.byUs, true);
  F.reply(s, s.mails[0].id, 'x');
  F.happen(s, 'reopened');
  assert.equal(s.req.byUs, false);
  F.ask(s, 'close');
  F.confirm(s, s.mails[0].id);
  assert.equal(s.req.byUs, false);
  assert.equal(s.req.log.at(-1).t, 'closed');
});
test('the page can name the email that holds the request', () => {
  const s = run(['read']);
  assert.equal(plain(W.mails[s.req.copy].subject(s.req)), 'We have your request for a kitchen remodel');
  F.ask(s, 'change', { text: 'x' });
  F.confirm(s, s.mails[0].id);
  assert.equal(W.mails[s.req.copy].subject(s.req), 'Your request has been changed');
  assert.equal(s.mails[0].kind, s.req.copy);
  assert.equal(s.mails[0].d, s.req.copied);
});
test('the stories fit the card: one name, one address, one postal code', () => {
  for (const id of ['test-2', 'test-3']) {
    const { a } = F.stories[id].start().req;
    assert.deepEqual([a.name, a.email, a.postal], ['Robin Example', 'person@example.com', 'M4M']);
  }
});
test('everything asked for is remembered until it is confirmed or refused', () => {
  let s = run(['read']);
  F.ask(s, 'change', { budget: '75-150' });
  F.ask(s, 'close');
  const [close, change] = s.mails;
  assert.equal(s.req.pending.kind, 'close');
  F.visit(s, close.id);
  F.decline(s, close.id);
  assert.equal(s.req.pending.kind, 'change', 'the change still waits');
  assert.equal(s.req.pending.id, change.id);
  F.happen(s, 'nobody');
  assert.match(body(s), /asked to change your request/);
  assert.doesNotMatch(body(s), /asked to close/);
  s = run(['read']);
  F.ask(s, 'close');
  F.ask(s, 'close');
  F.visit(s, s.mails[1].id);
  F.decline(s, s.mails[1].id);
  assert.equal(s.req.pending, null, 'a No counts for the same thing asked twice');
  assert.equal(F.standing(s, s.mails[0].id), 'open', 'the email still works');
  s = run(['read']);
  F.ask(s, 'change', { budget: '75-150' });
  F.ask(s, 'close');
  F.happen(s, 'nobody');
  assert.match(body(s), /asked to change your request/);
  assert.match(body(s), /asked to close your request/);
  F.happen(s, 'nobody');
  assert.doesNotMatch(body(s), /we were asked/);
  s = run(['read']);
  F.ask(s, 'change', { budget: '75-150' });
  F.ask(s, 'close');
  F.confirm(s, s.mails[0].id);
  F.reply(s, s.mails[0].id, 'x');
  F.happen(s, 'reopened');
  assert.equal(s.req.pending, null, 'closing ends the waiting');
});
test('an empty field does not make a second request out of the first', () => {
  const s = run(['read']);
  F.ask(s, 'change', { timeline: '3-6', budget: '25-75' });
  F.ask(s, 'change', { text: '', budget: '25-75', timeline: '3-6' });
  F.confirm(s, s.mails[0].id);
  assert.equal(s.req.pending, null);
  assert.equal(F.standing(s, s.mails[2].id), 'used');
});
test('closing the first request ends the correcting of its address', () => {
  const s = run([]);
  F.resend(s);
  F.ask(s, 'close');
  F.confirm(s, s.mails[0].id);
  assert.equal(s.replacing, false);
  const had = s.mails.length;
  s.draft = { ...F.SAMPLE };
  F.send(s);
  assert.equal(s.mails.length, had + 1);
});
test('no story introduces the same company twice', () => {
  const s = F.stories['test-3'].start();
  F.ask(s, 'change', { budget: '25-75' });
  F.confirm(s, s.mails[0].id);
  const met = [];
  for (let i = 0; i < 3; i++) {
    const e = F.next(s);
    F.happen(s, e);
    if (s.req.status === 'introduced') {
      met.push(W.company(s.req.a, s.req.fits)[0]);
      F.ask(s, 'other');
      F.confirm(s, s.mails[0].id);
    }
  }
  assert.equal(met.length, 2);
  assert.notEqual(met[0], met[1]);
  assert.equal(s.req.status, 'none');
});
test('two wishes for another contractor are answered by one search', () => {
  const s = run(['read', 'fit']);
  F.ask(s, 'other', { text: 'did not call back' });
  const one = s.mails[0].id;
  F.ask(s, 'other', { text: 'too expensive' });
  const two = s.mails[0].id;
  assert.equal(F.confirm(s, one), 'done');
  assert.equal(s.req.pending, null);
  assert.equal(F.visit(s, two), 'used');
  F.happen(s, 'fit');
  assert.deepEqual(s.mails[0].m.waits, []);
  assert.equal(F.visit(s, two), 'used', 'the old wish was about the first contractor');
  assert.equal(s.req.status, 'introduced');
  F.ask(s, 'other', { text: 'did not call back' });
  assert.equal(F.visit(s, s.mails[0].id), 'open', 'a new wish about the second contractor counts');
});
test('somebody who forgot something and asks again for all of it confirms once', () => {
  const [some, all] = [
    { budget: '25-75', text: 'The laundry can stay.' },
    { budget: '25-75', timeline: '3-6', text: 'The laundry can stay.' },
  ];
  let s = F.stories['test-3'].start();
  F.ask(s, 'change', some);
  const one = s.mails[0].id;
  F.ask(s, 'change', all);
  const two = s.mails[0].id;
  assert.equal(F.confirm(s, two), 'done');
  assert.equal(s.req.pending, null, 'nothing is left of the first one');
  assert.equal(F.visit(s, one), 'used');
  assert.deepEqual(s.req.a.changes, ['The laundry can stay.']);
  F.happen(s, 'nobody');
  assert.doesNotMatch(body(s), /not confirmed/);
  s = F.stories['test-3'].start();
  F.ask(s, 'change', some);
  const first = s.mails[0].id;
  F.ask(s, 'change', all);
  const second = s.mails[0].id;
  assert.equal(F.confirm(s, first), 'done');
  assert.equal(s.req.pending.id, second, 'the start time still waits');
  assert.match(
    plain(W.wanted(s.mails.find((m) => m.id === second).m.ask, s.req.a)),
    /3 to 6 months<.*Your request already says this.*<br>Your request already says this/,
  );
  assert.equal(F.confirm(s, second), 'done');
  assert.deepEqual(s.req.a.changes, ['The laundry can stay.'], 'the same words are added once');
});
test('a second request of the same kind replaces the first one, also in the next email', () => {
  const s = F.stories['test-2'].start();
  F.reply(s, s.mails[0].id, 'A house');
  F.happen(s, 'answered');
  F.ask(s, 'change', { budget: '25-75' });
  const one = s.mails[0].id;
  F.happen(s, 'wait');
  F.ask(s, 'change', { budget: '25-75', timeline: '3-6' });
  F.ask(s, 'close');
  F.happen(s, 'late');
  assert.match(body(s), /On <b>Monday, January 11<\/b>, we were asked to close.*On <b>Monday, January 11<\/b>, we were asked to change/s);
  assert.doesNotMatch(body(s), /January 7/);
  assert.equal(F.standing(s, one), 'open', 'its email still works');
});
test('in any order: the page and the emails agree on what still waits', () => {
  const CONF = { confirmChange: 'change', confirmClose: 'close', confirmOther: 'other' },
    NEWS = ['looking', 'question', 'answered', 'introduction', 'none', 'late'];
  let seed = 7;
  const pick = (list) => {
    seed = (seed * 48271) % 2147483647;
    return list[seed % list.length];
  };
  for (let run = 0; run < 6000; run += 1) {
    const s = pick([() => F.play(F.fresh(), { ...F.SAMPLE, postal: pick(['', 'M4M']) }, []), F.stories['test-2'].start, F.stories['test-3'].start])(),
      named = new Set(),
      how = [];
    for (let step = 0; step < 14; step += 1) {
      const r = s.req,
        asks = s.mails.filter((m) => CONF[m.kind] && m.req === r.id),
        waiting = () => asks.filter((m) => !m.settled && ['open', 'same'].includes(F.standing(s, m.id))),
        before = waiting(),
        was = JSON.stringify(r.a),
        had = s.mails.length;
      const kinds = r.status === 'closed' ? [] : r.status === 'introduced' ? ['other', 'close'] : ['change', 'change', 'close'];
      const act = pick(['ask', 'ask', 'yes', 'yes', 'no', 'later', 'later', 'reply']);
      how.push(act);
      if (act === 'ask' && kinds.length) {
        const kind = pick(kinds);
        F.ask(
          s,
          kind,
          kind === 'change'
            ? pick([
                { budget: '75-150' },
                { budget: '75-150', timeline: '3-6' },
                { text: 'a' },
                { text: 'a', budget: 'under-25' },
                { postal: 'M4M', outside: false, budget: '25-75' },
              ])
            : kind === 'other'
              ? pick([{}, { text: 'a' }])
              : {},
        );
      } else if (act === 'yes' && asks.length) {
        const it = pick(asks),
          stood = F.standing(s, it.id),
          did = F.confirm(s, it.id);
        assert.equal(did, stood === 'open' ? 'done' : stood, how.join());
        if (it.kind === 'confirmChange') assert.equal(did === 'done', was !== JSON.stringify(s.req.a), 'done means changed: ' + how.join());
      } else if (act === 'no' && before.length) F.decline(s, pick(before).id);
      else if (act === 'reply') F.reply(s, pick(s.mails).id, 'x');
      else if (act === 'later' && F.possible(s).length) {
        F.happen(s, pick(F.possible(s)));
        const mail = s.mails[0];
        if (s.mails.length > had && NEWS.includes(mail.kind)) {
          const fresh = before.filter((m) => !named.has(m.id) && !m.m.same);
          fresh.forEach((m) => named.add(m.id));
          assert.deepEqual([...new Set(mail.m.waits.map((w) => w.kind + w.d))].sort(), [...new Set(fresh.map((m) => CONF[m.kind] + m.d))].sort(), how.join());
          assert.ok(
            mail.m.waits.every((w) => w.kind !== 'other'),
            'nothing about another contractor is left over: ' + how.join(),
          );
        }
      }
      const now = s.mails.filter((m) => CONF[m.kind] && m.req === s.req.id && !m.settled && ['open', 'same'].includes(F.standing(s, m.id)));
      assert.equal(s.req.pending?.id, now[0]?.id, how.join());
      assert.equal(new Set(s.req.a.changes).size, (s.req.a.changes || []).length);
    }
  }
});
test('an answer to the newer request also ends the waiting of the older one', () => {
  const twice = () => {
    const s = F.stories['test-2'].start();
    F.ask(s, 'change', { text: 'House' });
    F.ask(s, 'change', { text: 'It is a house, not a condo.' });
    return [s, s.mails[1].id, s.mails[0].id];
  };
  let [s, one, two] = twice();
  assert.equal(F.confirm(s, two), 'done');
  assert.equal(s.req.pending, null);
  assert.equal(F.standing(s, one), 'open', 'its email still works');
  F.happen(s, 'answered');
  assert.doesNotMatch(body(s), /not confirmed/);
  [s, one, two] = twice();
  F.decline(s, two);
  assert.equal(s.req.pending, null, 'No to the newer one');
  F.reply(s, s.mails.find((m) => m.kind === 'question').id, 'A house');
  F.happen(s, 'answered');
  assert.doesNotMatch(body(s), /not confirmed/);
  [s, one, two] = twice();
  F.decline(s, one);
  assert.equal(s.req.pending.id, two, 'No to the older one leaves the newer one');
  [s, one, two] = twice();
  F.confirm(s, one);
  assert.equal(s.req.pending.id, two, 'Yes to the older one too');
});
test('a postal code in a change answers the question where the property is', () => {
  const s = run(['question'], { ...F.SAMPLE, postal: '' });
  assert.match(body(s), /Where is the property/);
  F.ask(s, 'change', { postal: 'M4M', outside: false });
  F.confirm(s, s.mails[0].id);
  assert.equal(s.req.status, 'looking');
  assert.equal(s.req.due, '2027-01-12');
  assert.doesNotMatch(body(s), /still need your answer|reply to that email/);
  assert.match(body(s), /also answers our question of <b>Tuesday, January 5<\/b>, so you do not need to reply to it\..*by <b>Tuesday, January 12/);
  assert.ok(F.possible(s).includes('fit') && !F.possible(s).includes('question'));
});
test('a date is only called new when it is another one', () => {
  let s = run([]);
  F.ask(s, 'change', { budget: '75-150' });
  F.confirm(s, s.mails[0].id);
  assert.doesNotMatch(body(s), /replaces/, 'changed on the day it was sent');
  F.happen(s, 'read');
  F.ask(s, 'change', { budget: 'under-25' });
  F.confirm(s, s.mails[0].id);
  assert.match(body(s), /January 12<\/b>. This date replaces/);
  F.ask(s, 'change', { timeline: '3-6' });
  F.confirm(s, s.mails[0].id);
  assert.doesNotMatch(body(s), /replaces/, 'the second change of one day');
});
test('the question ends with the date that counts', () => {
  let s = run(['read', 'question']);
  assert.match(body(s), /The old date, Monday, January 11, no longer counts.*by <b>Wednesday, January 13<\/b>\.<\/p>$/s);
  s = run(['read', 'late', 'question']);
  assert.doesNotMatch(body(s), /old date/, 'the late email has said that there is none');
});
test('after an introduction the words are about another contractor', () => {
  const s = run(['read', 'fit', ['other'], 'confirm', 'nobody']);
  assert.equal(W.track[s.req.log.at(-1).t], 'No other contractor yet');
  assert.equal(W.statusAgain.none, 'No other contractor yet');
  assert.equal(W.track[run(['read', 'nobody']).req.log.at(-1).t], 'No contractor yet');
});
test('a change that changes nothing has nothing to confirm, and only its email says so', () => {
  const s = F.stories['test-3'].start();
  F.ask(s, 'change', { budget: 'under-25' });
  const id = s.mails[0].id,
    text = body(s);
  assert.match(text, /There is nothing to confirm/);
  assert.doesNotMatch(text, /To make this change|Nothing has changed yet/);
  assert.equal(s.req.pending.kind, 'change', 'the page does not give it away');
  assert.equal(F.visit(s, id), 'same');
  assert.equal(s.flash, 'same');
  assert.equal(s.asking, 0);
  assert.equal(s.req.pending, null);
  assert.equal(s.req.due, '2027-02-08', 'no new date');
  F.ask(s, 'change', { budget: 'under-25' });
  F.happen(s, 'nobody');
  assert.doesNotMatch(body(s), /we were asked/, 'nothing to remind of');
  F.ask(s, 'change', { budget: 'under-25' });
  const old = s.mails[0].id;
  F.ask(s, 'change', { budget: '75-150' });
  F.confirm(s, s.mails[0].id);
  assert.equal(F.visit(s, old), 'same');
  assert.equal(s.flash, 'kept', 'by now the request says something else');
  assert.equal(s.req.a.budget, '75-150');
});
test('every request in one browser has its own address', () => {
  let s = F.fresh();
  const ids = new Set();
  for (let n = 0; n < 9; n += 1) {
    s = F.play(s, F.SAMPLE, []);
    ids.add(s.req.id);
  }
  assert.equal(ids.size, 9);
});
