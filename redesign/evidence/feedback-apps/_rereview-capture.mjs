import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const out = new URL('./', import.meta.url).pathname;
const passphrase = 'Synthetic finance test passphrase';
await mkdir(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME_BIN || '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome',
  headless: true,
});
const context = await browser.newContext({
  viewport: { width: 1280, height: 800 },
  timezoneId: 'America/Los_Angeles',
});
await context.addCookies([
  { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
  { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
]);
const page = await context.newPage();
page.on('pageerror', (e) => console.error('pageerror', e.message));

const report = { capturedAt: new Date().toISOString(), screens: {}, probes: {} };

async function inspect() {
  return page.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const dock = [...document.querySelectorAll('nav, .phone-dock, [class*="dock"], [class*="phone-nav"]')]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .find(({ r }) => r.height > 36 && r.bottom > vh - 90 && r.width > vw * 0.6);
    const dockTop = dock ? dock.r.top : vh;
    const nativeBtn = [...document.querySelectorAll('.btn')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        tag: el.tagName.toLowerCase(),
        cls: String(el.className).slice(0, 80),
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
        visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh,
        y: Math.round(r.y),
        h: Math.round(r.height),
      };
    });
    const nativeBare = [...document.querySelectorAll('button, a')].filter((el) => {
      if (el.closest('ui-button')) return false;
      if (el.classList.contains('btn')) return false;
      if (el.classList.contains('ui-btn')) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh;
    }).map((el) => ({
      tag: el.tagName.toLowerCase(),
      cls: String(el.className).slice(0, 80),
      text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80),
      y: Math.round(el.getBoundingClientRect().y),
    }));
    const localAction = [...document.querySelectorAll('button.action, a.action')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60),
        visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh,
        y: Math.round(r.y),
        h: Math.round(r.height),
      };
    });
    const uiButtons = [...document.querySelectorAll('ui-button, .ui-btn')].length;
    const uiButtonHosts = [...document.querySelectorAll('ui-button')].map((el) => {
      const r = el.getBoundingClientRect();
      return {
        text: (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70),
        y: Math.round(r.y),
        h: Math.round(r.height),
        visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh,
      };
    }).filter((b) => b.visible);
    const primary = [...document.querySelectorAll('button, a, ui-button, .ui-btn, input, select')]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('value') || '').trim().replace(/\s+/g, ' ').slice(0, 70);
        return {
          text,
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || '').slice(0, 80),
          x: Math.round(r.x),
          y: Math.round(r.y),
          w: Math.round(r.width),
          h: Math.round(r.height),
          clippedX: r.right > vw + 1 || r.left < -1,
          clippedY: r.bottom > vh + 1,
          underDock: dock ? r.bottom > dockTop + 2 && r.top < vh : false,
          shortTarget: r.height > 0 && r.height < 44 && r.width > 0,
        };
      })
      .filter((b) => b.w > 0 && b.h > 0 && b.y < vh && b.y + b.h > 0);
    const clippedPrimary = primary.filter((b) => (b.clippedX || b.underDock || (b.clippedY && b.y < vh - 8)) && b.text);
    const overflowX = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
    const h1 = document.querySelector('h1')?.textContent?.trim() || null;
    const cut = !!document.querySelector('.soundings-cut');
    const leaflet = {
      container: !!document.querySelector('.leaflet-container'),
      tiles: document.querySelectorAll('.leaflet-tile, img.leaflet-tile').length,
      loaded: document.querySelectorAll('.leaflet-tile-loaded').length,
    };
    const fonts = [...document.querySelectorAll('h1, h2, time')].slice(0, 6).map((el) => ({
      t: el.textContent.trim().slice(0, 40),
      font: getComputedStyle(el).fontFamily,
      size: getComputedStyle(el).fontSize,
    }));
    return {
      url: location.href,
      title: document.title,
      h1,
      text: document.body.innerText.slice(0, 2800),
      nativeBtn,
      nativeBtnVisible: nativeBtn.filter((b) => b.visible),
      nativeBareVisible: nativeBare.slice(0, 40),
      localActionVisible: localAction.filter((b) => b.visible).slice(0, 40),
      localActionCount: localAction.length,
      uiButtons,
      uiButtonHosts: uiButtonHosts.slice(0, 25),
      overflowX,
      dock: dock ? { y: Math.round(dock.r.y), h: Math.round(dock.r.height) } : null,
      clippedPrimary: clippedPrimary.slice(0, 30),
      shortTargets: primary.filter((b) => b.shortTarget).slice(0, 20),
      cut,
      leaflet,
      fonts,
      inner: { w: vw, h: vh },
    };
  });
}

async function shot(name) {
  await page.waitForTimeout(400);
  const info = await inspect();
  await page.screenshot({ path: `${out}${name}.png`, fullPage: false });
  await writeFile(`${out}${name}.json`, JSON.stringify(info, null, 2));
  report.screens[name] = {
    url: info.url,
    h1: info.h1,
    nativeBtnVisible: info.nativeBtnVisible,
    nativeBareVisible: info.nativeBareVisible,
    localActionCount: info.localActionCount,
    localActionVisible: info.localActionVisible,
    uiButtons: info.uiButtons,
    overflowX: info.overflowX,
    dock: info.dock,
    clippedPrimary: info.clippedPrimary,
    leaflet: info.leaflet,
    cut: info.cut,
    fonts: info.fonts,
    textHead: info.text.slice(0, 700),
  };
  console.log('SHOT', name, JSON.stringify({
    h1: info.h1,
    native: info.nativeBtnVisible.map((b) => b.text),
    bare: info.nativeBareVisible.map((b) => b.text).slice(0, 8),
    actions: info.localActionCount,
    clipped: info.clippedPrimary.map((b) => b.text).slice(0, 10),
    overflowX: info.overflowX,
    dock: info.dock,
    leaflet: info.leaflet,
  }));
  return info;
}

async function goto(path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
}

async function unlockIfNeeded() {
  await goto('/finance');
  await page.waitForTimeout(1200);
  if (page.url().includes('/vault/setup') || await page.getByRole('heading', { name: /Create your vault|Vault setup/i }).count()) {
    await shot('rereview-vault-setup-1280');
    await page.getByLabel('Vault passphrase').waitFor({ timeout: 20000 });
    await page.getByLabel('Vault passphrase').fill(passphrase);
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    await page.getByRole('button', { name: /Create vault|Set up/i }).click();
    await page.waitForURL((url) => !url.pathname.includes('/vault/'), { timeout: 90000 });
  } else if (page.url().includes('/vault/unlock') || await page.getByRole('heading', { name: /Unlock your vault/ }).count()) {
    await shot('rereview-vault-unlock-1280');
    await page.getByLabel('Vault passphrase').fill(passphrase);
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((url) => !url.pathname.includes('/vault/'), { timeout: 90000 });
  }
}

async function waitNetWorth() {
  await goto('/finance');
  const start = Date.now();
  let reloaded = false;
  while (Date.now() - start < 90000) {
    if (page.url().includes('/vault/')) {
      await unlockIfNeeded();
      await goto('/finance');
    }
    const text = await page.locator('body').innerText();
    const readyMoney = /\$[0-9,]+\.\d{2}/.test(text) && /Net worth/i.test(text);
    const readyEmpty = /First steps/.test(text) && /Add a balance|No balances yet/.test(text);
    if ((readyMoney || readyEmpty) && !/Unlock your vault|Create your vault/.test(text)) {
      console.log('FINANCE_HOME_READY', readyMoney ? text.match(/Net worth[\s\S]{0,80}/)?.[0] : 'first-use empty vault');
      return text;
    }
    if (!reloaded && Date.now() - start > 20000) {
      console.log('NET_WORTH_RELOAD', text.replace(/\s+/g, ' ').slice(0, 180));
      await page.reload({ waitUntil: 'domcontentloaded' });
      reloaded = true;
    }
    await page.waitForTimeout(500);
  }
  await shot('rereview-finance-home-timeout');
  console.log('FINANCE_HOME_NOT_READY');
  return '';
}

await unlockIfNeeded();
const homeText = await waitNetWorth();
report.probes.financeHomeReady = /Net worth/i.test(homeText) && /\$[0-9,]+\.\d{2}/.test(homeText);
await page.waitForTimeout(800);
await shot('rereview-finance-home-1280');

await page.evaluate(() => window.scrollTo(0, 720));
await page.waitForTimeout(400);
await shot('rereview-finance-home-plot-1280');
await page.evaluate(() => window.scrollTo(0, 0));

await goto('/finance?close=1');
await page.getByRole('heading', { name: 'Close month' }).waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(600);
await shot('rereview-finance-close-1280');

await goto('/finance/have?t=holdings');
await page.getByRole('heading', { name: 'Holdings' }).waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(800);
await shot('rereview-finance-holdings-1280');

await goto('/finance/spending');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-finance-activity-1280');

await goto('/hub/');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1500);
await shot('rereview-hub-1280');

await goto('/travel');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(1000);
await shot('rereview-travel-trips-1280');

await goto('/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-travel-plan-1280');
report.probes.planInputsOnOpen = await page.locator('input, textarea, select').evaluateAll((els) => els.map((e) => ({
  tag: e.tagName, type: e.getAttribute('type'), id: e.id, label: e.getAttribute('aria-label') || e.getAttribute('name'),
})));
const destOnOpen = await page.getByLabel(/Destination|City/i).count();
report.probes.planDestOnOpen = destOnOpen;

const manual = page.getByRole('button', { name: 'Manual' });
if (await manual.count()) {
  await manual.click();
  await page.waitForTimeout(500);
  await shot('rereview-travel-plan-manual-1280');
  report.probes.planAfterManual = (await page.locator('body').innerText()).slice(0, 1200);
  report.probes.planInputsAfterManual = await page.locator('input, textarea, select').evaluateAll((els) => els.map((e) => ({
    tag: e.tagName, type: e.getAttribute('type'), id: e.id, label: e.getAttribute('aria-label') || e.labels?.[0]?.textContent || e.getAttribute('name'),
    visible: !!(e.offsetWidth || e.offsetHeight),
  })));
}

await goto('/travel/trips/21');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(2500);
await shot('rereview-travel-trip-1280');
await page.waitForTimeout(2500);
await shot('rereview-travel-trip-mapwait-1280');

await goto('/travel/calendar');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-travel-calendar-1280');

await goto('/travel/pto');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-travel-pto-1280');

await goto('/travel/memories');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-travel-memories-1280');

await goto('/media');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(1000);
await shot('rereview-media-now-1280');

await goto('/media/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-media-library-1280');

await goto('/media/discover');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-media-discover-1280');

await goto('/media/calendar');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-media-calendar-1280');

await goto('/media/item/180');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-media-detail-1280');
report.probes.mediaSave1280 = await page.getByRole('button', { name: /Save/i }).evaluateAll((els) => els.map((el) => {
  const r = el.getBoundingClientRect();
  return { text: el.textContent.trim(), y: Math.round(r.y), h: Math.round(r.height), inView: r.top >= 0 && r.bottom <= innerHeight };
}));

await goto('/town');
await page.getByText('Buildings').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(1200);
await shot('rereview-town-1280');

await goto('/town/library');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(1000);
await shot('rereview-town-library-1280');

await goto('/town/clinic');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 30000 }).catch(() => {});
await page.waitForTimeout(800);
await shot('rereview-health-clinic-1280');

await goto('/town/gym');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-health-gym-1280');

await goto('/pixels');
await page.locator('.year-grid, [role="grid"]').first().waitFor({ timeout: 25000 }).catch(() => {});
await page.waitForTimeout(1000);
await shot('rereview-pixels-year-1280');

await goto('/pixels/life');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-pixels-life-1280');

await goto('/pixels/day?date=2026-10-29');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-pixels-day-1280');

await goto('/pixels/photos');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-pixels-photos-1280');

await goto('/settings');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(600);
await shot('rereview-settings-1280');

await goto('/settings/appearance');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-settings-appearance-1280');

await goto('/settings/game');
await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
await page.waitForTimeout(600);
await shot('rereview-settings-game-1280');

await goto('/');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(800);
await shot('rereview-public-home-1280');
const send = page.getByRole('button', { name: /Send dispatch/i });
if (await send.count()) {
  await send.click();
  await page.waitForTimeout(600);
  await shot('rereview-public-home-dispatch-1280');
  report.probes.dispatch1280 = (await page.locator('body').innerText()).slice(0, 900);
}

await goto('/about');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot('rereview-public-about-1280');

await goto('/work');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot('rereview-public-work-1280');

await goto('/secrets');
await page.locator('h1').first().waitFor({ timeout: 20000 });
await page.waitForTimeout(500);
await shot('rereview-public-secrets-1280');

await page.setViewportSize({ width: 390, height: 844 });

const phone = [
  ['rereview-finance-home-390', '/finance', async () => {
    const start = Date.now();
    while (Date.now() - start < 30000) {
      const text = await page.locator('body').innerText();
      if (/First steps|Net worth|No balances yet/.test(text) && !/Unlock your vault|Create your vault/.test(text)) break;
      await page.waitForTimeout(400);
    }
  }],
  ['rereview-finance-close-390', '/finance?close=1', async () => { await page.getByRole('heading', { name: 'Close month' }).waitFor({ timeout: 20000 }).catch(() => {}); }],
  ['rereview-finance-holdings-390', '/finance/have?t=holdings', async () => { await page.getByRole('heading', { name: 'Holdings' }).waitFor({ timeout: 20000 }).catch(() => {}); }],
  ['rereview-finance-activity-390', '/finance/spending', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-hub-390', '/hub/', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(1200); }],
  ['rereview-travel-trips-390', '/travel', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-travel-plan-390', '/travel/trips/new', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-travel-trip-390', '/travel/trips/21', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(1800); }],
  ['rereview-travel-calendar-390', '/travel/calendar', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-travel-pto-390', '/travel/pto', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-travel-memories-390', '/travel/memories', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-media-now-390', '/media', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-media-library-390', '/media/library', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-media-discover-390', '/media/discover', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-media-calendar-390', '/media/calendar', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-media-detail-390', '/media/item/180', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-town-390', '/town', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(800); }],
  ['rereview-health-clinic-390', '/town/clinic', async () => { await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 30000 }).catch(() => {}); }],
  ['rereview-health-gym-390', '/town/gym', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-pixels-year-390', '/pixels', async () => { await page.locator('.year-grid, [role="grid"]').first().waitFor({ timeout: 25000 }).catch(() => {}); }],
  ['rereview-pixels-day-390', '/pixels/day?date=2026-10-29', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-pixels-life-390', '/pixels/life', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-settings-390', '/settings', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-settings-appearance-390', '/settings/appearance', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-settings-game-390', '/settings/game', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {}); }],
  ['rereview-public-home-390', '/', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-public-about-390', '/about', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-public-work-390', '/work', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
  ['rereview-public-secrets-390', '/secrets', async () => { await page.locator('h1').first().waitFor({ timeout: 20000 }); }],
];

for (const [name, path, wait] of phone) {
  await goto(path);
  await wait();
  await page.waitForTimeout(700);
  await shot(name);
}

await goto('/travel/trips/new');
await page.locator('h1').first().waitFor({ timeout: 20000 });
if (await page.getByRole('button', { name: 'Manual' }).count()) {
  await page.getByRole('button', { name: 'Manual' }).click();
  await page.waitForTimeout(500);
  await shot('rereview-travel-plan-manual-390');
}

await goto('/');
await page.locator('h1').first().waitFor({ timeout: 20000 });
if (await page.getByRole('button', { name: /Send dispatch/i }).count()) {
  await page.getByRole('button', { name: /Send dispatch/i }).click();
  await page.waitForTimeout(600);
  await shot('rereview-public-home-dispatch-390');
}

await page.setViewportSize({ width: 1280, height: 800 });
await goto('/hub/');
await page.getByText('Today’s habits').first().waitFor({ timeout: 20000 }).catch(() => {});
report.probes.hub = {
  date: await page.locator('h1').first().innerText().catch(() => null),
  checkIn: await page.getByRole('button', { name: 'Check in' }).count(),
  undo: await page.getByRole('button', { name: 'Undo' }).count(),
  upNext: await page.getByText(/Up next|Nothing scheduled|No Travel or Media/i).first().innerText().catch(() => null),
};
console.log('HUB_PROBE', JSON.stringify(report.probes.hub));

await goto('/town/clinic');
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 }).catch(() => {});
if (await page.getByRole('button', { name: 'Add weight' }).count()) {
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(500);
  report.probes.healthDialog1280 = {
    dialog: await page.getByRole('heading', { name: /Add weight|Weight/i }).count(),
    weightVisible: await page.locator('#health-weight, input[name="weight"]').first().isVisible().catch(() => false),
  };
  await shot('rereview-health-weight-dialog-1280');
  await page.getByRole('button', { name: 'Cancel' }).click().catch(() => {});
}

await page.setViewportSize({ width: 390, height: 844 });
await goto('/town/clinic');
await page.getByRole('button', { name: 'Add weight' }).waitFor({ timeout: 20000 }).catch(() => {});
if (await page.getByRole('button', { name: 'Add weight' }).count()) {
  await page.getByRole('button', { name: 'Add weight' }).click();
  await page.waitForTimeout(500);
  await shot('rereview-health-weight-dialog-390');
}

await page.setViewportSize({ width: 1280, height: 800 });
await goto('/finance/spending');
await page.locator('h1').first().waitFor({ timeout: 20000 });
report.probes.activityHarbor = await page.getByText('Harbor Ferry').count();

await goto('/media/item/180');
await page.locator('h1').first().waitFor({ timeout: 20000 });
report.probes.mediaDetailText = (await page.locator('body').innerText()).slice(0, 1500);
report.probes.mediaHalfPoint = /0\.5|half/i.test(await page.locator('body').innerText());

await writeFile(`${out}rereview-capture-report.json`, JSON.stringify(report, null, 2));
await browser.close();
console.log('DONE');
console.log('PROBES', JSON.stringify(report.probes, null, 2).slice(0, 4000));
