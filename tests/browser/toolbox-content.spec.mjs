import {test,expect} from '@playwright/test';
test.beforeEach(async ({context})=>{
  await context.route('**/*',r=>['localhost','127.0.0.1'].includes(new URL(r.request().url()).hostname)?r.continue():r.abort());
});
test('advantage includes the modifier and switches its rendered result language',async({page})=>{
  await page.goto('/toolbox/dice_roll/');
  await page.locator('#modifier').selectOption('5');
  await page.evaluate(()=>Math.random=()=>0.5);
  await page.locator('#advantage-button').click();
  await expect(page.locator('.result .total strong')).toHaveText('16');
  await expect(page.locator('.is-kept').first()).toHaveText('11');
  await expect(page.locator('.history-item').first()).toContainText('+ 5: 16');
  await page.locator('[data-lang-toggle]').click();
  await expect(page.locator('.result h2')).toHaveText('Advantage Roll');
  await expect(page.locator('[data-i18n="rules"]')).toContainText('Ability checks and ordinary saving throws');
});
test('mixed rolls draw both percentile dice and score double zero as 100', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/toolbox/dice_roll/');
  await page.locator('[data-sides="4"]').selectOption('2');
  await page.locator('[data-sides="20"]').selectOption('0');
  await page.locator('[data-sides="100"]').selectOption('1');
  await page.evaluate(() => {
    const rolls = [0, 0.99, 0, 0];
    const random = Math.random;
    Math.random = () => rolls.shift();
    try {
      document.getElementById('roll-button').click();
    } finally {
      Math.random = random;
    }
  });
  await expect(page.locator('#standard-tray .dice-tile canvas')).toHaveCount(4);
  await expect(page.locator('#standard-tray .dice-tile--pair canvas')).toHaveCount(2);
  await expect(page.locator('#result .value')).toHaveText(['1', '4', '100']);
  await expect(page.locator('#result .total strong')).toHaveText('105');
  await expect(page.locator('.history-item').first()).toHaveText('2d4 + 1d100: 105');
});
test('character sets roll one at a time and assign tied totals independently', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/toolbox/dice_roll/');
  const creationTab = page.getByRole('tab', { name: '創角擲骰' });
  const standardTab = page.getByRole('tab', { name: '各種骰子' });
  const standardPanel = page.locator('#standard-panel');
  await expect(page.getByRole('tab')).toHaveCount(3);
  await expect(standardPanel).toBeVisible();
  await standardTab.focus();
  await standardTab.press('ArrowRight');
  await expect(creationTab).toBeFocused();
  await expect(creationTab).toHaveAttribute('aria-selected', 'true');
  await expect(standardPanel).toBeHidden();
  await expect(page.locator('[data-ability-roll]')).toHaveCount(6);
  const strength = page.locator('#creation-str-roll');
  const dexterity = page.locator('#creation-dex-roll');
  const strengthBonus = page.locator('#creation-str-bonus');
  await expect(strength).toBeDisabled();
  await expect(strengthBonus).toHaveValue('0');
  await expect(strengthBonus.locator('option')).toHaveText(['−5', '−4', '−3', '−2', '−1', '+0', '+1', '+2', '+3', '+4', '+5']);
  await strengthBonus.selectOption('-5');
  await page.evaluate(() => {
    const rolls = [1, 1, 2, 3, 2, 2, 2, 2, 6, 6, 6, 6, 1, 2, 3, 4, 1, 3, 3, 3, 2, 4, 4, 4];
    Math.random = () => (rolls.shift() - 0.5) / 6;
  });
  const totals = page.locator('.creation-round__heading strong');
  const expected = ['6', '6', '18', '9', '9', '12'];
  await page.getByRole('button', { name: '擲第 1 組' }).click();
  await expect(totals).toHaveText(['6']);
  await expect(strength).toBeDisabled();
  await expect(page.locator('.creation-tray').locator('~ .creation-abilities')).toHaveCount(1);
  await standardTab.click();
  await expect(standardPanel).toBeVisible();
  await expect(page.locator('#creation-panel')).toBeHidden();
  await creationTab.click();
  for (let group = 2; group <= expected.length; group++) {
    await page.getByRole('button', { name: `擲第 ${group} 組` }).click();
    await expect(totals).toHaveText(expected.slice(0, group));
  }
  await expect(page.locator('.creation-round__kept').first().locator('span')).toHaveText(['1', '2', '3']);
  await expect(page.locator('.creation-round__discarded').first()).toHaveText('1');
  await expect(page.locator('.creation-tray .dice-tile--discarded')).toHaveCount(1);
  await expect(page.locator('#creation-roll')).toBeHidden();
  await page.locator('#creation-roll').evaluate(button => button.click());
  await expect(totals).toHaveText(expected);
  await strength.selectOption('0');
  await expect(dexterity.locator('option[value="0"]')).toBeDisabled();
  await dexterity.selectOption('1');
  await expect(page.locator('#creation-str-name').locator('..').locator('[data-ability-score]')).toHaveText('1');
  await expect(page.locator('#creation-str-modifier + output')).toHaveText('−5');
  await expect(page.locator('#creation-dex-modifier + output')).toHaveText('−2');
  await strength.selectOption('2');
  await expect(dexterity.locator('option[value="0"]')).toBeEnabled();
  await strengthBonus.selectOption('5');
  await expect(page.locator('#creation-str-modifier + output')).toHaveText('+6');
  await page.locator('[data-lang-toggle]').click();
  await expect(page.locator('#creation-str-name')).toHaveText('Strength STR');
  await expect(strength).toHaveValue('2');
});
test('character rolls recalculate completed sets when the discard rule changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/toolbox/dice_roll/');
  await expect(page.locator('#standard-tray figcaption')).toBeVisible();
  await page.getByRole('tab', { name: '創角擲骰' }).click();
  const rule = page.getByRole('checkbox', { name: '改移除最高數值' });
  await expect(rule).not.toBeChecked();
  await page.evaluate(() => {
    const rolls = Array.from({ length: 6 }, () => [2, 6, 3, 6]).flat();
    Math.random = () => (rolls.shift() - 0.5) / 6;
  });
  const totals = page.locator('.creation-round__heading strong');
  const latestDice = page.locator('.creation-tray .dice-tile');
  for (let group = 1; group <= 2; group++) {
    await page.getByRole('button', { name: `擲第 ${group} 組` }).click();
  }
  await expect(totals).toHaveText(['15', '15']);
  await expect(latestDice.nth(0)).toHaveClass(/dice-tile--discarded/);
  await rule.check();
  await expect(page.locator('#creation-roll-help')).toContainText('最高');
  await expect(totals).toHaveText(['11', '11']);
  await expect(latestDice.nth(1)).toHaveClass(/dice-tile--discarded/);
  for (let group = 3; group <= 6; group++) {
    await page.getByRole('button', { name: `擲第 ${group} 組` }).click();
  }
  await expect(totals).toHaveText(Array(6).fill('11'));
  await expect(page.locator('.creation-round__discarded')).toHaveText(Array(6).fill('6'));
  await expect(page.locator('.creation-round__kept').first().locator('span')).toHaveText(['2', '3', '6']);
  await expect(page.locator('.creation-tray figcaption').first()).toBeHidden();
  const strength = page.locator('#creation-str-roll');
  await strength.selectOption('0');
  await expect(page.locator('#creation-str-modifier + output')).toHaveText('+0');
  await rule.uncheck();
  await expect(totals).toHaveText(Array(6).fill('15'));
  await expect(latestDice.nth(0)).toHaveClass(/dice-tile--discarded/);
  await expect(strength).toHaveValue('0');
  await expect(page.locator('#creation-str-modifier + output')).toHaveText('+2');
});
test('an in-flight character roll uses the newly selected discard rule on landing', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/toolbox/dice_roll/');
  await page.getByRole('tab', { name: '創角擲骰' }).click();
  await page.evaluate(() => {
    const rolls = [1, 6, 3, 4];
    Math.random = () => (rolls.shift() - 0.5) / 6;
    document.getElementById('creation-roll').click();
    document.getElementById('creation-drop-highest').click();
  });
  await expect(page.getByRole('checkbox', { name: '改移除最高數值' })).toBeChecked();
  await expect(page.locator('.creation-round__heading strong')).toHaveText('8');
  await expect(page.locator('.creation-tray .dice-tile').nth(1)).toHaveClass(/dice-tile--discarded/);
});
test('Wild Magic opens the third tab without leaving the dice page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('/toolbox/dice_roll/');
  const originalUrl = page.url();
  const wildMagicTab = page.getByRole('tab', { name: '狂野魔法潮湧', exact: true });
  await wildMagicTab.click();
  await expect(page).toHaveURL(originalUrl);
  await expect(wildMagicTab).toHaveAttribute('aria-selected', 'true');
  const panel = page.getByRole('tabpanel', { name: '狂野魔法潮湧', exact: true });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('heading', { name: '狂野魔法潮湧', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: '擲 d100' })).toBeVisible();
  await expect(page.getByRole('tabpanel')).toHaveCount(1);
  await wildMagicTab.press('ArrowRight');
  await expect(page.getByRole('tabpanel', { name: '各種骰子' })).toBeVisible();
  await expect(page).toHaveURL(originalUrl);
  await page.locator('[data-lang-toggle]').click();
  await expect(page.getByRole('tab', { name: 'Wild Magic Surge', exact: true })).toBeVisible();
  const bounds = await page.getByRole('tab').evaluateAll(tabs => tabs.map(tab => {
    const { top, left, right } = tab.getBoundingClientRect();
    return { top, left, right };
  }));
  expect(bounds.every(({ top, left, right }) => top === bounds[0].top && left >= 0 && right <= 320)).toBe(true);
});
test('Wild Magic rolls two percentile dice and shows the matching localized effect', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/toolbox/dice_roll/');
  await page.getByRole('tab', { name: '狂野魔法潮湧', exact: true }).click();
  await page.evaluate(() => {
    const dice = [0, 0.75, 0.25, 0.55, 0.35, 0.15, 0, 0];
    window.percentileDiceUsed = 0;
    Math.random = () => {
      window.percentileDiceUsed++;
      return dice.shift();
    };
  });
  const button = page.getByRole('button', { name: '擲 d100' });
  const total = page.locator('#wild-magic-total');
  const effect = page.locator('#wild-magic-effect');
  const previewDice = page.locator('.wild-magic-stage canvas');
  await expect(page.locator('.wild-magic-stage').getByRole('button', { name: '擲 d100' })).toBeVisible();
  await expect(page.locator('.wild-magic-controls p')).toHaveCount(0);
  await expect(previewDice).toHaveCount(2);
  await expect(previewDice.first()).toBeVisible();
  await expect(previewDice.last()).toBeVisible();
  await expect(page.locator('#wild-magic-result')).toBeHidden();
  await expect(page.locator('#wild-magic-status')).toBeHidden();
  expect(await page.evaluate(() => window.percentileDiceUsed)).toBe(0);
  await button.click();
  await expect(page.locator('.wild-magic-tray canvas')).toHaveCount(2);
  await expect(page.locator('#wild-magic-status')).toHaveText('擲骰中…');
  await expect(page.locator('#wild-magic-result')).toBeHidden();
  await expect(total).toHaveText('07');
  await expect(effect).toContainText('3 環火球術');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await button.click();
  await expect(total).toHaveText('25');
  await expect(effect).toContainText('感知（觀察）檢定具有優勢');
  await button.click();
  await expect(total).toHaveText('31');
  await expect(effect).toHaveText('你被傳送到星界位面，直到你下個回合結束，之後回到原本空間；若該空間已被佔據，改為最近的未佔據空間。');
  await expect(page.locator('#wild-magic-result')).not.toContainText('Oracle');
  const [points, description, result] = await Promise.all([
    total.boundingBox(), effect.boundingBox(), page.locator('#wild-magic-result').boundingBox()
  ]);
  const center = box => box.x + box.width / 2;
  expect(description.y).toBeGreaterThan(points.y + points.height);
  expect(Math.abs(center(points) - center(result))).toBeLessThan(1);
  expect(Math.abs(center(description) - center(result))).toBeLessThan(1);
  await expect(effect).toHaveCSS('text-align', 'center');
  expect(description.height).toBeGreaterThan(points.height);
  await button.click();
  await expect(total).toHaveText('100');
  await expect(effect).toContainText('已消耗的術法點');
  await page.locator('[data-lang-toggle]').click();
  await expect(effect).toContainText('expended sorcery points');
  await expect(total).toHaveText('100');
});
test('equipment and feat descriptions render in both languages without missing translations',async({page})=>{
  for(const path of ['armor','weapons','packs','tools','background','feats']){
    await page.goto(`/toolbox/${path}/`);
    await expect(page.locator('h1')).toBeVisible();
    await page.locator('[data-lang-toggle]').click();
    await expect(page.locator('html')).toHaveAttribute('lang',/en|zh-Hant/);
    await expect(page.locator('body')).not.toContainText('undefined');
  }
  await page.goto('/toolbox/armor/');
  await page.evaluate(()=>setLanguage('en'));
  await expect(page.locator('#armorRows')).not.toContainText('無');
  await expect(page.locator('[data-i18n="rule"]')).toContainText('Dwarves');
  await page.goto('/toolbox/weapons/');
  await page.evaluate(()=>setLanguage('en'));
  await expect(page.locator('[data-i18n="specialRules"]')).toContainText('A net deals no damage');
});
test('HP recalculation maximizes only the starting die and later gains never drop below one',async({page})=>{
  await page.goto('/toolbox/character_sheet/');
  await page.evaluate(()=>{
    document.querySelector('#hitDice').value='2d8/con-5';
    document.querySelector('#hpRollHistory').value='[]';
    crypto.getRandomValues=arr=>{arr.fill(0);return arr;};
    document.querySelector('#rollHP').click();
    document.querySelector('#rollHP').click();
  });
  await expect(page.locator('#hpRollResults')).toContainText('= 4');
  await expect(page.locator('#hpRollResults')).toContainText('d8: 8');
  await expect(page.locator('#hpRollResults')).toContainText('d8: 1');
});
