import { expect, test } from '../../../tests/e2e/fixtures';
import { formatDateRange } from './dates.mjs';

// Dates are built from the browser-local calendar day (the same localToday
// rule the list uses), so "Day 2 of 4" and "In 43 days" hold in any zone.
function iso(offsetDays) {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

async function createTrip(request, title, start, end) {
  const created = await request.post('/travel/api/trips', {
    data: { title, start_date: start, end_date: end },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  return created.json();
}

async function seed(request) {
  const away = await createTrip(request, 'Away now trip', iso(-1), iso(2));
  const upcoming = await createTrip(request, 'Future trip', iso(43), iso(45));
  expect((await request.post(`/travel/api/trips/${upcoming.id}/transports`, {
    data: {
      mode: 'flight',
      role: 'outbound',
      depart_place: 'Home',
      arrive_place: 'Far',
      cost: '1240',
      currency: 'USD',
      paid: false,
    },
  })).ok()).toBeTruthy();
  expect((await request.post(`/travel/api/trips/${upcoming.id}/budget-lines`, {
    data: { label: 'Museum pass', amount: '80', category: 'activity', currency: 'EUR', paid: false },
  })).ok()).toBeTruthy();
  for (let index = 0; index < 7; index += 1) {
    await createTrip(request, `Past trip ${index + 1}`, iso(-40 - index * 10), iso(-38 - index * 10));
  }
  return { away, upcoming };
}

function card(page, title) {
  return page.locator('a.trip-card').filter({
    has: page.getByRole('heading', { level: 3, name: title, exact: true }),
  });
}

async function expectCleanLayout(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test.beforeEach(async ({ request }) => {
  expect((await request.post('/e2e/reset')).ok()).toBeTruthy();
});

// Appearance is covered by screenshots/axe; list behavior runs once.
test('trips group current, upcoming and past plans with expandable history', async ({ page, request }) => {
  await seed(request);
  await page.goto('/travel');
  const awayCard = card(page, 'Away now trip');
  await expect(awayCard).toContainText('Day 2 of 4');
  await expect(awayCard).toContainText("Open today's plan");

  const future = card(page, 'Future trip');
  await expect(future).toContainText('In 43 days');
  await expect(future).toContainText(formatDateRange(iso(43), iso(45)));
  await expect(future).toContainText('Review the plan');
  const text = (await future.textContent()).replaceAll('\u2060', '');
  // The API sorts currency buckets by code; the card preserves that order.
  expect(text).toContain('€80.00 · $1,240.00');

  const wanted = ['Current journey', 'Upcoming', 'Past'];
  await expect(page.locator('main h2')).toHaveText(wanted);

  const past = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Past', exact: true }),
  });
  await expect(past.locator('a.trip-card')).toHaveCount(4);
  const toggle = past.getByRole('button', { name: 'Show all 7 past trips', exact: true });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(past.locator('a.trip-card')).toHaveCount(7);
  const fewer = past.getByRole('button', { name: 'Show fewer', exact: true });
  await expect(fewer).toHaveAttribute('aria-expanded', 'true');
  await fewer.click();
  await expect(past.locator('a.trip-card')).toHaveCount(4);
  await expect(past.getByRole('button')).toBeFocused();

  const mainText = await page.locator('main').textContent();
  expect(mainText).not.toMatch(/\b\d{4}-\d{2}-\d{2}/);
  await expectCleanLayout(page);
});

test('empty: no header New trip and primary Plan a trip', async ({ page }) => {
  await page.goto('/travel');
  await expect(page.getByRole('link', { name: 'New trip', exact: true })).toHaveCount(0);
  const cta = page.getByRole('link', { name: 'Plan a trip', exact: true });
  await expect(cta).toBeInViewport();
  await expect(page.getByText(/No trips yet.*flight.*calendar booking.*manually/)).toBeVisible();
  const setup = page.getByRole('link', { name: 'Set up PTO' });
  await expect(setup).toBeVisible();
  expect((await setup.boundingBox()).y).toBeGreaterThan((await cta.boundingBox()).y);
  await expect(cta).toHaveClass(/ui-btn--primary/);
  await cta.click();
  await expect(page).toHaveURL(/\/travel\/trips\/new$/);
});

test('history leads on a phone, including after opening a trip beyond the preview', async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (let index = 1; index <= 7; index += 1) {
    await createTrip(request, 'Visit ' + index, iso(-index * 10), iso(-index * 10 + 2));
  }
  await page.goto('/travel');
  await expect(page.getByText('No upcoming trips.')).toBeInViewport();
  await expect(page.getByRole('main').locator('a[href="/travel/trips/new"]')).toHaveCount(1);
  await expect(page.getByRole('link', { name: 'Plan a trip' })).toBeInViewport();
  await expect(card(page, 'Visit 7').getByRole('heading')).toBeInViewport();
  await expect(card(page, 'Visit 6').getByRole('heading')).toBeInViewport();
  await expect(card(page, 'Visit 1')).toHaveCount(0);
  await expect(page.getByText(/No trips yet/)).toHaveCount(0);
  const history = card(page, 'Visit 7');
  const setup = page.getByRole('link', { name: 'Set up PTO' });
  expect((await setup.boundingBox()).y).toBeGreaterThan((await history.boundingBox()).y);
  await page.getByRole('button', { name: 'Show all 7 past trips' }).click();
  const last = card(page, 'Visit 1');
  await last.focus();
  await last.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Visit 1' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /Trips/ }).click();
  await expect(last).toBeFocused();
  await expect(last).toBeInViewport();
  await expect(page.getByRole('button', { name: 'Show fewer' })).toHaveAttribute('aria-expanded', 'true');
});
