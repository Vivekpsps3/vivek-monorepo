import { chromium } from 'playwright';
import { writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-garage';
const passphrase = 'Synthetic finance test passphrase';
const vehicleName = 'Synthetic wagon';
const chrome = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

const report = { startedAt: new Date().toISOString(), dialogs: [], rows: {} };

const browser = await chromium.launch({ executablePath: chrome, headless: true });

async function newPage(viewport, theme = 'light') {
  const context = await browser.newContext({
    viewport,
    timezoneId: 'America/Los_Angeles',
    colorScheme: theme === 'dark' ? 'dark' : 'light',
  });
  await context.addCookies([
    { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
    { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
  ]);
  await context.addInitScript((choice) => {
    localStorage.setItem('suite-theme', choice);
  }, theme);
  const page = await context.newPage();
  page.on('dialog', async (dialog) => {
    report.dialogs.push({ type: dialog.type(), message: dialog.message() });
    if (dialog.message() === 'Discard this reading draft?') await dialog.accept();
    else if (dialog.message() === 'Remove this reading?') await dialog.dismiss();
    else await dialog.accept();
  });
  return { context, page };
}

async function waitSettled(page) {
  await page.locator('[data-garage-state]').waitFor({ timeout: 30000 });
  await page.waitForFunction(() => {
    const state = document.querySelector('[data-garage-state]')?.getAttribute('data-garage-state');
    return !!state && state !== 'loading';
  });
  return page.locator('[data-garage-state]').getAttribute('data-garage-state');
}

async function unlockAndOpen(page) {
  await page.goto(base + '/garage', { waitUntil: 'networkidle', timeout: 60000 });
  let state = await waitSettled(page);
  if (state === 'locked') {
    await page.getByRole('link', { name: 'Unlock' }).click();
    await page.locator('#vault-passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/garage', { timeout: 90000 });
    await waitSettled(page);
  }
  const link = page.locator('.garage-list__link', { hasText: vehicleName }).first();
  if (await link.count()) {
    await link.click();
    await waitSettled(page);
  }
  await page.locator('#garage-vehicle-name').waitFor({ timeout: 15000 });
}

async function lastReadingReach(page) {
  return page.evaluate(() => {
    const rows = [...document.querySelectorAll('.garage-reading')];
    const last = rows[rows.length - 1] || null;
    const dock = document.querySelector('.phone-dock');
    const dockBox = dock ? dock.getBoundingClientRect() : null;
    const measureEl = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const cx = r.left + Math.max(r.width / 2, 1);
      const cy = r.top + Math.max(r.height / 2, 1);
      const hit = document.elementFromPoint(cx, cy);
      return {
        text: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        top: r.top, bottom: r.bottom, height: r.height, width: r.width,
        fullyInViewport: r.top >= 0 && r.bottom <= innerHeight + 0.5,
        fullyAboveDock: dockBox ? r.bottom <= dockBox.top + 0.5 : true,
        hitText: hit ? (hit.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 40) : null,
        hitIsSelf: !!(hit && (el === hit || el.contains(hit) || hit.contains(el))),
      };
    };
    const buttons = last ? [...last.querySelectorAll('button')] : [];
    return {
      scrollY: window.scrollY,
      readingCount: rows.length,
      lastValue: last?.querySelector('.garage-reading__value')?.textContent.trim() || null,
      lastRow: measureEl(last),
      edit: measureEl(buttons.find((el) => (el.innerText || '').trim() === 'Edit')),
      remove: measureEl(buttons.find((el) => (el.innerText || '').trim() === 'Remove')),
      dockTop: dockBox?.top ?? null,
      dockLabel: dock?.getAttribute('aria-label') || null,
    };
  });
}

try {
  {
    const { context, page } = await newPage({ width: 390, height: 844 }, 'light');
    await unlockAndOpen(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(250);
    report.rows.lightFirstPaint = await lastReadingReach(page);
    await page.screenshot({ path: `${out}/rereview-current-firstpaint-390.png` });

    await page.evaluate(() => {
      document.querySelector('.garage-reading:last-child')?.scrollIntoView({ block: 'end' });
    });
    await page.waitForTimeout(250);
    report.rows.lightLastRowScrolled = await lastReadingReach(page);
    await page.screenshot({ path: `${out}/rereview-current-last-row-scrolled-390.png` });

    const lastEdit = page.locator('.garage-reading').last().getByRole('button', { name: 'Edit' });
    report.rows.scrolledEditVisible = await lastEdit.isVisible();
    if (report.rows.lightLastRowScrolled.edit?.hitIsSelf) {
      await lastEdit.click();
      await page.waitForTimeout(300);
      report.rows.scrolledEditOpened = {
        form: await page.locator('#garage-reading-value').count(),
        value: await page.locator('#garage-reading-value').inputValue().catch(() => null),
        heading: await page.locator('form.garage-form--reading h3').innerText().catch(() => null),
      };
      await page.screenshot({ path: `${out}/rereview-current-edit-after-scroll-390.png` });
      if (await page.locator('.phone-dock.is-editing button').first().isVisible().catch(() => false)) {
        await page.locator('.phone-dock.is-editing button').first().click();
      }
    }

    await page.getByRole('button', { name: /Update reading/ }).click();
    await page.locator('#garage-reading-value').fill('1');
    await page.locator('.phone-dock.is-editing .phone-dock__commit').click();
    await page.waitForTimeout(400);
    const replace = page.getByRole('button', { name: 'Record a meter replacement' });
    report.rows.replaceCorrectionVisible = await replace.count();
    if (await replace.count()) {
      await replace.click();
      await page.waitForTimeout(300);
      report.rows.replaceCorrectionOpened = {
        heading: await page.locator('form.garage-form--reading h3').innerText().catch(() => null),
        opening: await page.locator('#garage-replace-opening').count(),
      };
      await page.screenshot({ path: `${out}/rereview-correct-replace-390.png` });
      if (await page.locator('.phone-dock.is-editing button').first().isVisible().catch(() => false)) {
        await page.locator('.phone-dock.is-editing button').first().click();
      }
    }
    await context.close();
  }

  {
    const { context, page } = await newPage({ width: 1280, height: 800 }, 'light');
    await unlockAndOpen(page);
    await page.getByRole('button', { name: /Update reading/ }).click();
    await page.locator('#garage-reading-value').waitFor();
    await page.waitForTimeout(300);
    report.rows.desktopConceal = await page.evaluate(() => {
      const cancel = document.querySelector('form.garage-form--reading [data-edit-cancel]');
      const save = document.querySelector('form.garage-form--reading [data-edit-commit]');
      const dock = document.querySelector('.phone-dock');
      return {
        innerWidth,
        dockDisplay: dock ? getComputedStyle(dock).display : null,
        dockLabel: dock?.getAttribute('aria-label') || null,
        cancelTabIndex: cancel?.tabIndex ?? null,
        saveTabIndex: save?.tabIndex ?? null,
        cancelAriaHidden: cancel?.getAttribute('aria-hidden'),
        saveAriaHidden: save?.getAttribute('aria-hidden'),
        cancelVisible: !!(cancel && cancel.getClientRects().length),
        saveVisible: !!(save && save.getClientRects().length),
      };
    });
    await page.locator('#garage-reading-value').fill('1');
    await page.locator('form.garage-form--reading [data-edit-commit]').click();
    await page.waitForTimeout(400);
    const replace = page.getByRole('button', { name: 'Record a meter replacement' });
    if (await replace.count()) {
      await replace.click();
      await page.waitForTimeout(300);
      report.rows.desktopReplaceCorrection = {
        heading: await page.locator('form.garage-form--reading h3').innerText().catch(() => null),
      };
      await page.screenshot({ path: `${out}/rereview-correct-replace-1280.png` });
      await page.locator('form.garage-form--reading [data-edit-cancel]').click();
    }
    await context.close();
  }
} catch (error) {
  report.error = { message: error.message, stack: error.stack };
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(`${out}/rereview-g03-extra.json`, JSON.stringify(report, null, 2));
  await browser.close();
  if (report.error) {
    console.error(report.error);
    process.exitCode = 1;
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
}
