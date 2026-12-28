import { openUserMenu } from '../../../../tests/e2e/user-menu.mjs';
import { expect, type Page, test } from './frozen-clock';
import { syntheticVault } from './synthetic-vault';

async function expectFits(page: Page, label: string): Promise<void> {
  const overflow = await page.evaluate(() => {
    const main = document.querySelector('.main-content') as HTMLElement | null;
    const viewWidth = document.documentElement.clientWidth;
    let right = 0;
    let edge = '';
    for (const node of Array.from(document.querySelectorAll('body *'))) {
      const el = node as HTMLElement;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) continue;
      const box = el.getBoundingClientRect();
      if (box.width < 8 || box.height < 8) continue;
      let clipped = false;
      for (let parent = el.parentElement; parent; parent = parent.parentElement) {
        const overflowX = getComputedStyle(parent).overflowX;
        if ((overflowX === 'auto' || overflowX === 'scroll') && box.right > parent.getBoundingClientRect().right + 1) {
          clipped = true;
          break;
        }
      }
      if (clipped) continue;
      if (box.right > right) {
        right = box.right;
        edge = `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')} ${box.left.toFixed(0)}+${box.width.toFixed(0)}`;
      }
    }
    const scrolling = document.scrollingElement || document.documentElement;
    return {
      main: main ? main.scrollWidth - main.clientWidth : 0,
      page: scrolling.scrollWidth,
      innerWidth: window.innerWidth,
      right,
      viewWidth,
      edge,
    };
  });
  expect(overflow.main, `${label} horizontal scroll`).toBeLessThanOrEqual(1);
  expect(overflow.page, `${label} document scrollWidth`).toBeLessThanOrEqual(overflow.innerWidth);
  expect(overflow.right, `${label} right edge ${overflow.edge}`).toBeLessThanOrEqual(overflow.viewWidth + 1);
}

test('phone shell scrolls in one column and does not count refreshed tickers', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const vault = await syntheticVault(page, {
    assets: [{ id: 1, name: 'Checking', category: 'cash', current_value: 1000, as_of_date: '2026-10-01' }],
    liabilities: [{ id: 2, name: 'Card', category: 'credit_card', balance_owed: 100, as_of_date: '2026-10-01' }],
    holdings: [{
      id: 10, symbol: 'VOO', shares: 2, purchase_price: 80, purchase_date: '2022-01-01',
      current_price: 100, price_source: 'manual', position_as_of: '2026-10-10', company_name: 'Vanguard 500',
    }],
    transactions: [{ id: 3, date: '2026-10-02', type: 'expense', kind: 'purchase', category: 'Food', amount: 40, description: 'Grocery' }],
  });

  await vault.open('/');
  await expect.poll(() => vault.data('holdings')[0]?.current_price).toBe(125);
  await expect(page.locator('.market-banner')).toHaveCount(0);
  await expect(page.getByText(/of \d+ tickers/)).toHaveCount(0);
  const sections = page.getByRole('navigation', { name: 'Finance sections' });
  await expect(sections).toBeVisible();
  await expect(page.locator('.mobile-tabbar')).toHaveCount(0);
  await expectFits(page, 'home');

  await sections.getByRole('link', { name: 'Accounts', exact: true }).click();
  await expect(page).toHaveURL(/\/have/);
  await expectFits(page, 'assets');
  await page.getByRole('link', { name: 'Holdings' }).click();
  await expect(page.locator('td[data-label="Shares"]').first()).toBeVisible();
  await expectFits(page, 'holdings');
  await page.getByRole('button', { name: 'Add holding' }).click();
  const dialog = page.locator('.ui-dialog-panel');
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate(el => getComputedStyle(el).transform)).toBe('none');
  const dialogBox = await dialog.boundingBox();
  // Subpixel layout can put boundingBox() a fraction past the viewport; allow up to 0.5px.
  expect(dialogBox?.width ?? 999).toBeLessThanOrEqual(390 + 0.5);
  expect((dialogBox?.y ?? 0) + (dialogBox?.height ?? 0)).toBeLessThanOrEqual(844 + 0.5);
  await page.keyboard.press('Escape');

  await sections.getByRole('link', { name: 'Activity', exact: true }).click();
  await expect(page).toHaveURL(/\/spending/);
  await expectFits(page, 'spending');
  const activity = page.getByRole('table', { name: 'Transactions history' }).locator('tbody tr').first();
  await activity.scrollIntoViewIfNeeded();
  await expect(activity).toContainText('Food');
  await expect(activity).toContainText('Grocery');
  await activity.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Edit transaction' }).getByLabel('Description (optional)')).toHaveValue('Grocery');
  await page.keyboard.press('Escape');
  await expectFits(page, 'transaction');
  await page.getByRole('link', { name: 'Calendar' }).click();
  await expect(page.locator('.calendar-grid')).toBeVisible();
  await expectFits(page, 'calendar');

  await sections.getByRole('link', { name: 'Pay', exact: true }).click();
  await expect(page).toHaveURL(/\/pay/);
  await expectFits(page, 'pay');

  await sections.getByRole('link', { name: 'Planning', exact: true }).click();
  await expect(page).toHaveURL(/\/planning/);
  await expectFits(page, 'planning');
  const scrolled = await page.evaluate(() => {
    const main = document.querySelector('.main-content') as HTMLElement;
    const before = main.scrollTop;
    main.scrollTop = main.scrollHeight;
    return { before, after: main.scrollTop, height: main.scrollHeight, client: main.clientHeight };
  });
  expect(scrolled.height).toBeGreaterThan(scrolled.client);
  expect(scrolled.after).toBeGreaterThan(scrolled.before);

  await sections.getByRole('link', { name: 'Home', exact: true }).click();
  await openUserMenu(page);
  await page.getByRole('button', { name: 'Guide' }).click();
  const tutorial = page.locator('.tutorial-panel');
  await expect(tutorial).toBeVisible();
  const tutorialBox = await tutorial.boundingBox();
  // Subpixel layout can put boundingBox() a fraction past the viewport; allow up to 0.5px.
  expect(tutorialBox?.width ?? 999).toBeLessThanOrEqual(390 + 0.5);
  expect(tutorialBox?.height ?? 999).toBeLessThanOrEqual(844 + 0.5);
  await expect(tutorial).toContainText('How Finance works');
  await page.getByRole('button', { name: 'Close', exact: true }).click();

  await page.setViewportSize({ width: 320, height: 700 });
  await expect(sections).toBeVisible();
  await expect(page.locator('.mobile-tabbar')).toHaveCount(0);
  await expectFits(page, 'narrow home');
});
