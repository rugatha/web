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
  await two.locator('.team').first().click();
  for (const [p, name, team] of [[one, 'Player A', 0], [two, 'Player B', 2]]) {
    if (p === two) {
      await two.locator('input[name=team][value="0"]:disabled').waitFor({ state: 'attached' });
      assert.equal(await two.locator('input[name=team]:checked').count(), 0);
      await check(two, 'occupied');
    }
    await p.locator('[name=name]').fill(name);
    await p.locator('.team').nth(team).click();
    await p.locator('#join button').click();
    await p.waitForSelector('.roster');
  }
  await host.getByText('2 隊已加入').waitFor();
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
        await one.getByText('1 / 2 隊已作答').waitFor();
        assert.equal(await one.locator('textarea').inputValue(), '<b>測試</b>');
      }
    }
    if (n >= 17) {
      for (let race = 1; race <= (n === 17 ? 2 : 1); race++) {
        await click(two, 'buzz');
        await two.getByText('你搶到了！').waitFor();
        for (const p of [one, host, screen]) await p.locator('.buzz-status').waitFor();
        assert.equal(await one.locator('.buzz').count(), 0);
        if (n === 19) await host.locator('[data-team="2"]').selectOption({ index: 1 });
        if (n === 17) {
          await click(host, 'award-2');
          await check(host, 'buzz-locked');
        }
        await click(host, 'reopen');
        for (const p of [host, screen]) await p.getByText('已重新開放搶答').waitFor();
        for (const p of [one, two]) await p.locator('.buzz').waitFor();
        assert.equal(await host.locator('.solution, .award .selected').count(), 0);
      }
      if (n === 17) {
        await one.getByText('第 3 輪搶答').waitFor();
        await check(one, 'buzz-reopened');
      }
      if (n === 19) {
        await host.reload();
        await host.locator('[data-team="2"]').waitFor();
        assert.equal(await host.locator('[data-team="2"]').inputValue(), '2');
      }
      await click(one, 'buzz');
      await one.getByText('你搶到了！').waitFor();
      await host.locator('.buzz-status').waitFor();
      assert.match(await host.locator('.response').first().textContent(), /Player A/);
      assert.equal(await host.locator('.response').count(), n === 17 ? 3 : 2);
    } else {
      await one.locator('#answer .primary').click();
      await one.locator('.solution').waitFor();
    }
    if (n === 1) {
      await two.locator('.options label').nth(q.options.findIndex(v => v !== q.answerKey[0][0])).click();
      await two.locator('#answer .primary').click();
      await two.locator('.solution').waitFor();
      await check(host, 'open');
    }
    if (n < 17) assert.equal(await host.locator('.response, .bar').count(), 0);
    assert.equal(await host.locator('.solution').count(), 0);
    assert.equal((await host.locator('body').innerText()).includes('主持人解答'), false);
    if (n === 19) await host.locator('[data-team="0"]').selectOption({ index: 3 });
    else if (n >= 17) await click(host, 'award-0');
    assert.equal(await screen.locator('.solution, .response').count(), 0);
    await click(host, 'close');
    for (const p of [host, screen, one, two]) {
      await p.getByText('公布解答', { exact: true }).waitFor();
      const rows = p.locator('.reveal .response');
      assert.equal(await rows.count(), n === 17 ? 3 : 2);
      assert.match(await rows.first().textContent(), /Player A.*綠手套/);
      assert.match(await rows.last().textContent(), /Player B.*紅手套/);
      if (n === 1) {
        assert.equal(await rows.first().locator('.lines').textContent(), q.answerKey[0][0]);
        assert.equal(await rows.last().locator('.lines').textContent(), q.options.find(v => v !== q.answerKey[0][0]));
      } else if (n === 12) {
        assert.equal(await rows.first().locator('.lines').textContent(), '<b>測試</b>');
        assert.equal(await rows.last().locator('.lines').textContent(), '另一個 NPC');
        assert.equal(await rows.locator('.lines b').count(), 0);
      } else if (n < 17) assert.equal(await rows.last().locator('.lines').textContent(), '未作答');
      else assert.match(await rows.first().textContent(), /秒/);
    }
    if (n === 1) {
      await one.locator('.result.hit').getByText('答對了！').waitFor();
      await two.locator('.result.miss').getByText('答錯了').waitFor();
      assert.match(await one.locator('.result').textContent(), /累計 1 分/);
      await check(one, 'correct');
      await check(two, 'wrong');
      await check(screen, 'combined-screen');
      await check(host, 'combined-host');
      await one.reload();
      await one.locator('.result.hit').waitFor();
      assert.equal(await one.locator('.reveal .response').count(), 2);
    }
    if (n === 2) await two.locator('.result').getByText('未作答', { exact: true }).waitFor();
    if (n === 12) await one.getByText('等待主持人評分').waitFor();
    if (n === 16) {
      for (const p of [host, screen, one, two]) {
        const names = await p.locator('.solution p.lines').innerText();
        assert.equal(names.split('\n').length, 28);
        assert.ok(!names.includes('、'));
      }
      await check(one, 'names');
      await check(host, 'names-host');
    }
    if (n === 17) {
      await one.locator('.result.hit').waitFor();
      await two.locator('.result.miss').waitFor();
    }
    if (n === 19) assert.match(await one.locator('.result').textContent(), /3 \/ 10 處.*\+6 分/s);
    await click(host, 'responses');
    await screen.locator('.question > .responses .response').first().waitFor();
    assert.equal(await screen.locator('.solution').count(), 0);
    if (n === 1 || n === 17) await check(screen, 'responses-' + n);
    await click(host, 'solution');
    await screen.locator('.solution').waitFor();
    await host.locator('main:not([inert]) [data-action="solution"].selected').waitFor();
    if (n <= 11) {
      assert.equal(await host.locator('[data-action="award-0"].selected').count(), 1);
      assert.equal(await host.locator('.award .selected').count(), 1);
    } else if (q.units) {
      const select = host.locator('[data-team="0"]');
      assert.equal(await select.inputValue(), n === 19 ? '6' : String(q.points));
      if (n === 19) {
        assert.equal(await select.locator('option').count(), 11);
        await check(host, 'locations');
      } else await select.selectOption({ index: 2 });
    } else if (n === 12) await click(host, 'award-0');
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
      await host.locator('main:not([inert]) .rank.first strong').filter({ hasText: '1 分' }).waitFor();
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
