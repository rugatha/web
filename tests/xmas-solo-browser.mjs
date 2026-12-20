import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const entry = '/experience/xmas/';
const deployed = process.env.SOLO_TEST_URL;
const local = createServer(async (req, res) => {
  const p = new URL(req.url, 'http://localhost').pathname;
  const name = p === entry ? 'index.html' : p.slice(entry.length);
  if (!p.startsWith(entry) || !/^(index\.html|solo(?:-questions)?\.js|quiz\.css|party\.webp)$/.test(name)) {
    res.writeHead(404).end();
    return;
  }
  const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css', webp: 'image/webp' };
  const data = await readFile(new URL('../experience/xmas/' + name, import.meta.url));
  res.writeHead(200, { 'Content-Type': mime[name.split('.').pop()] }).end(data);
});
if (!deployed) await new Promise(resolve => local.listen(0, '127.0.0.1', resolve));
const url = deployed || 'http://127.0.0.1:' + local.address().port + entry;
const executablePath = process.env.SOLO_TEST_CHROMIUM;
const browser = await chromium.launch(executablePath ? { executablePath } : { channel: 'chrome' });
try {
  for (const width of [320, 1280]) {
    const page = await browser.newPage({ viewport: { width, height: 800 } });
    const errors = [];
    const requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => requests.push(req.url()));
    await page.goto(url);
    const progress = page.locator('#solo-progress');
    const reveal = page.locator('[aria-controls="solo-answer"]');
    const answer = page.locator('#solo-answer');
    const prev = page.getByRole('button', { name: '上一題' });
    const next = page.getByRole('button', { name: '下一題' });
    const jump = page.getByRole('combobox', { name: '跳到題目' });
    await reveal.waitFor();
    assert.equal(await jump.locator('option').count(), 20);
    assert.equal(await prev.isDisabled(), true);
    assert.match(await page.locator('h2').textContent(), /NPC/);
    assert.match(await page.locator('.solo-choices').innerText(), /151–200/);
    for (let n = 1; n <= 20; n++) {
      assert.equal(Number(await progress.getAttribute('value')), n);
      assert.equal(await reveal.getAttribute('aria-expanded'), 'false');
      assert.equal(await answer.isVisible(), false);
      assert.equal(await answer.textContent(), '');
      await reveal.click();
      assert.equal(await answer.isVisible(), true);
      assert.equal(await reveal.getAttribute('aria-expanded'), 'true');
      assert.ok((await answer.locator('p').textContent()).trim().length > 0);
      if (n === 1) assert.match(await answer.innerText(), /159/);
      if (n === 12) assert.match(await answer.innerText(), /Sebastian Foyer/);
      if (n === 16) assert.match(await answer.innerText(), /不是完整參與名單/);
      if (n === 20) assert.match(await answer.innerText(), /沒有唯一正解/);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      if (n < 20) await next.click();
    }
    await page.getByRole('button', { name: '回第一題' }).click();
    await reveal.focus();
    await page.keyboard.press('Enter');
    assert.equal(await answer.isVisible(), true);
    await page.keyboard.press('Enter');
    assert.equal(await answer.isVisible(), false);
    await jump.selectOption('10');
    assert.match(await page.locator('h2').textContent(), /第一次跑團/);
    await prev.click();
    assert.equal(Number(await progress.getAttribute('value')), 10);
    assert.equal(await page.locator('.team, #join, input[name=answer]').count(), 0);
    assert.ok(requests.every(value => !/firebase|xmasQuiz|\/app\.js/.test(value)));
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('All 20 solo questions passed at 320px and 1280px.');
} finally {
  await browser.close();
  if (!deployed) await new Promise(resolve => local.close(resolve));
}
