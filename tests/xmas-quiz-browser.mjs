import assert from 'node:assert/strict';
import { chromium } from '@playwright/test';
import { quizServer } from '../scripts/xmas-quiz.mjs';
import { questions } from '../functions/quiz/questions.js';

const server = quizServer({ address: '127.0.0.1' });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const browser = await chromium.launch({ channel: process.env.RUGATHA_TEST_BROWSER_CHANNEL || 'chrome', headless: true });
const errors = [];
async function page(url, width = 1280, height = 820) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(4500);
  p.on('pageerror', error => errors.push(error.message));
  await p.goto(url);
  return p;
}
async function check(p, name) {
  assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), p.viewportSize().width, name);
  if (process.env.QUIZ_SHOTS) await p.screenshot({ path: process.env.QUIZ_SHOTS + '/' + name + '.png', fullPage: true });
}
const click = (p, action) => p.locator('[data-action="' + action + '"]').click();
try {
  const host = await page(origin + '/?host');
  await host.waitForSelector('.qr');
  await check(host, 'host');
  const url = await host.locator('.invite a').getAttribute('href');
  const screen = await page(url + '&screen');
  const one = await page(url, 375, 740);
  const two = await page(url, 320, 660);
  await one.waitForSelector('.team');
  await check(one, 'player');
  for (const [p, name, team] of [[one, 'Player A', 0], [two, 'Player B', 2]]) {
    await p.locator('[name=name]').fill(name);
    await p.locator('.team').nth(team).click();
    await p.locator('#join button').click();
    await p.waitForSelector('.roster');
  }
  await host.getByText('2 人已加入').waitFor();
  await check(screen, 'projection');
  for (let n = 1; n <= 20; n++) {
    await click(host, 'next');
    await one.getByText('第 ' + n + ' / 20 題', { exact: false }).waitFor();
    await check(one, 'question-' + n);
    const q = questions[n - 1];
    if (n <= 8) await one.locator('.options label').nth(q.options.indexOf(q.answerKey[0][0])).click();
    else if (n === 11) {
      for (const v of q.answerKey[0][0].split(' → ')) await click(one, 'order-' + q.options.indexOf(v));
    } else if (n < 17) {
      await one.locator('[name=answer]').first().fill(q.answerKey?.[0][0] ?? '<b>測試</b>');
      if (n === 12) {
        await two.locator('textarea').fill('另一個 NPC');
        await two.locator('#answer button').click();
        await one.getByText('1 / 2 人已作答').waitFor();
        assert.equal(await one.locator('textarea').inputValue(), '<b>測試</b>');
      }
    }
    if (n >= 17) {
      await click(two, 'buzz');
      await host.getByText('最快').waitFor();
      await click(one, 'buzz');
      assert.match(await host.locator('.response').first().textContent(), /Player B/);
    } else await one.locator('#answer .primary').click();
    await one.locator('.solution').waitFor();
    await host.locator('.response').first().waitFor();
    assert.equal(await screen.locator('.solution, .response').count(), 0);
    await click(host, 'close');
    await click(host, 'responses');
    await screen.locator('.response').first().waitFor();
    if (n === 1 || n === 17) await check(screen, 'responses-' + n);
    await click(host, 'solution');
    await screen.locator('.solution').waitFor();
    await host.locator('main:not([inert]) [data-action="solution"].selected').waitFor();
    if (n <= 11) {
      assert.equal(await host.locator('[data-action="award-0"].selected').count(), 1);
      assert.equal(await host.locator('.award .selected').count(), 1);
    } else if (q.units) {
      const select = host.locator('[data-team="0"]');
      assert.equal(await select.inputValue(), n === 19 ? '0' : String(q.points));
      if (n === 19) {
        assert.equal(await select.locator('option').count(), 11);
        await select.selectOption({ index: 3 });
        assert.equal(await select.inputValue(), '6');
        await check(host, 'locations');
      } else await select.selectOption({ index: 2 });
    } else await click(host, 'award-0');
    if (n === 1 || n === 17) await check(host, 'score-' + n);
    await click(host, 'score');
    await one.waitForSelector('.rank');
    if (n === 1) {
      await one.locator('.rank.first strong').filter({ hasText: '1 分' }).first().waitFor();
      await click(host, 'award-0');
      await click(host, 'score');
      for (const p of [one, screen]) await p.locator('.rank strong').filter({ hasText: '0 分' }).nth(3).waitFor();
      await click(host, 'suggest');
      await click(host, 'score');
      await screen.getByText('1 分', { exact: true }).first().waitFor();
      await one.reload();
      await one.waitForSelector('.rank');
      await check(one, 'board');
      await click(host, 'score');
      await host.waitForFunction(() => !document.querySelector('main').inert);
      assert.equal(await host.locator('.rank strong').first().innerText(), '1 分');
    }
    if (n === 19) await one.getByText('+6', { exact: true }).waitFor();
  }
  await click(host, 'next');
  await screen.getByText('恭喜綠手套奪得冠軍！').waitFor();
  await check(screen, 'final');
  // The projector can render the final scores before the host request finishes.
  await host.getByText('恭喜綠手套奪得冠軍！').waitFor();
  await host.locator('main:not([inert]) #review').selectOption('1');
  await host.getByText('第 1 題 · 排行榜').waitFor();
  host.once('dialog', dialog => dialog.accept());
  await click(host, 'reset');
  await one.getByText('此場次已結束', { exact: false }).waitFor();
  assert.deepEqual(errors, []);
  console.log('20 rounds, 2 phones, projector, host, refresh, review and reset passed');
} finally {
  await browser.close();
  server.close();
}
