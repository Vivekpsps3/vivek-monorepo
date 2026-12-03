import { expect, test } from '../../../../tests/e2e/fixtures';
import { moneyText } from './money-text';
import { syntheticVault } from './synthetic-vault';

// F20: the projection leads with a plain-language answer, an HTML legend,
// and a yearly table behind "Show as table".
test('projection answer, legend and yearly table', async ({ page }) => {
  const vault = await syntheticVault(page, {
    holdings: [{ id: 1, symbol: 'VOO', shares: 1, cost_basis: 500, position_date: '2026-01-01' }],
  });
  vault.setQuote('VOO', { price: 700.86 });
  await vault.open('/planning/projection');

  await expect(page.getByRole('heading', { name: moneyText('About $5,689 in 30 years') })).toBeVisible();
  await expect(page.getByText(moneyText('Starting from $700.86 · 7% a year · $0.00 a month'))).toBeVisible();

  // HTML legend toggles series visibility state.
  const projectedToggle = page.getByRole('button', { name: 'Projected value' });
  await expect(projectedToggle).toBeVisible();
  await projectedToggle.click();
  await expect(projectedToggle).toHaveAttribute('aria-pressed', 'false');
  await projectedToggle.click();
  await expect(projectedToggle).toHaveAttribute('aria-pressed', 'true');

  // Yearly table.
  await page.getByRole('button', { name: 'Show as table' }).click();
  const table = page.getByRole('table', { name: 'Projection by year' });
  await expect(table).toBeVisible();
  await expect(table.getByRole('row')).toHaveCount(31); // header + 30 years
  await expect(table).toContainText(moneyText('$5,689'));

  // Presets and the Custom path (focus moves to the growth input).
  await page.getByRole('button', { name: '10% annual growth preset' }).click();
  await expect(page.getByRole('heading', { name: /in 30 years/ })).not.toHaveText(moneyText('About $5,689 in 30 years'));
  await page.getByRole('button', { name: 'Custom annual growth' }).click();
  const growthInput = page.locator('#growthInput');
  await expect(growthInput).toBeFocused();
  await growthInput.fill('6');
  await expect(page.getByText(/6% a year/)).toBeVisible();
});

for (const viewport of [{ width: 320, height: 844 }, { width: 390, height: 844 }, { width: 1280, height: 800 }]) {
  test.describe(`scenario comparison at ${viewport.width}px`, () => {
    const touch = viewport.width < 769;
    test.use({ viewport, hasTouch: touch });

    test('keeps row and column context when projection values change', async ({ page }) => {
      const vault = await syntheticVault(page, {
        holdings: [{ id: 1, symbol: 'VOO', shares: 1, cost_basis: 500, position_date: '2026-01-01' }],
      });
      vault.setQuote('VOO', { price: 700.86 });
      await vault.open('/planning/projection');

      const disclosure = page.getByText('Milestones and scenarios', { exact: true });
      if (touch) await disclosure.tap();
      else await disclosure.press('Enter');
      const table = page.getByRole('table', { name: 'Scenario comparison' });
      await expect(table.getByRole('columnheader')).toHaveText(['Scenario', '30 year value', 'Monthly income']);
      const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '6% growth' }) });
      const numericCells = row.getByRole('cell', { name: /^\$\u2060?[\d,.]+$/ });
      await expect(numericCells).toHaveCount(2);
      const projected = numericCells.first();
      const original = await projected.innerText();
      expect(await projected.evaluate(cell => getComputedStyle(cell, '::before').content))
        .toBe(touch ? '"30 year value" / ""' : 'none');

      const length = page.getByRole('spinbutton', { name: /Projection length/ });
      if (touch) await length.tap();
      await length.press('ArrowDown');
      await expect(table.getByRole('columnheader', { name: '29 year value' })).toBeAttached();
      await expect(projected).toHaveAttribute('data-label', '29 year value');
      await expect(projected).not.toHaveText(original);
      await expect(numericCells).toHaveCount(2);
      await expect(length).toBeFocused();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  });
}
