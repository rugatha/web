import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const { images } = JSON.parse(readFileSync('docs/image-migration/weapons.json', 'utf8'));
const capture = async (page, name) => {
  if (process.env.WEAPON_SCREENSHOTS) await page.screenshot({path: process.env.WEAPON_SCREENSHOTS + '/' + name + '.png'});
};
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'GET' && (url.origin === new URL(baseURL).origin ||
      (url.hostname === 'firebasestorage.googleapis.com' && url.pathname.includes('/o/public-images%2F')))) return route.continue();
    return route.abort();
  });
});

for (const width of [1366, 390]) {
  test('weapon text follows the selected language at ' + width, async ({page}) => {
    await page.setViewportSize({width, height:900});
    await page.goto('/toolbox/weapons/');
    await expect(page.locator('#auth-status')).toHaveText('點此登入');
    const checkLanguage = async (english) => {
      const text = await page.evaluate(() => {
        const labels = Array.from(document.querySelectorAll('[aria-label], [title], [alt], [placeholder]'),
          el => [el.getAttribute('aria-label'), el.title, el.alt, el.placeholder].join(' '));
        return [document.title, document.body.innerText, ...labels].join('\n');
      });
      expect(text.replace(/\d+d\d+/g, '')).not.toMatch(english ? /\p{Script=Han}/u : /[a-z]/i);
    };
    for (const english of [false, true, false]) {
      if (english !== (await page.locator('html').getAttribute('lang') === 'en')) {
        await page.click('[data-lang-toggle]');
      }
      for (const view of ['gallery', 'table']) {
        await page.click('[data-view="' + view + '"]');
        await expect(page.locator('.weapon-name')).toHaveCount(images.length);
        await checkLanguage(english);
        await page.fill('#searchInput', english ? '細劍' : 'Rapier');
        await expect(page.locator('.weapon-name')).toHaveText(english ? 'Rapier' : '細劍');
        await page.locator('.weapon-name').click();
        await expect(page.locator('#previewName')).toHaveText(english ? 'Rapier' : '細劍');
        await checkLanguage(english);
        await page.click('#closePreview');
        await page.fill('#searchInput', '');
      }
    }
  });

  test('weapon views, filters, keyboard and cloud images at ' + width, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/toolbox/');
    await page.locator('a[href="weapons/"]').click();
    const cards = page.locator('.weapon-card');
    await expect(cards).toHaveCount(images.length);
    const thumbs = cards.locator('img');
    await expect.poll(() => thumbs.first().evaluate(img => img.naturalWidth), {timeout:15000}).toBe(360);
    expect(await thumbs.evaluateAll(nodes => nodes.map(n => n.src))).toEqual(images.map(i => i.thumb.url));
    await thumbs.evaluateAll(nodes => Promise.all(nodes.slice(0, 10).map(img => img.decode())));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await capture(page, 'gallery-' + width);
    await page.fill('#searchInput', '弩');
    await expect(cards).toHaveCount(3);
    await cards.first().click();
    await expect(page.locator('#previewName')).toHaveText('輕弩');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('#previewName')).toHaveText('手弩');
    const full = page.locator('#previewArt img');
    await expect(full).toHaveAttribute('src', images.find(i => i.id === 'hand-crossbow').reading.url);
    await full.evaluate(img => img.decode());
    await capture(page, 'detail-' + width);
    await page.click('#next');
    await expect(page.locator('#next')).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(cards.first()).toBeFocused();
    await page.click('[data-lang-toggle]');
    await expect(cards.first()).toContainText('Light Crossbow');
    await page.selectOption('#sortField', 'nameZh');
    await expect(cards.first()).toContainText('Hand Crossbow');
    await page.click('#reverseSort');
    await page.click('[data-view="table"]');
    await expect(page.locator('#weaponRows tr')).toHaveCount(3);
    await expect(page.locator('.weapon-link').first()).toContainText('Light Crossbow');
    expect(await page.locator('.table-wrap').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    await expect(page.locator('#weaponRows .base').first()).toHaveText('1d8');
    await capture(page, 'table-' + width);
    await page.locator('.weapon-link').last().click();
    await expect(page.locator('#previewName')).toHaveText('Hand Crossbow');
    await page.click('#closePreview');
    await page.reload();
    await expect(page.locator('.table-wrap')).toBeVisible();
    await page.click('[data-view="gallery"]');
    if (width < 1080) await page.click('#toggleFilters');
    await page.selectOption('#rangeFilter', '近戰');
    await page.fill('#searchInput', 'heavy crossbow');
    await expect(page.locator('#emptyState')).toBeVisible();
    await page.click('#resetButton');
    await expect(cards).toHaveCount(images.length);
    if (width < 1080) await capture(page, 'filters-' + width);
    if (width > 1080) {
      await thumbs.evaluateAll(nodes => Promise.all(nodes.map(img => { img.loading = 'eager'; return img.decode(); })));
      for (let i = 0; i < images.length; i++) {
        await cards.nth(i).click();
        await expect(full).toHaveAttribute('src', images[i].reading.url);
        await full.evaluate(img => img.decode());
        expect(await full.evaluate(img => img.naturalWidth)).toBeGreaterThan(360);
        await page.click('#closePreview');
      }
    }
  });
}

test('unavailable artwork still allows weapon lookup', async ({page}) => {
  await page.route('**/*weapons%2F*', route => route.abort());
  await page.goto('/toolbox/weapons/');
  await page.fill('#searchInput', 'Rapier');
  await expect(page.locator('.weapon-card .image-error')).toBeVisible();
  await page.locator('.weapon-card').click();
  await expect(page.locator('#previewArt .image-error')).toBeVisible();
  await expect(page.locator('#stats')).toContainText('1d8');
});
