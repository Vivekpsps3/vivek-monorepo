import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator } from './fixtures';

test.use({trace: 'off', screenshot: 'off'});

async function activate(target: Locator, touch: boolean): Promise<void> {
  if (touch) await target.tap();
  else {
    await target.focus();
    await target.press('Enter');
  }
}

for (const {width, height, touch} of [
  {width: 320, height: 844, touch: true},
  {width: 390, height: 844, touch: true},
  {width: 1280, height: 800, touch: false},
]) for (const theme of ['light', 'dark'] as const) {
  test.describe(`${width} ${theme}`, () => {
    test.use({viewport: {width, height}, hasTouch: touch});

    for (const [scope, timezone] of [['travel', 'America/Los_Angeles'], ['media', 'Asia/Kolkata']] as const) {
      test(`Settings ${scope} calendar puts subscription actions first`, async ({page, request}, info) => {
        expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
        await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
        let active = false;
        let generation = 0;
        let failCreate = true;
        const row = {id: 1, scope, timezone};
        // These stand-ins do not include a capability or reach any feed endpoint.
        const urlFor = (revision: number) => `https://calendar.example.test/fixtures/${scope}/${revision}.ics`;
        await page.route('**/api/account/calendar-feeds{,/**}', async route => {
          const feedRequest = route.request();
          const method = feedRequest.method();
          if (method === 'GET') return route.fulfill({json: active ? [row] : []});
          if (method === 'DELETE') {
            active = false;
            return route.fulfill({status: 204});
          }
          if (!new URL(feedRequest.url()).pathname.endsWith('/rotate')) {
            expect(feedRequest.postDataJSON()).toEqual({scope, timezone});
            if (failCreate) {
              failCreate = false;
              return route.fulfill({status: 503, json: {detail: 'synthetic outage'}});
            }
            active = true;
          }
          return route.fulfill({status: 201, json: {...row, url: urlFor(++generation)}});
        });
        await page.goto('/settings/calendars');
        const heading = page.getByRole('heading', {level: 1, name: 'Calendars'});
        const calendar = page.getByLabel('Calendar', {exact: true});
        const zone = page.getByLabel('Timezone', {exact: true});
        const create = page.getByRole('button', {name: 'Create subscription'});
        const help = page.locator('summary', {hasText: 'Calendar feed details'});
        const eventWindow = page.getByText('Feeds cover the past week', {exact: false});
        const error = page.getByRole('status').filter({hasText: 'Could not update'});
        const field = page.getByLabel('One-time calendar URL');
        const rotate = page.getByRole('button', {name: `Rotate URL for ${scope}`});
        const revoke = page.getByRole('button', {name: `Revoke URL for ${scope}`});

        await expect(heading).toBeVisible();
        await expect(create).toBeEnabled();
        await expect(calendar).toBeInViewport({ratio: 1});
        await expect(zone).toBeInViewport({ratio: 1});
        await expect(create).toBeInViewport({ratio: 1});
        await expect(create).toHaveAccessibleDescription('Keep the URL private. Anyone with it can read the selected feed.');
        await expect(eventWindow).toBeHidden();
        await page.screenshot({path: info.outputPath('before-creation.png')});
        await activate(help, touch);
        await expect(eventWindow).toBeVisible();
        await expect(page.getByText('Finance and Health are excluded.', {exact: false})).toBeVisible();
        await activate(help, touch);
        await expect(eventWindow).toBeHidden();

        await calendar.selectOption(scope);
        await zone.fill(timezone);
        await activate(create, touch);
        await expect(error).toBeFocused();
        await expect(calendar).toHaveValue(scope);
        await expect(zone).toHaveValue(timezone);
        await activate(create, touch);
        await expect(field).toBeFocused();
        await expect(field).toHaveValue(urlFor(1));
        await expect(field).toHaveAccessibleDescription('Keep this URL private. Anyone with it can read the feed.');
        await activate(page.getByRole('button', {name: 'Copy URL', exact: true}), touch);
        // HTTP fixture origins may deny clipboard permissions. The fallback selects the input.
        await expect(page.getByRole('status').filter({hasText: /copied|Select and copy/})).toBeVisible();
        expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
        const persisted = await page.evaluate(url =>
          JSON.stringify([Object.entries(localStorage), Object.entries(sessionStorage)]).includes(url), urlFor(1));
        expect(persisted).toBe(false);
        await activate(page.getByRole('button', {name: 'Hide URL'}), touch);
        await expect(field).toHaveCount(0);
        await expect(calendar).toBeFocused();

        await page.reload();
        await expect(rotate).toBeEnabled();
        await expect(rotate).toBeInViewport({ratio: 1});
        await expect(revoke).toBeInViewport({ratio: 1});
        await expect(field).toHaveCount(0);
        await page.screenshot({path: info.outputPath('existing-subscription.png')});
        const rotateDialog = page.getByRole('dialog', {name: 'Rotate calendar URL?'});
        await activate(rotate, touch);
        await expect(rotateDialog).toContainText('Keep the new URL private');
        await expect(rotateDialog.getByRole('button', {name: 'Cancel'})).toBeFocused();
        await activate(rotateDialog.getByRole('button', {name: 'Cancel'}), touch);
        await expect(rotate).toBeFocused();
        expect(generation).toBe(1);
        await activate(rotate, touch);
        await activate(rotateDialog.getByRole('button', {name: 'Rotate URL', exact: true}), touch);
        await expect(field).toBeFocused();
        await expect(field).toHaveValue(urlFor(2));
        await activate(revoke, touch);
        await activate(page.getByRole('dialog', {name: 'Revoke calendar URL?'}).getByRole('button', {name: 'Revoke URL', exact: true}), touch);
        await expect(field).toHaveCount(0);
        await expect(page.getByText('No calendar subscriptions.', {exact: true})).toBeVisible();
        await expect(calendar).toBeFocused();
        await page.reload();
        await expect(field).toHaveCount(0);
      });
    }
  });
}
