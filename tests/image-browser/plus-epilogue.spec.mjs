import { test, expect } from '@playwright/test';

const plus = '/campaigns/pages/rugatha-plus/';
const epilogue = plus + 'epilogue/';
const chapter8 = plus + 'plus-c08/chpt08.html';

test.use({ serviceWorkers: 'block' });

test('Plus opens its bilingual epilogue directly and ends navigation there', async ({ page, baseURL }) => {
  // The article and navigation must work even without the Firebase SDK.
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  await page.goto(plus);
  const last = page.locator('.chapter-list li').last();
  await expect(last).toHaveText('尾聲');
  await expect(last.locator('img')).toHaveAttribute('src', /epilogue.*thumb-/);
  await last.getByText('尾聲').click();
  await expect(page).toHaveURL(epilogue);
  const content = page.locator('[data-role="chapter-content"]');
  await expect(content.locator('h2:visible')).toHaveText(['YHWH', '喜利', '薩梅爾', '波']);
  await expect(page.locator('.related-pcs__card')).toHaveCount(5);
  await expect(page.locator('.related-npcs__card')).toHaveCount(5);
  await expect(page.locator('#password-gate, .chapter-nav__item--next')).toHaveCount(0);
  await page.locator('[data-chapter-language-toggle]').click();
  await expect(content.locator('h2:visible')).toHaveText(['YHWH', 'Siri', 'Samael', 'Beau']);
  await expect(page.locator('.chapter-nav__item--prev')).toContainText('The Peak of Silence');
  await page.locator('.chapter-nav__item--prev').click();
  await expect(page).toHaveURL(chapter8);
  await expect(page.locator('#password-gate, input[type=password]')).toHaveCount(0);
  await expect(content.locator('.campaign-detail__content_en p').first()).toBeVisible();
  await page.locator('.chapter-nav__item--next').click();
  await expect(page).toHaveURL(epilogue);
  await expect(page.locator('h1')).toHaveText('Epilogue');
  await page.locator('.chapter-nav__item--arc').click();
  await expect(page).toHaveURL(plus);
});
