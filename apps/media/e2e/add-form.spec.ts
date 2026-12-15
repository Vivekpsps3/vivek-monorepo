import { expect, test } from '../../../tests/e2e/fixtures';
import { expectSectionHeading, resetMedia } from './media-test';

test.beforeEach(async ({ request }) => resetMedia(request));

// Responsive layout, themes and contrast belong to bundle-m's accessibility
// matrix. Exercise the form's validation and recovery once here.
test('manual add validates locally, keeps the draft, and saves after correction', async ({ page }) => {
  let posts = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/media/api/library') posts++;
  });
  await page.goto('/media/add');
  await expectSectionHeading(page, 'Add manually');
  const title = page.getByRole('textbox', { name: 'Title', exact: true });
  const submit = page.getByRole('button', { name: 'Add to library' });
  await expect(submit).toBeEnabled();
  const type = page.getByRole('combobox', { name: 'Type', exact: true });
  await expect(type).toHaveValue('movie');
  for (const control of [title, type]) {
    await expect(control).toHaveAttribute('aria-required', 'true');
    await expect(page.locator('ui-field').filter({ has: control }).getByText('(required)', { exact: true })).toBeVisible();
  }

  await test.step('empty title is accessible and makes no request', async () => {
    await submit.click();
    await expect(page.getByText('Enter a title.')).toBeVisible();
    await expect(title).toBeFocused();
    await expect(title).toHaveAttribute('aria-invalid', 'true');
    await expect(title).toHaveAccessibleDescription('Enter a title.');
    expect(posts).toBe(0);
    await title.fill('A valid synthetic title');
    await expect(page.getByText('Enter a title.')).toHaveCount(0);
  });

  await test.step('invalid year preserves the title and focuses its error', async () => {
    await page.getByText('Optional details', { exact: true }).click();
    const year = page.getByLabel('Release year');
    await year.fill('99');
    await submit.click();
    await expect(page.getByText('Enter a year between 1000 and 3000.')).toBeVisible();
    await expect(page.locator('details', { hasText: 'Optional details' })).toHaveAttribute('open', '');
    await expect(year).toBeFocused();
    await expect(year).toHaveAccessibleDescription('Enter a year between 1000 and 3000.');
    await expect(title).toHaveValue('A valid synthetic title');
    await expect(page).toHaveURL(/\/media\/add$/);
    expect(posts).toBe(0);
    await year.fill('2026');
    await expect(page.getByText('Enter a year between 1000 and 3000.')).toHaveCount(0);
    await expect(year).not.toHaveAttribute('aria-invalid', 'true');
  });

  await submit.click();
  await expect(page).toHaveURL(/\/media\/item\/\d+$/);
  await expect(page.getByRole('heading', { name: 'A valid synthetic title', exact: true })).toBeVisible();
  expect(posts).toBe(1);
});

test('a failed save keeps the draft and can be retried', async ({ page }) => {
  let posts = 0;
  let fail = true;
  await page.route('**/media/api/library', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    posts++;
    if (fail) {
      fail = false;
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Save failed' }),
      });
    }
    return route.continue();
  });
  await page.goto('/media/add');
  await expectSectionHeading(page, 'Add manually');
  const title = page.getByRole('textbox', { name: 'Title', exact: true });
  await title.fill('A draft that survives');
  await page.getByText('Optional details', { exact: true }).click();
  const year = page.getByLabel('Release year');
  const note = page.getByLabel('Note');
  await year.fill('2024');
  await note.fill('Still here');
  await page.getByRole('button', { name: 'Add to library' }).click();
  await expect(page.locator('.local-error')).toHaveText('Save failed');
  await expect(title).toHaveValue('A draft that survives');
  await expect(year).toHaveValue('2024');
  await expect(note).toHaveValue('Still here');
  await expect(page).toHaveURL(/\/media\/add$/);
  expect(posts).toBe(1);
  await page.getByRole('button', { name: 'Add to library' }).click();
  await expect(page).toHaveURL(/\/media\/item\/\d+$/);
  await expect(page.getByRole('heading', { name: 'A draft that survives', exact: true })).toBeVisible();
  expect(posts).toBe(2);
});

test('a bad manual type needs correction and only concrete types can be saved', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/media/api/library') {
      writes.push(request.postDataJSON().kind);
    }
  });
  await page.goto('/media/add?kind=unknown&q=Original&title=Harbor');
  const type = page.getByRole('combobox', { name: 'Type', exact: true });
  const title = page.getByRole('textbox', { name: 'Title', exact: true });
  await expect(type).toHaveValue('');
  await expect(type.getByRole('option', { name: 'Choose a type' })).toBeDisabled();
  const kinds = ['movie', 'tv', 'book', 'game', 'artist', 'album', 'track'];
  expect(await type.locator('option:enabled').evaluateAll(options =>
    options.map(option => (option as HTMLOptionElement).value))).toEqual(kinds);
  await page.getByRole('button', { name: 'Add to library' }).click();
  await expect(type).toBeFocused();
  await expect(type).toHaveAccessibleDescription('Choose a type.');
  await expect(title).toHaveValue('Harbor');
  expect(writes).toEqual([]);

  await title.fill('New Harbor');
  for (const kind of kinds) {
    await type.selectOption(kind);
    await expect(page).toHaveURL(new RegExp('[?&]kind=' + kind + '(&|$)'));
    await expect(type).toHaveValue(kind);
    await expect(type).not.toHaveAttribute('aria-invalid', 'true');
    await expect(title).toHaveValue('New Harbor');
  }
  await page.getByRole('button', { name: 'Add to library' }).click();
  await expect(page).toHaveURL(/\/media\/item\/\d+$/);
  expect(writes).toEqual(['track']);
});

test('a direct Add link can use the incoming search text when no separate title was supplied', async ({ page }) => {
  await page.goto('/media/add?kind=book&q=Moonrise');
  await expect(page.getByRole('textbox', { name: 'Title', exact: true })).toHaveValue('Moonrise');
  await expect(page.getByRole('combobox', { name: 'Type', exact: true })).toHaveValue('book');
});
