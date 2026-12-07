import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate } from 'node:timers/promises';
import vm from 'node:vm';

const source = readFileSync(new URL('../shared/random-page.js', import.meta.url), 'utf8')
  .replace('import.meta.url', '"https://example.test/web/shared/random-page.js"')
  .replace(/import\("\.\/dice-animation\.js[^"]*"\)/, 'loadAnimation()');

function setup({ reducedMotion = true } = {}) {
  const requests = [];
  const listeners = new Map();
  const navigations = [];
  const analytics = [];
  const rolls = [];
  const canvas = { setAttribute() {}, getBoundingClientRect: () => ({ width: 72, height: 72 }), remove() {} };
  const document = {
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: name => listeners.delete(name),
    createElement: () => canvas
  };
  vm.runInNewContext(source, {
    URL, console, document,
    window: {
      location: { assign: url => navigations.push(url) },
      matchMedia: () => ({ matches: reducedMotion }),
      gtag: (...args) => analytics.push(args)
    },
    Math: Object.assign(Object.create(Math), { random: () => 0 }),
    fetch: async url => {
      requests.push(String(url));
      const file = String(url).split('/web/')[1];
      return { ok: true, json: async () => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')) };
    },
    loadAnimation: async () => ({
      createDie: () => ({ resize() {}, aim() {}, dispose() {} }),
      animateDice: (dice, finish) => {
        const roll = { finish, cancelled: false };
        rolls.push(roll);
        return () => { roll.cancelled = true; };
      }
    })
  });
  return { analytics, listeners, navigations, requests, rolls };
}

function randomButton(location) {
  const classes = new Set();
  const visual = {
    isConnected: true,
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
    append() {}
  };
  const button = {
    dataset: { randomPage: location },
    querySelector: () => visual,
    contains: target => target === visual
  };
  return { target: { closest: () => button }, visual, classes };
}

for (const location of ['homepage', 'member']) {
  test(`random navigation resolves site-relative destinations from ${location} with reduced motion`, async () => {
    const { analytics, listeners, navigations, requests, rolls } = setup();
    const click = listeners.get('click');
    await click(randomButton(location));
    // The member handler continues to work when the bookmark card is rebuilt.
    if (location === 'member') await click(randomButton(location));

    assert.equal(rolls.length, 0);
    assert.equal(requests.length, 5);
    assert.ok(requests.every(url => url.startsWith('https://example.test/web/') && !url.includes('/member/')));
    assert.equal(navigations.length, location === 'member' ? 2 : 1);
    assert.match(navigations[0], /^https:\/\/example.test\/web\/campaigns\/pages\/.+\/chpt\d+\.html$/);
    assert.equal(analytics[0][2].button_location, location);
  });
}

test('hover previews a roll and activation starts a new roll before navigating once', async () => {
  const { listeners, navigations, requests, rolls } = setup({ reducedMotion: false });
  const { target, visual, classes } = randomButton('member');
  const hover = listeners.get('pointerover');
  const click = listeners.get('click');

  hover({ target, pointerType: 'touch', relatedTarget: null });
  hover({ target, pointerType: 'mouse', relatedTarget: visual });
  await setImmediate();
  assert.equal(rolls.length, 0);

  hover({ target, pointerType: 'mouse', relatedTarget: null });
  await setImmediate();
  assert.equal(rolls.length, 1);
  assert.ok(classes.has('is-rolling'));
  assert.equal(requests.length, 0);
  assert.equal(navigations.length, 0);

  const pendingClick = click({ target });
  await click({ target });
  await setImmediate();
  assert.equal(rolls.length, 2);
  assert.ok(rolls[0].cancelled);
  assert.ok(classes.has('is-rolling'));
  assert.equal(navigations.length, 0);

  rolls[1].finish();
  await pendingClick;
  assert.equal(navigations.length, 1);
  assert.equal(classes.size, 0);
});
