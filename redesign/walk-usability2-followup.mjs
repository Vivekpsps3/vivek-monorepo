/**
 * Follow-up usability walk: incomplete Media/mobile plus rechecks.
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'redesign/screenshots');
const LOG_PATH = path.join(ROOT, 'redesign/usability2-followup.json');
const BASE = process.env.USABILITY_BASE_URL || 'http://127.0.0.1:8874';
const USER = 'usability.two';
const PASS = 'synthetic audit passphrase 8874';
const CHROME = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const log = { startedAt: new Date().toISOString(), workflows: [], screenshots: [] };

function startFlow(id, title) {
  const flow = { id, title, status: 'running', steps: [], observations: [], startedAt: Date.now() };
  log.workflows.push(flow);
  console.log('\n===', id, title, '===');
  return flow;
}
function step(flow, action, detail = '') {
  flow.steps.push({ action, detail });
  console.log('  STEP', flow.steps.length, action, detail);
}
function observe(flow, text) {
  flow.observations.push({ text });
  console.log('  OBS', text);
}
function finish(flow, status) {
  flow.status = status;
  flow.stepCount = flow.steps.length;
  flow.elapsedMs = Date.now() - flow.startedAt;
}
async function shot(page, name) {
  const file = `usability2-${name}.png`;
  await page.screenshot({ path: path.join(SHOTS, file), fullPage: false });
  log.screenshots.push(file);
}
async function textOf(page, sel = 'body') {
  try { return (await page.locator(sel).innerText({ timeout: 4000 })).replace(/\s+/g, ' ').trim(); }
  catch { return ''; }
}
async function waitReady(page) {
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(300);
}
async function heading(page) {
  try { return (await page.getByRole('heading', { level: 1 }).first().innerText({ timeout: 4000 })).trim(); }
  catch { return ''; }
}

async function signIn(page, next = '/hub') {
  await page.goto(`${BASE}/auth/login?next=${encodeURIComponent(next)}`);
  await waitReady(page);
  if (page.url().includes('/auth/login')) {
    await page.getByLabel('Username').fill(USER);
    await page.getByLabel('Vault passphrase').fill(PASS);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForTimeout(3500);
  }
}

async function unlockIfNeeded(page) {
  if (page.url().includes('/vault/unlock')) {
    await page.getByLabel('Vault passphrase').fill(PASS);
    await page.getByRole('button', { name: 'Unlock' }).click();
    await page.waitForTimeout(4000);
  }
}

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--disable-dev-shm-usage'],
  });
  const desktop = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    timezoneId: 'America/Los_Angeles',
  });
  const page = await desktop.newPage();
  page.setDefaultTimeout(15000);
  await signIn(page, '/hub');

  // Keyboard Ctrl+K recheck
  {
    const flow = startFlow('keyboard-recheck', 'Ctrl+K, skip link, lock in Finance menu');
    try {
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(800);
      await page.locator('#workspace-content').click({ position: { x: 20, y: 20 } }).catch(() => {});
      await page.keyboard.press('Control+k');
      step(flow, 'Ctrl+K on Hub');
      await page.waitForTimeout(500);
      const dialogs = await page.locator('suite-search-dialog, [role=dialog]').count();
      observe(flow, `after Ctrl+K dialogs=${dialogs} text=${(await textOf(page)).includes('Type at least 2')}`);
      await shot(page, 'search-ctrlk');
      await page.keyboard.press('Escape');
      step(flow, 'Escape');

      await page.keyboard.press('Tab');
      // click skip via focusing document start
      await page.evaluate(() => document.body.focus());
      await page.keyboard.press('Home');
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      const skipVisibleBefore = await page.locator('.skip-link').evaluate(el => {
        const s = getComputedStyle(el);
        return { opacity: s.opacity, clip: s.clip, transform: s.transform, top: el.getBoundingClientRect().top };
      });
      observe(flow, `skip link idle style ${JSON.stringify(skipVisibleBefore)}`);
      await page.keyboard.press('Tab');
      step(flow, 'first Tab after reload');
      const first = await page.evaluate(() => ({
        tag: document.activeElement?.tagName,
        text: (document.activeElement?.innerText || document.activeElement?.className || '').slice(0, 80),
      }));
      observe(flow, `first Tab ${JSON.stringify(first)}`);
      await shot(page, 'keyboard-first-tab');

      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      await unlockIfNeeded(page);
      await page.waitForTimeout(800);
      await page.getByRole('button', { name: USER }).click();
      step(flow, 'open account menu on Finance');
      await page.waitForTimeout(300);
      const menuText = await page.locator('#user-dropdown').innerText();
      observe(flow, `Finance menu: ${menuText.replace(/\s+/g, ' ')}`);
      await shot(page, 'finance-account-menu');
      const lockCount = await page.getByRole('button', { name: 'Lock Finance' }).count();
      observe(flow, `Lock Finance buttons=${lockCount}`);
      await page.keyboard.press('Escape');

      await page.goto(`${BASE}/travel`);
      await waitReady(page);
      await page.getByRole('button', { name: USER }).click();
      step(flow, 'account menu on Travel');
      observe(flow, `Travel menu: ${(await page.locator('#user-dropdown').innerText()).replace(/\s+/g, ' ')}`);
      await page.keyboard.press('Escape');

      // N and ? off Hub
      await page.goto(`${BASE}/media`);
      await waitReady(page);
      await page.keyboard.press('n');
      step(flow, 'N on Media');
      observe(flow, `N on Media quick-add visible=${(await textOf(page)).includes('Plan a trip') && (await page.locator('ui-menu').count())}`);
      await page.keyboard.press('?');
      step(flow, '? on Media');
      observe(flow, `? on Media help=${(await textOf(page)).includes('Keyboard shortcuts')}`);

      // Pixels arrows
      await page.goto(`${BASE}/pixels`);
      await waitReady(page);
      await page.waitForTimeout(600);
      await page.keyboard.press('ArrowRight');
      step(flow, 'Pixels ArrowRight');
      observe(flow, `pixels after arrow url=${page.url()} ${(await textOf(page)).slice(0, 180)}`);
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      finish(flow, 'incomplete');
    }
  }

  // Finance transaction correction + location
  {
    const flow = startFlow('correction', 'Edit transaction, choose trip location, Hub populated');
    try {
      await page.goto(`${BASE}/finance/spending`);
      await waitReady(page);
      await unlockIfNeeded(page);
      await page.waitForTimeout(600);
      observe(flow, `activity: ${(await textOf(page)).slice(0, 400)}`);
      await page.getByRole('button', { name: 'Edit' }).first().click();
      step(flow, 'Edit transaction');
      const dlg = page.getByRole('dialog', { name: /Edit transaction/ });
      await dlg.waitFor({ state: 'visible' });
      observe(flow, `edit dialog: ${(await dlg.innerText()).replace(/\s+/g, ' ').slice(0, 350)}`);
      await dlg.locator('#tx-amount').fill('39.00');
      step(flow, 'correct amount 39');
      await shot(page, 'finance-tx-edit');
      await dlg.getByRole('button', { name: /Save|Update|Save transaction/ }).last().click();
      step(flow, 'save correction');
      await page.waitForTimeout(800);
      observe(flow, `after correction: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'finance-tx-corrected');

      await page.goto(`${BASE}/travel/trips/1`);
      await waitReady(page);
      await page.getByRole('button', { name: 'Choose location' }).click();
      step(flow, 'Choose location');
      await page.waitForTimeout(500);
      observe(flow, `location ui: ${(await textOf(page)).slice(0, 450)}`);
      await shot(page, 'travel-choose-location');
      const search = page.getByLabel(/Search|Place|Location|City/).first();
      if (await search.count()) {
        await search.fill('Kyoto');
        step(flow, 'type Kyoto in location');
        await page.waitForTimeout(800);
        observe(flow, `location results: ${(await textOf(page)).slice(0, 400)}`);
        const hit = page.getByRole('button', { name: /Kyoto/ }).or(page.getByRole('option', { name: /Kyoto/ })).first();
        if (await hit.count()) {
          await hit.click();
          step(flow, 'pick Kyoto result');
          await page.waitForTimeout(600);
        }
      }
      observe(flow, `after location: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'travel-location-set');

      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(1500);
      observe(flow, `hub populated: ${(await textOf(page, 'app-hub')).slice(0, 700)}`);
      await shot(page, 'hub-populated');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'correction-fail');
      finish(flow, 'incomplete');
    }
  }

  // Media
  {
    const flow = startFlow('media', 'Media search, manual add, unsaved progress, save, Now');
    try {
      await page.goto(`${BASE}/media`);
      await waitReady(page);
      step(flow, 'Media Now');
      observe(flow, `now: ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'media-now-empty');

      await page.goto(`${BASE}/media/search`);
      await waitReady(page);
      await page.getByLabel('Title or artist').fill('Dune');
      step(flow, 'type Dune');
      await page.locator('#workspace-content').getByRole('button', { name: 'Search', exact: true }).click();
      step(flow, 'submit Media Search');
      await page.waitForTimeout(7000);
      observe(flow, `search: ${(await textOf(page)).slice(0, 700)}`);
      await shot(page, 'media-search-dune');

      await page.goto(`${BASE}/media/add`);
      await waitReady(page);
      step(flow, 'Add manually');
      await page.getByLabel('Title').fill('Synthetic Dune');
      step(flow, 'title');
      const type = page.locator('#add-kind');
      const options = await type.locator('option').allTextContents();
      observe(flow, `type options=${options.join('|')}`);
      await type.selectOption({ label: 'Book' }).catch(async () => type.selectOption('book'));
      step(flow, 'type Book');
      await shot(page, 'media-add');
      await page.getByRole('button', { name: 'Add to library' }).click();
      step(flow, 'Add to library');
      await page.waitForURL(/\/media\/item\/\d+/, { timeout: 15000 });
      await page.waitForTimeout(500);
      observe(flow, `item ${page.url()} ${(await textOf(page)).slice(0, 500)}`);
      await shot(page, 'media-item');

      const state = page.locator('select[name="status"]');
      const stateOptions = await state.locator('option').allTextContents();
      observe(flow, `state options=${stateOptions.join('|')} value=${await state.inputValue()}`);
      const reading = stateOptions.find(o => /^Reading$/i.test(o.trim())) || stateOptions.find(o => /reading/i.test(o));
      if (reading) await state.selectOption({ label: reading.trim() });
      step(flow, 'change to Reading without save');
      observe(flow, `unsaved=${(await textOf(page)).includes('Unsaved changes')}`);
      await shot(page, 'media-unsaved');

      await page.goto(`${BASE}/media`);
      await waitReady(page);
      step(flow, 'Now without save');
      observe(flow, `Now unsaved: ${(await textOf(page)).slice(0, 350)}`);
      await shot(page, 'media-now-unsaved');

      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(1000);
      observe(flow, `Hub unsaved media: ${(await textOf(page, 'app-hub')).slice(0, 400)}`);

      await page.goBack();
      step(flow, 'browser Back');
      await waitReady(page);
      // goBack from hub goes to media now, not item. Open item again.
      if (!page.url().includes('/media/item/')) {
        await page.goto(`${BASE}/media/library`);
        await waitReady(page);
        observe(flow, `library: ${(await textOf(page)).slice(0, 300)}`);
        await shot(page, 'media-library');
        const item = page.getByRole('link', { name: /Synthetic Dune/ }).first();
        if (await item.count()) {
          await item.click();
          step(flow, 'open Synthetic Dune');
        } else {
          await page.getByText('Synthetic Dune').first().click();
          step(flow, 'click Synthetic Dune text');
        }
        await waitReady(page);
      }
      const state2 = page.locator('select[name="status"]');
      observe(flow, `reopened state=${await state2.inputValue().catch(() => '?')} unsaved=${(await textOf(page)).includes('Unsaved')}`);
      if (reading) await state2.selectOption({ label: reading.trim() }).catch(() => {});
      step(flow, 'set Reading again');
      await page.getByRole('button', { name: 'Save changes' }).click();
      step(flow, 'Save changes');
      await page.waitForTimeout(800);
      observe(flow, `after save: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'media-progress-saved');
      observe(flow, `Undo present=${await page.getByRole('button', { name: 'Undo' }).count()}`);

      await page.goto(`${BASE}/media`);
      await waitReady(page);
      observe(flow, `Now after save: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'media-now-progress');

      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(1200);
      observe(flow, `Hub after media save: ${(await textOf(page, 'app-hub')).slice(0, 600)}`);
      await shot(page, 'hub-with-media');

      // search suite for Synthetic now that media exists
      await page.getByRole('button', { name: 'Search' }).click();
      step(flow, 'suite search');
      await page.locator('suite-search-dialog input').fill('Synthetic');
      await page.waitForTimeout(800);
      observe(flow, `Synthetic search: ${(await textOf(page, 'suite-search-dialog')).slice(0, 400)}`);
      await shot(page, 'search-synthetic-after-media');
      await page.keyboard.press('Escape');

      // visit finance then search Harbor
      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      await unlockIfNeeded(page);
      await page.waitForTimeout(800);
      await page.getByRole('button', { name: 'Search' }).click();
      step(flow, 'search Harbor after Finance visit');
      await page.locator('suite-search-dialog input').fill('Harbor');
      await page.waitForTimeout(800);
      observe(flow, `Harbor after Finance: ${(await textOf(page, 'suite-search-dialog')).slice(0, 400)}`);
      await shot(page, 'search-harbor-after-finance');
      await page.keyboard.press('Escape');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'media-fail-2');
      finish(flow, 'incomplete');
    }
  }

  // Settings calendar create, photos unlock already, Quick add transaction
  {
    const flow = startFlow('settings-quickadd', 'Calendar create, Quick add transaction, trip spend');
    try {
      await page.goto(`${BASE}/settings/calendars`);
      await waitReady(page);
      const create = page.getByRole('button', { name: /Create subscription/ });
      if (await create.count()) {
        await create.click();
        step(flow, 'Create subscription');
        await page.waitForTimeout(800);
        observe(flow, `calendar create: ${(await textOf(page)).slice(0, 450)}`);
        await shot(page, 'settings-calendar-create');
      }

      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.getByRole('button', { name: 'Quick add' }).click();
      step(flow, 'Quick add');
      await page.getByRole('menuitem', { name: 'Add transaction' }).or(page.getByRole('link', { name: 'Add transaction' })).click();
      step(flow, 'Add transaction from Hub');
      await waitReady(page);
      await unlockIfNeeded(page);
      await page.waitForTimeout(800);
      observe(flow, `quick-add tx url=${page.url()} dialogs=${await page.getByRole('dialog').count()} ${(await textOf(page)).slice(0, 250)}`);
      await shot(page, 'hub-quickadd-transaction');
      await page.keyboard.press('Escape');

      await page.goto(`${BASE}/travel/trips/1`);
      await waitReady(page);
      observe(flow, `trip spend/finance: ${(await textOf(page)).slice(0, 550)}`);
      await shot(page, 'travel-trip-finance');

      await page.goto(`${BASE}/finance/have?t=hall`);
      await waitReady(page);
      await unlockIfNeeded(page);
      observe(flow, `accounts hall: ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'finance-hall');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      finish(flow, 'incomplete');
    }
  }

  await desktop.close();

  // Mobile remainder
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    isMobile: true,
    hasTouch: true,
  });
  const phone = await mobile.newPage();
  phone.setDefaultTimeout(15000);
  {
    const flow = startFlow('mobile', 'Phone Media, Town Today, Finance, Settings, one-handed');
    try {
      await signIn(phone, '/hub');
      await phone.waitForTimeout(800);
      await shot(phone, 'mobile-hub');

      await phone.locator('.app-switcher__toggle').click();
      step(phoneFlow(flow), 'open switcher');
      await phone.locator('.app-switcher__picker select').selectOption({ label: 'Media' });
      step(flow, 'Sections in Media');
      await shot(phone, 'mobile-switcher-media');
      const mediaLinks = await phone.locator('.app-switcher__sections a').allTextContents();
      observe(flow, `Media section links=${mediaLinks.join('|')}`);
      // Now is the Media home, not a section
      await phone.locator('.app-switcher__primary').getByRole('link', { name: 'Media', exact: true }).click();
      step(flow, 'Media home from switcher');
      await waitReady(phone);
      await phone.waitForTimeout(500);
      observe(flow, `mobile media: ${(await textOf(phone)).slice(0, 400)}`);
      await shot(phone, 'mobile-media');
      const mediaNavBox = await phone.evaluate(() => {
        const nav = document.querySelector('nav[aria-label], .section-nav, ui-section-nav, .media-nav');
        const links = [...document.querySelectorAll('#workspace-content a')].filter(a =>
          /Now|Movies|Series|Books|Music|Games|Calendar|Search|Add|All items/.test(a.textContent || ''));
        return {
          linkCount: links.length,
          rows: [...new Set(links.map(a => Math.round(a.getBoundingClientRect().top)))],
          labels: links.map(a => a.textContent.trim()),
        };
      });
      observe(flow, `media nav geometry ${JSON.stringify(mediaNavBox)}`);

      await phone.goto(`${BASE}/travel`);
      await waitReady(phone);
      await shot(phone, 'mobile-travel');
      observe(flow, `travel: ${(await textOf(phone)).slice(0, 250)}`);

      await phone.goto(`${BASE}/finance`);
      await waitReady(phone);
      await unlockIfNeeded(phone);
      await phone.waitForTimeout(800);
      await shot(phone, 'mobile-finance');
      const financeNav = await phone.evaluate(() => {
        const links = [...document.querySelectorAll('#workspace-content a, #workspace-content button')].filter(a =>
          /Home|Accounts|Holdings|Activity|Calendar|Bills|Pay|Planning|Imports/.test((a.textContent || '').trim()));
        return {
          rows: [...new Set(links.map(a => Math.round(a.getBoundingClientRect().top)))],
          labels: links.map(a => a.textContent.trim()).slice(0, 20),
        };
      });
      observe(flow, `finance nav ${JSON.stringify(financeNav)}`);

      await phone.goto(`${BASE}/town`);
      await waitReady(phone);
      await phone.waitForTimeout(800);
      await shot(phone, 'mobile-town');
      observe(flow, `town: ${(await textOf(phone)).slice(0, 350)}`);
      const todayBtn = phone.locator('.today-drawer button, button').filter({ hasText: /^Today/ }).first();
      observe(flow, `Today control visible=${await todayBtn.isVisible().catch(() => false)} text=${await todayBtn.innerText().catch(() => '')}`);
      if (await todayBtn.count()) {
        await todayBtn.click();
        step(flow, 'open Today');
        await phone.waitForTimeout(300);
        await shot(phone, 'mobile-town-today');
        observe(flow, `today open: ${(await textOf(phone)).slice(0, 350)}`);
        const check = phone.locator('[data-check]').first();
        if (await check.count()) {
          observe(flow, `check-in reachable in drawer=${await check.isVisible()}`);
        }
      }

      await phone.goto(`${BASE}/settings`);
      await waitReady(phone);
      await shot(phone, 'mobile-settings');
      const header = await phone.locator('.app-switcher__current').innerText().catch(() => '');
      observe(flow, `settings switcher current=${header} body=${(await textOf(phone)).slice(0, 300)}`);

      await phone.goto(`${BASE}/pixels`);
      await waitReady(phone);
      await shot(phone, 'mobile-pixels');

      await phone.goto(`${BASE}/media/search`);
      await waitReady(phone);
      await shot(phone, 'mobile-media-search');

      const boxes = await phone.evaluate(() => {
        const pick = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { y: Math.round(r.y), h: Math.round(r.height), w: Math.round(r.width) };
        };
        return {
          vh: window.innerHeight,
          switcher: pick('.app-switcher__toggle'),
          search: pick('.search-toggle'),
          account: pick('.user-menu-toggle'),
          quickAdd: pick('ui-menu button, .quick-add, [aria-label="Quick add"]'),
        };
      });
      observe(flow, `chrome boxes ${JSON.stringify(boxes)}`);

      // reach Activity from Hub on phone
      await phone.goto(`${BASE}/hub`);
      await waitReady(phone);
      await phone.locator('.app-switcher__toggle').click();
      step(flow, 'switcher');
      await phone.locator('.app-switcher__picker select').selectOption({ label: 'Finance' });
      step(flow, 'Sections in Finance');
      await phone.getByRole('link', { name: 'Activity in Finance' }).click();
      step(flow, 'Activity in Finance');
      await waitReady(phone);
      await unlockIfNeeded(phone);
      observe(flow, `phone activity url=${phone.url()} ${(await textOf(phone)).slice(0, 250)}`);
      await shot(phone, 'mobile-finance-activity');

      await phone.getByRole('button', { name: 'Search' }).click();
      step(flow, 'phone Search');
      await phone.waitForTimeout(300);
      await shot(phone, 'mobile-search');

      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(phone, 'mobile-fail-2');
      finish(flow, 'incomplete');
    }
  }

  await mobile.close();
  await browser.close();
  log.finishedAt = new Date().toISOString();
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
  console.log('Wrote', LOG_PATH);
  console.log(log.workflows.map(w => `${w.id}:${w.status}:${w.stepCount}`).join(', '));
}

function phoneFlow(flow) { return flow; }

run().catch(err => {
  console.error(err);
  log.crash = String(err?.stack || err);
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
  process.exit(1);
});
