import { expect, test } from './fixtures';

test.use({ hasTouch: true });

for (const width of [320, 390]) {
  test(`portfolio actions stay tappable at ${width}px and double text size`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const path of ['/', '/about', '/work', '/secrets', '/home']) {
      await page.goto(path);
      await expect(page.getByRole('main')).toBeVisible();
      for (const size of ['100%', '200%']) {
        await page.evaluate(size => { document.documentElement.style.fontSize = size; }, size);
        const misses = await page.locator('nav a, nav button, main a, main button, summary').evaluateAll(targets =>
          targets.filter(target => {
            const { width, height, left, right } = target.getBoundingClientRect();
            return width < 44 || height < 44 || left < 0 || right > innerWidth;
          }).map(target => target.textContent?.trim()));
        expect(misses, `${path} at ${size}`).toEqual([]);
      }
    }

    const dark = page.getByRole('button', { name: 'Use dark theme' });
    await dark.tap({ position: { x: 2, y: 22 } });
    await expect(dark).toHaveAttribute('aria-pressed', 'true');
    await dark.press('Tab');
    const email = page.getByRole('link', { name: 'Email' });
    await expect(email).toBeFocused();
    await page.keyboard.press('Tab');
    const github = page.getByRole('link', { name: 'GitHub (opens in a new tab)' });
    await expect(github).toBeFocused();

    const contact = page.getByRole('navigation', { name: 'Contact and site links' });
    await contact.getByRole('link', { name: 'About' }).tap({ position: { x: 2, y: 3 } });
    await expect(page).toHaveURL(/\/about$/);
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);

    // Moving backwards must not put the previous project behind the sticky bar.
    await page.getByRole('link', { name: 'Explore ExxonMobil work' }).press('Shift+Tab');
    const explore = page.getByRole('link', { name: 'Explore AI tools' });
    await expect(explore).toBeFocused();
    const nav = page.getByRole('navigation', { name: 'Primary navigation' });
    const bottom = await nav.evaluate(element => element.getBoundingClientRect().bottom);
    expect(await explore.evaluate(element => element.getBoundingClientRect().top)).toBeGreaterThan(bottom);
    await explore.tap({ position: { x: 12, y: 42 } });
    await expect(page).toHaveURL(/\/work#ai-tools$/);
    await expect(page.locator('#ai-tools h3')).toBeInViewport();
    await page.goBack();
    await expect(page).toHaveURL(/\/home$/);
    await expect(dark).toHaveAttribute('aria-pressed', 'true');
  });
}
