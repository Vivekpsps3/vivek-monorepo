import { test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SHOTS = path.join(__dirname, 'screenshots');
const BASE = process.env.VISUAL_BASE_URL || 'http://127.0.0.1:8873';
const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 390, height: 844 },
} as const;

async function settle(page: Page) {
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(700);
}

test('recapture trip detail, auth, remaining interactions', async ({ browser }) => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const context = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const page = await context.newPage();
  await page.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await page.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  await page.goto('/hub');
  for (const body of [
    { kind: 'book', title: 'Dune', creator: 'Frank Herbert', year: 1965, status: 'in_progress' },
    { kind: 'tv', title: 'Synthetic Pier Series', creator: 'B. Showrunner', year: 2021, status: 'in_progress' },
  ]) {
    await page.request.post(`${BASE}/media/api/library`, { data: body }).catch(() => {});
  }

  const home = await page.request.get(`${BASE}/travel/api/home`);
  const payload = home.ok() ? await home.json() : {};
  const trips = payload.trips || payload.items || payload.past || payload.upcoming || [];
  const first = Array.isArray(trips) ? trips[0] : null;
  let tripId = first?.id;
  if (!tripId) {
    await page.setViewportSize(VIEWPORTS.desktop);
    await page.goto('/travel');
    await settle(page);
    const open = page.getByRole('link', { name: /Open this trip/i }).first();
    if (await open.count()) {
      await open.click();
      await settle(page);
      const match = page.url().match(/\/travel\/trips\/(\d+)/);
      tripId = match?.[1];
    }
  }
  if (tripId) {
    for (const viewport of ['desktop', 'mobile'] as const) {
      await page.setViewportSize(VIEWPORTS[viewport]);
      await page.goto(`/travel/trips/${tripId}`);
      await settle(page);
      await page.screenshot({ path: path.join(SHOTS, `visual2-travel-trip-detail-${viewport}.png`) });
    }
    await page.setViewportSize(VIEWPORTS.desktop);
    await page.goto(`/travel/trips/${tripId}`);
    await settle(page);
    const add = page.getByRole('button', { name: /^Add$/i }).first();
    if (await add.count()) {
      await add.click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: path.join(SHOTS, 'visual2-travel-trip-add-desktop.png') });
      await page.keyboard.press('Escape');
    }
  }

  await page.context().clearCookies();
  for (const viewport of ['desktop', 'mobile'] as const) {
    await page.setViewportSize(VIEWPORTS[viewport]);
    await page.goto('/auth/login');
    await page.getByRole('heading', { name: 'Sign in' }).waitFor({ timeout: 10_000 });
    await settle(page);
    await page.screenshot({ path: path.join(SHOTS, `visual2-auth-login-${viewport}.png`) });
  }

  await context.close();

  const signed = await browser.newContext({ baseURL: BASE, timezoneId: 'America/Los_Angeles' });
  const hub = await signed.newPage();
  await hub.addInitScript(() => localStorage.setItem('suite-theme', 'light'));
  await hub.request.post(`${BASE}/e2e/reset?seed=town-rich`);
  await hub.setViewportSize(VIEWPORTS.desktop);
  await hub.goto('/hub');
  await settle(hub);
  const help = hub.getByRole('button', { name: '?' }).or(hub.getByRole('button', { name: /help|shortcuts/i })).first();
  if (await help.count()) {
    await help.click();
    await hub.waitForTimeout(400);
    await hub.screenshot({ path: path.join(SHOTS, 'visual2-hub-help-desktop.png') });
    await hub.keyboard.press('Escape');
  }

  await hub.goto('/travel/trips/new');
  await settle(hub);
  const manual = hub.getByRole('button', { name: 'Manual', exact: true });
  if (await manual.count()) {
    await manual.click();
    await hub.waitForTimeout(400);
    await hub.screenshot({ path: path.join(SHOTS, 'visual2-travel-new-trip-manual-desktop.png') });
  }

  await hub.goto('/media');
  await settle(hub);
  const card = hub.getByRole('link', { name: /Dune/i }).first();
  if (await card.count()) {
    await card.hover();
    await hub.screenshot({ path: path.join(SHOTS, 'visual2-media-now-hover-desktop.png') });
  }

  await hub.goto('/town');
  await settle(hub);
  const check = hub.locator('button').filter({ hasText: /^✓$|check/i }).first();
  const todayBtn = hub.getByRole('button').filter({ has: hub.locator('svg') }).first();
  const unchecked = hub.locator('.habit, [class*="habit"]').locator('button').first();
  if (await unchecked.count()) {
    await unchecked.click().catch(() => {});
    await hub.waitForTimeout(500);
    await hub.screenshot({ path: path.join(SHOTS, 'visual2-town-habit-toast-desktop.png') });
  } else if (await check.count()) {
    await check.click().catch(() => {});
    await hub.waitForTimeout(500);
    await hub.screenshot({ path: path.join(SHOTS, 'visual2-town-habit-toast-desktop.png') });
  } else if (await todayBtn.count()) {
    await hub.screenshot({ path: path.join(SHOTS, 'visual2-town-habit-toast-desktop.png') });
  }

  await hub.setViewportSize(VIEWPORTS.mobile);
  await hub.goto('/settings');
  await settle(hub);
  await hub.screenshot({ path: path.join(SHOTS, 'visual2-settings-mobile-nav.png') });

  await signed.close();
});
