/**
 * Usability walk for discovery phase 2. Synthetic data only.
 * Writes redesign/usability2-walk.json and redesign/screenshots/usability2-*.png
 */
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'redesign/screenshots');
const LOG_PATH = path.join(ROOT, 'redesign/usability2-walk.json');
const BASE = process.env.USABILITY_BASE_URL || 'http://127.0.0.1:8874';
const USER = 'usability.two';
const DISPLAY = 'Usability Two';
const PASS = 'synthetic audit passphrase 8874';
const CHROME = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
  || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

fs.mkdirSync(SHOTS, { recursive: true });

const log = {
  startedAt: new Date().toISOString(),
  base: BASE,
  workflows: [],
  notes: [],
  incomplete: [],
  screenshots: [],
};

function note(text, extra = {}) {
  log.notes.push({ t: new Date().toISOString(), text, ...extra });
  console.log('NOTE', text);
}

function startFlow(id, title) {
  const flow = { id, title, status: 'running', steps: [], observations: [], startedAt: Date.now() };
  log.workflows.push(flow);
  console.log('\n===', id, title, '===');
  return flow;
}

function step(flow, action, detail = '') {
  flow.steps.push({ action, detail, at: Date.now() - flow.startedAt });
  console.log('  STEP', flow.steps.length, action, detail);
}

function observe(flow, text, extra = {}) {
  flow.observations.push({ text, ...extra });
  console.log('  OBS', text);
}

function finish(flow, status) {
  flow.status = status;
  flow.elapsedMs = Date.now() - flow.startedAt;
  flow.stepCount = flow.steps.length;
  if (status !== 'completed') log.incomplete.push({ id: flow.id, status, last: flow.steps.at(-1) });
}

async function shot(page, name) {
  const file = `usability2-${name}.png`;
  const dest = path.join(SHOTS, file);
  await page.screenshot({ path: dest, fullPage: false });
  log.screenshots.push(file);
  return file;
}

async function textOf(page, sel = 'body') {
  try {
    return (await page.locator(sel).innerText({ timeout: 4000 })).replace(/\s+/g, ' ').trim();
  } catch {
    return '';
  }
}

async function waitReady(page) {
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(250);
}

async function clickNamed(page, role, name, opts = {}) {
  const loc = page.getByRole(role, { name, exact: opts.exact ?? false }).first();
  await loc.waitFor({ state: 'visible', timeout: opts.timeout ?? 15000 });
  await loc.click();
}

async function fillLabel(page, label, value) {
  const field = page.getByLabel(label, { exact: false }).first();
  await field.waitFor({ state: 'visible', timeout: 10000 });
  await field.fill(String(value));
}

async function heading(page) {
  try {
    return (await page.getByRole('heading', { level: 1 }).first().innerText({ timeout: 5000 })).trim();
  } catch {
    return '';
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
    locale: 'en-US',
  });
  const page = await desktop.newPage();
  page.setDefaultTimeout(15000);

  // ---------- Public ----------
  {
    const flow = startFlow('public', 'Public site navigation');
    try {
      await page.goto(`${BASE}/`);
      await waitReady(page);
      step(flow, 'open /');
      observe(flow, `title=${await page.title()} h1=${await heading(page)}`);
      await shot(page, 'public-home');
      for (const [label, pathName] of [['Work', '/work'], ['About', '/about'], ['Demo', '/secrets']]) {
        const link = page.getByRole('link', { name: label, exact: true }).first();
        if (await link.count()) {
          await link.click();
          step(flow, `nav ${label}`);
        } else {
          await page.goto(`${BASE}${pathName}`);
          step(flow, `goto ${pathName}`);
        }
        await waitReady(page);
        observe(flow, `${pathName} h1=${await heading(page)} url=${page.url()}`);
      }
      await shot(page, 'public-secrets');
      const workspace = page.getByRole('link', { name: /Workspace/i }).first();
      if (await workspace.count()) {
        await workspace.click();
        step(flow, 'Workspace');
        await waitReady(page);
        observe(flow, `after Workspace url=${page.url()} h1=${await heading(page)}`);
      }
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'public-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- First account ----------
  {
    const flow = startFlow('first-account', 'First account and Hub arrival');
    try {
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      step(flow, 'open /hub signed out');
      observe(flow, `url=${page.url()} h1=${await heading(page)} title=${await page.title()}`);
      await shot(page, 'first-account');

      await page.getByRole('button', { name: /Create admin account|Sign in/ }).click();
      step(flow, 'empty submit');
      await page.waitForTimeout(300);
      const focused = await page.evaluate(() => document.activeElement?.getAttribute('aria-label')
        || document.activeElement?.id
        || document.activeElement?.tagName);
      observe(flow, `empty submit focus=${focused} body=${(await textOf(page)).slice(0, 280)}`);

      await fillLabel(page, 'Username', USER);
      step(flow, 'fill username');
      if (await page.getByLabel('Display name').count()) {
        await fillLabel(page, 'Display name', DISPLAY);
        step(flow, 'fill display name');
      }
      await fillLabel(page, 'Vault passphrase', PASS);
      step(flow, 'fill passphrase');
      await shot(page, 'first-account-filled');
      await page.getByRole('button', { name: /Create admin account|Sign in/ }).click();
      step(flow, 'submit create');
      await page.waitForURL(/\/hub/, { timeout: 30000 });
      observe(flow, `landed ${page.url()} h1=${await heading(page)}`);
      await shot(page, 'hub-first-paint');
      const firstPaint = await textOf(page, 'app-hub');
      observe(flow, `hub first paint: ${firstPaint.slice(0, 500)}`);
      await page.waitForTimeout(2500);
      const settled = await textOf(page, 'app-hub');
      observe(flow, `hub settled: ${settled.slice(0, 700)}`);
      await shot(page, 'hub-empty');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'first-account-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Keyboard on Hub ----------
  {
    const flow = startFlow('keyboard-hub', 'Keyboard shortcuts and focus on Hub');
    try {
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(800);
      await page.keyboard.press('Tab');
      step(flow, 'Tab');
      const firstTab = await page.evaluate(() => {
        const el = document.activeElement;
        return { tag: el?.tagName, text: (el?.innerText || el?.getAttribute('aria-label') || '').slice(0, 80), className: el?.className };
      });
      observe(flow, `first Tab: ${JSON.stringify(firstTab)}`);
      await page.keyboard.press('Tab');
      step(flow, 'Tab again');
      const secondTab = await page.evaluate(() => {
        const el = document.activeElement;
        return { tag: el?.tagName, text: (el?.innerText || el?.getAttribute('aria-label') || '').slice(0, 80) };
      });
      observe(flow, `second Tab: ${JSON.stringify(secondTab)}`);

      await page.locator('body').click({ position: { x: 10, y: 10 } }).catch(() => {});
      await page.keyboard.press('n');
      step(flow, 'press N');
      await page.waitForTimeout(400);
      const quick = await textOf(page);
      observe(flow, `after N contains Quick add items: ${/Plan a trip/.test(quick)} ${/Add media/.test(quick)}`);
      await shot(page, 'hub-quick-add');
      await page.keyboard.press('Escape');
      step(flow, 'Escape quick add');

      await page.keyboard.press('?');
      step(flow, 'press ?');
      await page.waitForTimeout(300);
      observe(flow, `help dialog: ${(await textOf(page)).includes('Keyboard shortcuts')}`);
      await shot(page, 'keyboard-help');
      await page.keyboard.press('Escape');
      step(flow, 'Escape help');

      await page.keyboard.press('Control+k');
      step(flow, 'Ctrl+K');
      await page.waitForTimeout(400);
      observe(flow, `search open: ${(await textOf(page)).includes('Type at least 2') || (await page.getByRole('dialog').count()) > 0}`);
      await shot(page, 'search-empty');
      await page.keyboard.press('Escape');
      step(flow, 'Escape search');

      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      await page.waitForTimeout(600);
      await page.keyboard.press('n');
      step(flow, 'press N on Finance');
      await page.waitForTimeout(300);
      observe(flow, `N on Finance opened Quick add? ${(await textOf(page)).includes('Plan a trip') && (await page.getByRole('menu').count()) > 0}`);
      await page.keyboard.press('?');
      step(flow, 'press ? on Finance');
      await page.waitForTimeout(300);
      observe(flow, `? on Finance opened help? ${(await textOf(page)).includes('Keyboard shortcuts')}`);
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      finish(flow, 'incomplete');
    }
  }

  // ---------- Finance ----------
  {
    const flow = startFlow('finance-ledger', 'Finance unlock, add balance, add and edit transaction');
    try {
      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      await page.waitForTimeout(1200);
      observe(flow, `finance url=${page.url()} h1=${await heading(page)} text=${(await textOf(page)).slice(0, 450)}`);
      await shot(page, 'finance-home-empty');
      const unlocked = !page.url().includes('/vault/');
      observe(flow, `opened already unlocked=${unlocked}`);

      const addBalance = page.getByRole('link', { name: 'Add a balance' }).first();
      if (await addBalance.count()) {
        await addBalance.click();
        step(flow, 'Add a balance');
      } else {
        await page.goto(`${BASE}/finance/have`);
        step(flow, 'goto Accounts');
      }
      await waitReady(page);
      await page.waitForTimeout(500);
      observe(flow, `accounts h1=${await heading(page)}`);
      await page.getByRole('button', { name: 'Add asset', exact: true }).first().click();
      step(flow, 'Add asset');
      const asset = page.getByRole('dialog', { name: /Add asset/i });
      await asset.waitFor({ state: 'visible' });
      await asset.getByLabel('Name').fill('Harbor Checking');
      step(flow, 'name Harbor Checking');
      await asset.getByLabel('Value').fill('1500');
      step(flow, 'value 1500');
      await shot(page, 'finance-add-asset');
      await asset.getByRole('button', { name: /Save asset/i }).click();
      step(flow, 'Save asset');
      await page.waitForTimeout(800);
      observe(flow, `after asset: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'finance-have');

      // correction: edit value
      const edit = page.getByRole('button', { name: 'Edit' }).first();
      if (await edit.count()) {
        await edit.click();
        step(flow, 'Edit asset');
        const editDlg = page.getByRole('dialog', { name: /Edit asset/i });
        await editDlg.waitFor({ state: 'visible' });
        await editDlg.getByLabel('Value').fill('1625');
        step(flow, 'correct value to 1625');
        await editDlg.getByRole('button', { name: /Save asset/i }).click();
        step(flow, 'Save corrected asset');
        await page.waitForTimeout(700);
        observe(flow, `after correction: ${(await textOf(page)).includes('1,625') || (await textOf(page)).includes('1625')}`);
        await shot(page, 'finance-asset-corrected');
      } else {
        observe(flow, 'Edit button not found on accounts');
      }

      await page.goto(`${BASE}/finance/spending`);
      await waitReady(page);
      step(flow, 'open Activity');
      await page.waitForTimeout(500);
      observe(flow, `activity empty: ${(await textOf(page)).slice(0, 350)}`);
      await page.getByRole('button', { name: 'Add transaction', exact: true }).first().click();
      step(flow, 'Add transaction');
      const tx = page.getByRole('dialog', { name: 'Add transaction' });
      await tx.waitFor({ state: 'visible' });
      await tx.locator('#tx-date').fill('2026-12-20');
      step(flow, 'date');
      await tx.locator('#tx-category').fill('Groceries');
      step(flow, 'category');
      await tx.locator('#tx-amount').fill('42.50');
      step(flow, 'amount');
      await tx.locator('#tx-desc').fill('Synthetic Market');
      step(flow, 'description');
      await shot(page, 'finance-add-tx');
      await tx.getByRole('button', { name: /Add transaction|Save/ }).last().click();
      step(flow, 'save transaction');
      await page.waitForTimeout(900);
      observe(flow, `activity after save: ${(await textOf(page)).slice(0, 450)}`);
      await shot(page, 'finance-activity');

      // edit transaction if a row action exists
      const txEdit = page.getByRole('button', { name: /Edit/ }).first();
      if (await txEdit.count()) {
        await txEdit.click();
        step(flow, 'Edit transaction');
        const editTx = page.getByRole('dialog', { name: /Edit transaction/ });
        if (await editTx.count()) {
          await editTx.locator('#tx-amount').fill('39.00');
          step(flow, 'correct amount to 39');
          await editTx.getByRole('button', { name: /Save|Update/ }).last().click();
          step(flow, 'save corrected transaction');
          await page.waitForTimeout(700);
          observe(flow, `after tx correction: ${(await textOf(page)).slice(0, 350)}`);
          await shot(page, 'finance-tx-corrected');
        }
      } else {
        observe(flow, 'no Edit button on activity rows; trying row click');
        const row = page.getByText('Synthetic Market').first();
        if (await row.count()) {
          await row.click();
          step(flow, 'click transaction row');
          await page.waitForTimeout(400);
          observe(flow, `after row click dialogs=${await page.getByRole('dialog').count()} text=${(await textOf(page)).slice(0, 250)}`);
        }
      }

      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      await page.waitForTimeout(800);
      observe(flow, `home after ledger: ${(await textOf(page)).slice(0, 500)}`);
      await shot(page, 'finance-home-populated');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'finance-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Travel ----------
  {
    const flow = startFlow('travel-trip-pto', 'Plan a trip and set up PTO');
    try {
      await page.goto(`${BASE}/travel`);
      await waitReady(page);
      step(flow, 'open Travel');
      observe(flow, `travel empty: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'travel-empty');
      await page.getByRole('link', { name: 'Plan a trip' }).first().click();
      step(flow, 'Plan a trip');
      await waitReady(page);
      await page.waitForTimeout(400);
      observe(flow, `new trip before mode: ${(await textOf(page)).slice(0, 450)}`);
      await shot(page, 'travel-new-no-mode');
      const manual = page.getByRole('radio', { name: 'Manual' }).or(page.getByRole('button', { name: 'Manual' })).or(page.getByText('Manual', { exact: true }));
      await page.getByText('Manual', { exact: true }).first().click();
      step(flow, 'choose Manual');
      await page.waitForTimeout(300);
      await fillLabel(page, 'Departure date', '2026-12-28');
      step(flow, 'departure');
      await fillLabel(page, 'Return date', '2026-12-31');
      step(flow, 'return');
      await fillLabel(page, 'Destination city', 'Kyoto');
      step(flow, 'city Kyoto');
      await shot(page, 'travel-manual-form');
      await page.getByRole('button', { name: 'Save trip' }).click();
      step(flow, 'Save trip');
      await page.waitForURL(/\/travel\/trips\/\d+/, { timeout: 15000 });
      await page.waitForTimeout(600);
      observe(flow, `trip page ${page.url()} ${(await textOf(page)).slice(0, 550)}`);
      await shot(page, 'travel-trip');

      const ptoLink = page.getByRole('link', { name: /Set up PTO|PTO/ }).first();
      if (await ptoLink.count()) {
        await ptoLink.click();
        step(flow, 'open PTO from trip or nav');
      } else {
        await page.goto(`${BASE}/travel/pto`);
        step(flow, 'goto PTO');
      }
      await waitReady(page);
      await page.waitForTimeout(500);
      observe(flow, `pto page: ${(await textOf(page)).slice(0, 600)}`);
      await shot(page, 'travel-pto');

      // incomplete save first
      const hours = page.getByLabel('Hours you earn');
      if (await hours.count()) {
        await hours.fill('4');
        step(flow, 'fill only Hours you earn');
        const savePolicy = page.getByRole('button', { name: /Save/ }).first();
        if (await savePolicy.count()) {
          await savePolicy.click();
          step(flow, 'save incomplete PTO');
          await page.waitForTimeout(400);
          observe(flow, `incomplete PTO errors: ${(await textOf(page)).slice(0, 500)}`);
          await shot(page, 'travel-pto-incomplete');
        }
        await page.getByLabel('Starting balance (hours)').fill('80');
        step(flow, 'starting balance 80');
        const asof = page.getByLabel('Balance as of');
        if (await asof.count()) {
          const current = await asof.inputValue();
          if (!current) await asof.fill('2026-12-25');
          step(flow, 'balance as of');
        }
        const radios = page.locator('input[type=radio]');
        const radioCount = await radios.count();
        observe(flow, `PTO radios=${radioCount}`);
        if (radioCount) {
          await radios.nth(0).check({ force: true }).catch(() => radios.nth(0).click({ force: true }));
          step(flow, 'pick first cadence radio');
        }
        if (radioCount > 3) {
          await radios.nth(3).check({ force: true }).catch(() => {});
          step(flow, 'pick credit timing radio');
        }
        await shot(page, 'travel-pto-filled');
        await page.getByRole('button', { name: /Save/ }).first().click();
        step(flow, 'save PTO policy');
        await page.waitForTimeout(800);
        observe(flow, `after PTO save: ${(await textOf(page)).slice(0, 550)}`);
        await shot(page, 'travel-pto-saved');
      } else {
        observe(flow, 'PTO form labels not found');
      }

      await page.goto(`${BASE}/travel/trips/1`);
      await waitReady(page);
      observe(flow, `trip after PTO: ${(await textOf(page)).slice(0, 500)}`);
      await shot(page, 'travel-trip-after-pto');

      // location hunt
      const chooseLoc = page.getByRole('button', { name: /Choose location|location/i }).first();
      observe(flow, `choose location control visible=${await chooseLoc.count()}`);
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'travel-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Media ----------
  {
    const flow = startFlow('media-add-search-progress', 'Media add, search, progress, unsaved state');
    try {
      await page.goto(`${BASE}/media`);
      await waitReady(page);
      step(flow, 'open Media Now');
      observe(flow, `now empty: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'media-now-empty');
      const startLib = page.getByRole('link', { name: 'Start your library' });
      if (await startLib.count()) {
        observe(flow, `Start your library href=${await startLib.getAttribute('href')}`);
      }

      await page.goto(`${BASE}/media/search`);
      await waitReady(page);
      step(flow, 'open Media Search');
      await fillLabel(page, 'Title or artist', 'Dune');
      step(flow, 'type Dune');
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      step(flow, 'submit Media search');
      await page.waitForTimeout(6000);
      observe(flow, `search settled: ${(await textOf(page)).slice(0, 600)}`);
      await shot(page, 'media-search-dune');

      await page.goto(`${BASE}/media/add`);
      await waitReady(page);
      step(flow, 'open Add manually');
      observe(flow, `add form: ${(await textOf(page)).slice(0, 350)}`);
      await fillLabel(page, 'Title', 'Synthetic Dune');
      step(flow, 'title');
      await page.getByLabel('Type').selectOption({ label: 'Book' }).catch(async () => {
        await page.locator('#add-kind').selectOption('book');
      });
      step(flow, 'type Book');
      await shot(page, 'media-add');
      await page.getByRole('button', { name: 'Add to library' }).click();
      step(flow, 'Add to library');
      await page.waitForURL(/\/media\/item\/\d+/, { timeout: 15000 });
      await page.waitForTimeout(500);
      observe(flow, `item ${page.url()} ${(await textOf(page)).slice(0, 450)}`);
      await shot(page, 'media-item');

      const state = page.locator('select[name="status"]');
      if (await state.count()) {
        const before = await state.inputValue();
        observe(flow, `initial state=${before}`);
        await state.selectOption({ label: 'Reading' }).catch(async () => {
          const options = await state.locator('option').allTextContents();
          observe(flow, `state options=${options.join('|')}`);
          const reading = options.find(o => /read/i.test(o) && !/want/i.test(o));
          if (reading) await state.selectOption({ label: reading });
        });
        step(flow, 'change state to Reading without save');
        observe(flow, `unsaved marker=${(await textOf(page)).includes('Unsaved changes')}`);
        await shot(page, 'media-unsaved');
        await page.goto(`${BASE}/media`);
        await waitReady(page);
        step(flow, 'Now without saving');
        observe(flow, `Now after unsaved Reading: ${(await textOf(page)).slice(0, 350)}`);
        await shot(page, 'media-now-unsaved');
        await page.goBack();
        step(flow, 'browser Back to item');
        await waitReady(page);
        observe(flow, `after back url=${page.url()} unsaved=${(await textOf(page)).includes('Unsaved')} state=${await page.locator('select[name="status"]').inputValue().catch(() => '?')}`);
        await page.getByRole('button', { name: 'Save changes' }).click();
        step(flow, 'Save changes');
        await page.waitForTimeout(700);
        observe(flow, `after save: ${(await textOf(page)).slice(0, 400)}`);
        await shot(page, 'media-progress-saved');
        const undo = page.getByRole('button', { name: 'Undo' });
        if (await undo.count()) {
          observe(flow, 'Undo offered after save');
        }
      }

      await page.goto(`${BASE}/media`);
      await waitReady(page);
      observe(flow, `Now after save: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'media-now-progress');

      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(1200);
      observe(flow, `hub after media/travel/finance: ${(await textOf(page, 'app-hub')).slice(0, 700)}`);
      await shot(page, 'hub-populated');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'media-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Town ----------
  {
    const flow = startFlow('town-habits-rooms', 'Town founding, habit check-in, rooms');
    try {
      await page.goto(`${BASE}/town`);
      await waitReady(page);
      await page.waitForTimeout(800);
      step(flow, 'open Town');
      observe(flow, `town: ${(await textOf(page)).slice(0, 500)}`);
      await shot(page, 'town-empty');
      const first = page.getByRole('button', { name: 'Choose a first habit' });
      if (await first.count()) {
        await first.click();
        step(flow, 'Choose a first habit');
      } else {
        await page.getByRole('button', { name: '+ New habit' }).first().click();
        step(flow, '+ New habit');
      }
      await page.locator('#habit-name').fill('Read synthetic pages');
      step(flow, 'habit name');
      await shot(page, 'town-habit-dialog');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      step(flow, 'Save habit');
      await page.waitForTimeout(800);
      observe(flow, `after habit: ${(await textOf(page)).slice(0, 450)}`);
      await shot(page, 'town-habit');

      const check = page.locator('[data-check]').first();
      if (await check.count()) {
        await check.click();
        step(flow, 'check in habit');
        await page.waitForTimeout(700);
        observe(flow, `after check-in: ${(await textOf(page)).slice(0, 400)}`);
        await shot(page, 'town-checked-in');
        await check.click();
        step(flow, 'undo check-in by toggling');
        await page.waitForTimeout(500);
        observe(flow, `after toggle undo: ${(await textOf(page)).slice(0, 350)}`);
        await check.click();
        step(flow, 're-check habit');
        await page.waitForTimeout(500);
      }

      const rooms = [
        ['/town/hall', 'hall'],
        ['/town/library', 'library'],
        ['/town/home/living', 'home'],
        ['/town/quests', 'quests'],
        ['/town/clinic', 'clinic'],
        ['/town/gym', 'gym'],
        ['/town/review', 'review'],
        ['/town/workshop', 'workshop'],
        ['/town/memory', 'memory'],
        ['/town/rhythm', 'rhythm'],
      ];
      for (const [url, slug] of rooms) {
        await page.goto(`${BASE}${url}`);
        await waitReady(page);
        await page.waitForTimeout(400);
        step(flow, `open ${url}`);
        observe(flow, `${slug} h1=${await heading(page)} ${(await textOf(page)).slice(0, 220)}`);
        await shot(page, `town-${slug}`);
      }
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'town-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Pixels ----------
  {
    const flow = startFlow('pixels', 'Pixels Year, Day, Life, Photos, birthday return');
    try {
      await page.goto(`${BASE}/pixels`);
      await waitReady(page);
      await page.waitForTimeout(800);
      step(flow, 'open Pixels Year');
      observe(flow, `year: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'pixels-year');

      await page.goto(`${BASE}/pixels/day?date=2026-12-25`);
      await waitReady(page);
      step(flow, 'open Day directly');
      observe(flow, `day: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'pixels-day');

      await page.goto(`${BASE}/pixels/life`);
      await waitReady(page);
      step(flow, 'open Life without birthday');
      observe(flow, `life empty: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'pixels-life-empty');
      const addBday = page.getByRole('link', { name: /Add your birthday|Fix in Settings/ }).first();
      if (await addBday.count()) {
        await addBday.click();
        step(flow, 'Add your birthday');
      } else {
        await page.getByRole('link', { name: 'Birthday' }).click();
        step(flow, 'Birthday tab');
      }
      await waitReady(page);
      observe(flow, `birthday settings url=${page.url()} ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'settings-birthday');
      await page.locator('#birthday-input').fill('1990-05-04');
      step(flow, 'fill birthday');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      step(flow, 'Save birthday');
      await page.waitForTimeout(700);
      observe(flow, `after birthday save url=${page.url()} ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'settings-birthday-saved');
      const backLife = page.getByRole('link', { name: /Life|Pixels|Back/ });
      observe(flow, `return links after birthday: ${await backLife.allTextContents().catch(() => [])}`);

      await page.goto(`${BASE}/pixels/life`);
      await waitReady(page);
      step(flow, 'return to Life manually');
      await page.waitForTimeout(600);
      observe(flow, `life after birthday: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'pixels-life');

      await page.goto(`${BASE}/pixels/photos`);
      await waitReady(page);
      step(flow, 'open Photos');
      observe(flow, `photos: ${(await textOf(page)).slice(0, 350)}`);
      await shot(page, 'pixels-photos');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'pixels-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Settings + cross-app return ----------
  {
    const flow = startFlow('settings-return', 'Settings entry, sections, Back to origin');
    try {
      await page.goto(`${BASE}/travel`);
      await waitReady(page);
      await page.getByRole('button', { name: USER }).click();
      step(flow, 'open account menu from Travel');
      await shot(page, 'account-menu');
      observe(flow, `menu: ${(await page.locator('#user-dropdown').innerText()).replace(/\s+/g, ' ')}`);
      await page.getByRole('link', { name: 'Settings' }).click();
      step(flow, 'Settings');
      await waitReady(page);
      observe(flow, `settings index url=${page.url()} ${(await textOf(page)).slice(0, 500)}`);
      await shot(page, 'settings-index');
      const back = page.getByRole('link', { name: /Back to/ });
      observe(flow, `back links: ${await back.allTextContents().catch(() => [])}`);

      const sections = [
        '/settings/account',
        '/settings/profile',
        '/settings/finance',
        '/settings/keys',
        '/settings/appearance',
        '/settings/game',
        '/settings/travel',
        '/settings/connections',
        '/settings/calendars',
        '/settings/photos',
        '/settings/notes',
      ];
      for (const url of sections) {
        await page.goto(`${BASE}${url}`);
        await waitReady(page);
        await page.waitForTimeout(350);
        step(flow, `open ${url}`);
        observe(flow, `${url} h1=${await heading(page)} ${(await textOf(page)).slice(0, 240)}`);
      }
      await shot(page, 'settings-calendars');
      await page.goto(`${BASE}/settings/photos`);
      await shot(page, 'settings-photos');

      await page.goto(`${BASE}/settings`);
      await waitReady(page);
      const hubBack = page.getByRole('link', { name: /Back to/ });
      observe(flow, `direct settings back: ${await hubBack.allTextContents().catch(() => [])}`);
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'settings-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Search ----------
  {
    const flow = startFlow('search', 'Suite search for Finance, Media, Travel names');
    try {
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(1000);
      await page.getByRole('button', { name: 'Search' }).click();
      step(flow, 'open Search');
      const box = page.getByRole('combobox').or(page.locator('suite-search-dialog input')).first();
      await box.waitFor({ state: 'visible' });
      await box.fill('Harbor');
      step(flow, 'query Harbor');
      await page.waitForTimeout(800);
      observe(flow, `Harbor: ${(await textOf(page, 'suite-search-dialog')).slice(0, 450)}`);
      await shot(page, 'search-harbor');
      await box.fill('Synthetic');
      step(flow, 'query Synthetic');
      await page.waitForTimeout(800);
      observe(flow, `Synthetic: ${(await textOf(page, 'suite-search-dialog')).slice(0, 450)}`);
      await shot(page, 'search-synthetic');
      await box.fill('Kyoto');
      step(flow, 'query Kyoto');
      await page.waitForTimeout(800);
      observe(flow, `Kyoto: ${(await textOf(page, 'suite-search-dialog')).slice(0, 450)}`);
      await shot(page, 'search-kyoto');
      await box.fill('habit');
      step(flow, 'query habit');
      await page.waitForTimeout(600);
      observe(flow, `habit: ${(await textOf(page, 'suite-search-dialog')).slice(0, 350)}`);
      await box.fill('Settings');
      step(flow, 'query Settings');
      await page.waitForTimeout(600);
      observe(flow, `Settings query: ${(await textOf(page, 'suite-search-dialog')).slice(0, 350)}`);
      await page.keyboard.press('Escape');
      step(flow, 'close search');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'search-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Lock / unlock / clinic return ----------
  {
    const flow = startFlow('lock-unlock', 'Lock Finance, Clinic gate, unlock return');
    try {
      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      await page.getByRole('button', { name: USER }).click();
      step(flow, 'account menu');
      const lockBtn = page.getByRole('button', { name: 'Lock Finance' });
      observe(flow, `Lock Finance in menu=${await lockBtn.count()}`);
      if (await lockBtn.count()) {
        await lockBtn.click();
        step(flow, 'Lock Finance');
      } else {
        await page.goto(`${BASE}/settings/finance`);
        step(flow, 'Settings Finance for lock');
        await page.getByRole('button', { name: /Lock/ }).first().click();
        step(flow, 'Lock from settings');
      }
      await page.waitForTimeout(600);
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.waitForTimeout(800);
      observe(flow, `hub locked: ${(await textOf(page, 'app-hub')).slice(0, 400)}`);
      await shot(page, 'hub-locked');

      await page.goto(`${BASE}/finance`);
      await waitReady(page);
      observe(flow, `finance locked url=${page.url()} ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'vault-unlock');

      await page.goto(`${BASE}/town/clinic`);
      await waitReady(page);
      await page.waitForTimeout(500);
      observe(flow, `clinic locked: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'clinic-locked');
      const unlock = page.getByRole('link', { name: /Unlock/ }).or(page.getByRole('button', { name: /Unlock/ })).first();
      if (await unlock.count()) {
        await unlock.click();
        step(flow, 'Unlock from Clinic');
      } else {
        await page.goto(`${BASE}/finance/vault/unlock?next=/town/clinic`);
        step(flow, 'goto unlock next clinic');
      }
      await waitReady(page);
      observe(flow, `unlock url=${page.url()}`);
      await fillLabel(page, 'Vault passphrase', 'wrong passphrase!!!!');
      step(flow, 'wrong passphrase');
      await page.getByRole('button', { name: 'Unlock' }).click();
      step(flow, 'submit wrong unlock');
      await page.waitForTimeout(1500);
      observe(flow, `wrong unlock: ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'vault-wrong');
      await fillLabel(page, 'Vault passphrase', PASS);
      step(flow, 'correct passphrase');
      await page.getByRole('button', { name: 'Unlock' }).click();
      step(flow, 'Unlock');
      await page.waitForTimeout(4000);
      observe(flow, `after unlock url=${page.url()} ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'clinic-after-unlock');

      await page.getByRole('button', { name: 'Search' }).click();
      step(flow, 'search after unlock');
      const box = page.locator('suite-search-dialog input').first();
      await box.fill('Harbor');
      await page.waitForTimeout(800);
      observe(flow, `Harbor after unlock: ${(await textOf(page, 'suite-search-dialog')).slice(0, 350)}`);
      await page.keyboard.press('Escape');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'lock-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Unknown URLs and aliases ----------
  {
    const flow = startFlow('unknown-urls', 'Unknown URLs, aliases, return paths');
    try {
      const paths = [
        '/this-is-not-a-page',
        '/finance/not-a-page',
        '/hub/missing',
        '/media/new',
        '/have',
        '/login',
        '/account',
        '/town/world',
        '/blog',
        '/settings/about',
        '/pixels/day',
        '/finance/vault/setup',
      ];
      for (const p of paths) {
        const res = await page.goto(`${BASE}${p}`, { waitUntil: 'domcontentloaded' });
        step(flow, `goto ${p}`);
        await page.waitForTimeout(400);
        const body = (await textOf(page)).slice(0, 180);
        observe(flow, `${p} status=${res?.status()} final=${page.url()} h1=${await heading(page)} body=${body}`);
      }
      await page.goto(`${BASE}/this-is-not-a-page`);
      await shot(page, 'unknown-url');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      finish(flow, 'incomplete');
    }
  }

  // ---------- Sign out and next ----------
  {
    const flow = startFlow('sign-out-return', 'Sign out, next return, signed-out private URL');
    try {
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      await page.getByRole('button', { name: USER }).click();
      step(flow, 'account menu');
      await page.getByRole('button', { name: 'Sign out' }).click();
      step(flow, 'Sign out');
      await page.waitForTimeout(800);
      observe(flow, `after sign out url=${page.url()} h1=${await heading(page)}`);
      await shot(page, 'signed-out');
      await page.goto(`${BASE}/travel`);
      await waitReady(page);
      step(flow, 'open /travel signed out');
      observe(flow, `travel signed out url=${page.url()}`);
      await shot(page, 'signin-return-travel');
      await fillLabel(page, 'Username', USER);
      step(flow, 'username');
      await fillLabel(page, 'Vault passphrase', PASS);
      step(flow, 'passphrase');
      await page.getByRole('button', { name: 'Sign in' }).click();
      step(flow, 'Sign in');
      await page.waitForTimeout(4000);
      observe(flow, `after sign-in url=${page.url()} h1=${await heading(page)}`);
      await shot(page, 'after-signin-travel');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(page, 'signin-fail');
      finish(flow, 'incomplete');
    }
  }

  // ---------- Power-user desktop nav ----------
  {
    const flow = startFlow('desktop-power', 'Desktop switcher, section bars, agenda, pins');
    try {
      await page.goto(`${BASE}/hub`);
      await waitReady(page);
      const apps = ['Hub', 'Health', 'Finance', 'Travel', 'Media', 'Town', 'Pixels'];
      for (const app of apps) {
        await page.getByRole('navigation', { name: 'Apps' }).getByRole('link', { name: app, exact: true }).click();
        step(flow, `switcher ${app}`);
        await waitReady(page);
        await page.waitForTimeout(400);
        observe(flow, `${app} -> ${page.url()} h1=${await heading(page)}`);
      }
      await page.goto(`${BASE}/hub/agenda`);
      await waitReady(page);
      step(flow, 'agenda');
      observe(flow, `agenda: ${(await textOf(page)).slice(0, 400)}`);
      await shot(page, 'hub-agenda');

      await page.goto(`${BASE}/finance/planning`);
      await waitReady(page);
      step(flow, 'Finance Planning');
      observe(flow, `planning: ${(await textOf(page)).slice(0, 300)}`);
      await page.goto(`${BASE}/finance/imports`);
      await waitReady(page);
      step(flow, 'Imports');
      observe(flow, `imports: ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'finance-imports');
      await page.goto(`${BASE}/finance/bills`);
      await waitReady(page);
      observe(flow, `bills: ${(await textOf(page)).slice(0, 250)}`);
      await page.goto(`${BASE}/finance/pay`);
      await waitReady(page);
      observe(flow, `pay: ${(await textOf(page)).slice(0, 250)}`);
      await page.goto(`${BASE}/travel/terminal`);
      await waitReady(page);
      step(flow, 'Terminal');
      observe(flow, `terminal: ${(await textOf(page)).slice(0, 250)}`);
      await shot(page, 'travel-terminal');
      await page.goto(`${BASE}/media/library`);
      await waitReady(page);
      observe(flow, `library: ${(await textOf(page)).slice(0, 250)}`);
      await page.goto(`${BASE}/hub/admin`);
      await waitReady(page);
      step(flow, 'admin');
      observe(flow, `admin url=${page.url()} ${(await textOf(page)).slice(0, 300)}`);
      await shot(page, 'hub-admin');
      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      finish(flow, 'incomplete');
    }
  }

  await desktop.close();

  // ---------- Mobile ----------
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: 'America/Los_Angeles',
    locale: 'en-US',
    isMobile: true,
    hasTouch: true,
  });
  const phone = await mobile.newPage();
  phone.setDefaultTimeout(15000);
  {
    const flow = startFlow('mobile-nav', 'Phone switcher, sections, one-handed nav');
    try {
      await phone.goto(`${BASE}/auth/login?next=/hub`);
      await waitReady(phone);
      await phone.getByLabel('Username').fill(USER);
      step(flow, 'username');
      await phone.getByLabel('Vault passphrase').fill(PASS);
      step(flow, 'passphrase');
      await phone.getByRole('button', { name: 'Sign in' }).click();
      step(flow, 'Sign in');
      await phone.waitForURL(/\/hub/, { timeout: 30000 });
      await phone.waitForTimeout(1500);
      observe(flow, `mobile hub: ${(await textOf(phone)).slice(0, 400)}`);
      await shot(phone, 'mobile-hub');

      const toggle = phone.locator('.app-switcher__toggle');
      observe(flow, `switcher toggle visible=${await toggle.isVisible()} label=${await toggle.getAttribute('aria-label')}`);
      await toggle.click();
      step(flow, 'open mobile switcher');
      await phone.waitForTimeout(300);
      observe(flow, `switcher menu: ${(await phone.locator('#app-switcher-menu').innerText()).replace(/\s+/g, ' ').slice(0, 400)}`);
      await shot(phone, 'mobile-switcher');

      await phone.locator('.app-switcher__picker select').selectOption({ label: 'Media' });
      step(flow, 'Sections in Media');
      await phone.waitForTimeout(200);
      observe(flow, `media sections: ${(await phone.locator('.app-switcher__sections').innerText()).replace(/\s+/g, ' ')}`);
      await shot(phone, 'mobile-switcher-media');
      await phone.getByRole('link', { name: 'Now in Media' }).click().catch(async () => {
        await phone.getByRole('link', { name: /Now/ }).first().click();
      });
      step(flow, 'Now in Media');
      await waitReady(phone);
      await phone.waitForTimeout(500);
      observe(flow, `mobile media: ${(await textOf(phone)).slice(0, 350)}`);
      await shot(phone, 'mobile-media');

      await phone.goto(`${BASE}/travel`);
      await waitReady(phone);
      step(flow, 'mobile Travel');
      await shot(phone, 'mobile-travel');
      observe(flow, `mobile travel nav: ${(await textOf(phone)).slice(0, 250)}`);

      await phone.goto(`${BASE}/finance`);
      await waitReady(phone);
      await phone.waitForTimeout(1500);
      observe(flow, `mobile finance url=${phone.url()} ${(await textOf(phone)).slice(0, 300)}`);
      if (phone.url().includes('unlock')) {
        await phone.getByLabel('Vault passphrase').fill(PASS);
        step(flow, 'unlock on phone');
        await phone.getByRole('button', { name: 'Unlock' }).click();
        await phone.waitForTimeout(4000);
      }
      await shot(phone, 'mobile-finance');

      await phone.goto(`${BASE}/town`);
      await waitReady(phone);
      await phone.waitForTimeout(800);
      observe(flow, `mobile town: ${(await textOf(phone)).slice(0, 350)}`);
      await shot(phone, 'mobile-town');
      const today = phone.getByRole('button', { name: /Today/ });
      observe(flow, `Today toggle count=${await today.count()} visible=${await today.first().isVisible().catch(() => false)}`);
      if (await today.count()) {
        await today.first().click();
        step(flow, 'open Today drawer');
        await phone.waitForTimeout(300);
        await shot(phone, 'mobile-town-today');
        observe(flow, `today drawer: ${(await textOf(phone)).slice(0, 300)}`);
      }

      await phone.goto(`${BASE}/settings`);
      await waitReady(phone);
      step(flow, 'mobile Settings');
      observe(flow, `mobile settings header/app name and body: ${(await textOf(phone)).slice(0, 350)}`);
      await shot(phone, 'mobile-settings');

      await phone.goto(`${BASE}/pixels`);
      await waitReady(phone);
      await shot(phone, 'mobile-pixels');

      await phone.goto(`${BASE}/media`);
      await waitReady(phone);
      const mediaNav = await phone.locator('nav, .section-nav, ui-section-nav').allInnerTexts().catch(() => []);
      observe(flow, `media section texts: ${mediaNav.join(' | ').slice(0, 400)}`);

      // one-handed: measure header vs bottom reach conceptually via bounding boxes
      const boxes = await phone.evaluate(() => {
        const pick = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return { sel, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
        };
        return {
          switcher: pick('.app-switcher__toggle'),
          search: pick('.search-toggle'),
          account: pick('.user-menu-toggle'),
          skip: pick('.skip-link'),
        };
      });
      observe(flow, `mobile chrome boxes ${JSON.stringify(boxes)}`);

      await phone.getByRole('button', { name: 'Search' }).click();
      step(flow, 'mobile Search');
      await phone.waitForTimeout(300);
      await shot(phone, 'mobile-search');
      await phone.keyboard.press('Escape');

      finish(flow, 'completed');
    } catch (e) {
      observe(flow, `FAIL ${e.message}`);
      await shot(phone, 'mobile-fail');
      finish(flow, 'incomplete');
    }
  }

  await mobile.close();
  await browser.close();

  log.finishedAt = new Date().toISOString();
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
  console.log('\nWrote', LOG_PATH);
  console.log('workflows', log.workflows.map(w => `${w.id}:${w.status}:${w.stepCount}`).join(', '));
}

run().catch(err => {
  console.error(err);
  log.crash = String(err?.stack || err);
  fs.writeFileSync(LOG_PATH, JSON.stringify(log, null, 2));
  process.exit(1);
});
