import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';

const base = 'http://127.0.0.1:4210';
const api = 'http://127.0.0.1:8000';
const out = '/home/vivek/Deployments/vivek-visual-redesign/redesign/evidence/feedback-a11y';
const passphrase = 'Synthetic finance test passphrase';
const chromePath = '/home/vivek/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome';

await mkdir(out, { recursive: true });

const report = {
  startedAt: new Date().toISOString(),
  display: process.env.DISPLAY || '',
  softwareKeyboard: 'unproven: DISPLAY empty',
  session: null,
  vault: null,
  viewportMeta: null,
  browserZoom: {},
  login: {},
  screens: {},
  dialogs: {},
  forms: {},
  zoom200: {},
  keyboard: {},
  reducedMotion: {},
  dark: {},
  contrast11: {},
  ariaExpanded: {},
  requiredNames: {},
  incomplete: [],
  errors: [],
};

const log = (msg, extra) => console.log(JSON.stringify({ msg, ...(extra || {}) }));

async function save() {
  report.updatedAt = new Date().toISOString();
  await writeFile(`${out}/d27-strict-a11y.json`, JSON.stringify(report, null, 2));
}

const browser = await chromium.launch({ executablePath: chromePath, headless: true });

async function newContext(opts = {}) {
  const context = await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 800 },
    timezoneId: 'America/Los_Angeles',
    reducedMotion: opts.reducedMotion || 'no-preference',
    colorScheme: opts.colorScheme || 'light',
    hasTouch: !!opts.hasTouch,
  });
  if (opts.cookies !== false) {
    await context.addCookies([
      { name: 'finance_session', value: 'synthetic-session', url: base, httpOnly: true, sameSite: 'Lax' },
      { name: 'finance_csrf', value: 'synthetic-csrf', url: base, sameSite: 'Lax' },
    ]);
  }
  if (opts.theme) {
    await context.addInitScript((theme) => {
      try { localStorage.setItem('suite-theme', theme); } catch {}
    }, opts.theme);
  }
  return context;
}

async function shot(page, name) {
  await page.screenshot({ path: `${out}/d27-${name}.png`, fullPage: false });
}

async function sessionStatus() {
  const res = await fetch(`${api}/api/auth/me`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

async function vaultStatus() {
  const res = await fetch(`${api}/api/vault/status`, {
    headers: { Cookie: 'finance_session=synthetic-session; finance_csrf=synthetic-csrf' },
  });
  return { status: res.status, body: await res.json().catch(() => null) };
}

const measureFn = () => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const doc = document.documentElement;
  const overflowX = doc.scrollWidth > doc.clientWidth + 1 || document.body.scrollWidth > document.body.clientWidth + 1;
  const viewport = document.querySelector('meta[name="viewport"]')?.getAttribute('content') || '';
  const skip = document.querySelector('.skip-link, a[href="#workspace-content"], a[href="#login-main"]');
  const skipInfo = skip ? {
    text: (skip.textContent || '').trim(),
    href: skip.getAttribute('href'),
    rect: (() => { const r = skip.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })(),
  } : null;

  const cssPath = (el) => {
    if (!(el instanceof Element)) return '';
    if (el.id) return `#${CSS.escape(el.id)}`;
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && parts.length < 5) {
      let part = node.tagName.toLowerCase();
      if (node.classList.length) part += '.' + [...node.classList].slice(0, 2).map((c) => CSS.escape(c)).join('.');
      const parent = node.parentElement;
      if (parent) {
        const same = [...parent.children].filter((c) => c.tagName === node.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = parent;
    }
    return parts.join(' > ');
  };

  const interactiveSel = 'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
  const visible = (el) => {
    if (!(el instanceof HTMLElement)) return false;
    if (el.closest('[hidden], [aria-hidden="true"]')) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    if (el.disabled) return false;
    const r = el.getBoundingClientRect();
    return r.width >= 1 && r.height >= 1;
  };

  const nodes = [...document.querySelectorAll(interactiveSel)].filter(visible);
  const targets = nodes.map((el) => {
    const r = el.getBoundingClientRect();
    const name = (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.getAttribute('placeholder') || el.id || el.tagName)
      .replace(/\s+/g, ' ').trim().slice(0, 80);
    return {
      tag: el.tagName.toLowerCase(),
      name,
      id: el.id || null,
      selector: cssPath(el),
      className: String(el.className || '').slice(0, 80),
      x: Math.round(r.x * 10) / 10,
      y: Math.round(r.y * 10) / 10,
      w: Math.round(r.width * 10) / 10,
      h: Math.round(r.height * 10) / 10,
      inView: r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw,
    };
  });

  const undersized = targets.filter((t) => t.w + 0.5 < 44 || t.h + 0.5 < 44);
  const overlaps = [];
  const inViewTargets = targets.filter((t) => t.inView && !t.className.includes('skip-link'));
  for (let i = 0; i < inViewTargets.length; i += 1) {
    for (let j = i + 1; j < inViewTargets.length; j += 1) {
      const a = inViewTargets[i];
      const b = inViewTargets[j];
      if (a.selector === b.selector) continue;
      const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (overlapX > 2 && overlapY > 2) {
        overlaps.push({
          a: a.name, b: b.name, aSel: a.selector, bSel: b.selector,
          overlapX: Math.round(overlapX * 10) / 10, overlapY: Math.round(overlapY * 10) / 10,
        });
      }
    }
  }

  const accName = (el) => {
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      return labelledBy.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').replace(/\s+/g, ' ').trim();
    }
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label').trim();
    if (el.labels && el.labels.length) {
      return [...el.labels].map((lab) => {
        const clone = lab.cloneNode(true);
        clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
        return clone.textContent || '';
      }).join(' ').replace(/\s+/g, ' ').trim();
    }
    return (el.getAttribute('placeholder') || el.textContent || '').replace(/\s+/g, ' ').trim();
  };

  const fields = [...document.querySelectorAll('input:not([type="hidden"]), select, textarea')].filter((el) => {
    const style = getComputedStyle(el);
    return style.display !== 'none' && style.visibility !== 'hidden';
  }).map((el) => ({
    id: el.id || null,
    type: el.getAttribute('type') || el.tagName.toLowerCase(),
    required: el.required || el.getAttribute('aria-required') === 'true',
    accName: accName(el),
    labelled: !!(el.labels?.length || el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.closest('label')),
    selector: cssPath(el),
  }));

  const requiredWithRequiredWord = fields.filter((f) => f.required && /\(required\)/i.test(f.accName));

  const uiButtons = [...document.querySelectorAll('ui-button')].map((host) => {
    const inner = host.querySelector(':scope > a.ui-btn, :scope > button.ui-btn, a, button');
    return {
      hostExpanded: host.getAttribute('aria-expanded'),
      hostControls: host.getAttribute('aria-controls'),
      innerTag: inner?.tagName.toLowerCase() || null,
      innerExpanded: inner?.getAttribute('aria-expanded') || null,
      innerControls: inner?.getAttribute('aria-controls') || null,
      name: (inner?.getAttribute('aria-label') || inner?.textContent || host.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      selector: cssPath(host),
    };
  });
  const hostOwnsExpanded = uiButtons.filter((b) => b.hostExpanded !== null);
  const innerMissingWhenHostHad = uiButtons.filter((b) => b.hostExpanded !== null && b.innerExpanded === null);

  const parseColor = (value) => {
    const m = String(value).match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/);
    if (!m) return null;
    return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] };
  };
  const relLum = ({ r, g, b }) => {
    const f = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const contrastRatio = (fg, bg) => {
    const L1 = relLum(fg);
    const L2 = relLum(bg);
    const lighter = Math.max(L1, L2);
    const darker = Math.min(L1, L2);
    return (lighter + 0.05) / (darker + 0.05);
  };
  const effectiveBg = (el) => {
    let node = el;
    while (node && node !== document.documentElement) {
      const bg = parseColor(getComputedStyle(node).backgroundColor);
      if (bg && bg.a > 0.9) return bg;
      node = node.parentElement;
    }
    return parseColor(getComputedStyle(document.body).backgroundColor) || { r: 255, g: 255, b: 255, a: 1 };
  };

  const smallLabels = [...document.querySelectorAll('body *')].filter((el) => {
    if (!(el instanceof HTMLElement)) return false;
    const text = (el.childNodes.length && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      ? el.textContent.trim() : '';
    if (!text || text.length > 80) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const size = parseFloat(style.fontSize);
    return size > 0 && size <= 11.5;
  }).slice(0, 80).map((el) => {
    const style = getComputedStyle(el);
    const fg = parseColor(style.color);
    const bg = effectiveBg(el);
    const ratio = fg && bg ? Math.round(contrastRatio(fg, bg) * 100) / 100 : null;
    const r = el.getBoundingClientRect();
    return {
      text: el.textContent.replace(/\s+/g, ' ').trim().slice(0, 60),
      selector: cssPath(el),
      fontSize: style.fontSize,
      color: style.color,
      bg: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
      ratio,
      fail: ratio !== null && ratio < 4.5,
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
    };
  });

  const dock = document.querySelector('.phone-dock');
  const dockStyle = dock ? getComputedStyle(dock) : null;
  const dockVisible = !!(dock && dockStyle && dockStyle.display !== 'none' && dockStyle.visibility !== 'hidden');
  const dockRect = dockVisible ? dock.getBoundingClientRect() : null;

  return {
    url: location.href,
    title: document.title,
    h1: document.querySelector('h1')?.textContent?.trim() || null,
    theme: document.documentElement.getAttribute('data-theme'),
    motion: document.documentElement.getAttribute('data-motion'),
    reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
    viewport,
    overflowX,
    scrollWidth: doc.scrollWidth,
    clientWidth: doc.clientWidth,
    skip: skipInfo,
    targetCount: targets.length,
    undersized: undersized.slice(0, 60),
    undersizedCount: undersized.length,
    overlaps: overlaps.slice(0, 30),
    overlapCount: overlaps.length,
    fields,
    unlabeledFields: fields.filter((f) => !f.labelled),
    requiredWithRequiredWord,
    uiButtons: uiButtons.slice(0, 40),
    hostOwnsExpanded,
    innerMissingWhenHostHad,
    smallLabels,
    smallLabelFails: smallLabels.filter((l) => l.fail),
    dock: dockRect ? {
      label: dock.getAttribute('aria-label'),
      text: dock.innerText.replace(/\s+/g, ' ').trim(),
      y: Math.round(dockRect.y),
      h: Math.round(dockRect.height),
      editing: dock.classList.contains('is-editing'),
    } : null,
    bodySnippet: document.body.innerText.replace(/\s+/g, ' ').trim().slice(0, 500),
  };
};

async function measure(page) {
  return page.evaluate(measureFn);
}

async function firstTabSkip(page) {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && active !== document.body) active.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return { ok: false, reason: 'no active element' };
    const r = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      className: String(el.className),
      text: (el.textContent || '').trim().slice(0, 80),
      href: el.getAttribute('href'),
      visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && style.visibility !== 'hidden',
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      outline: style.outline,
      outlineWidth: style.outlineWidth,
      outlineStyle: style.outlineStyle,
      outlineColor: style.outlineColor,
      outlineOffset: style.outlineOffset,
      isSkip: el.classList.contains('skip-link') || /skip to/i.test(el.textContent || ''),
    };
  });
}

async function sampleFocus(page, count = 10) {
  const samples = [];
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && active !== document.body) active.blur();
    document.body.setAttribute('tabindex', '-1');
    document.body.focus();
  });
  for (let i = 0; i < count; i += 1) {
    await page.keyboard.press('Tab');
    const sample = await page.evaluate(() => {
      const el = document.activeElement;
      if (!(el instanceof HTMLElement) || el === document.body) return null;
      const style = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      const width = parseFloat(style.outlineWidth) || 0;
      const visibleOutline = style.outlineStyle !== 'none' && width >= 1.5;
      return {
        tag: el.tagName.toLowerCase(),
        name: (el.getAttribute('aria-label') || el.textContent || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 60),
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
        outlineColor: style.outlineColor,
        visibleOutline,
        inView: r.bottom > 0 && r.top < innerHeight,
        rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      };
    });
    if (sample) samples.push(sample);
  }
  return samples;
}

async function scrollAllToBottom(page) {
  await page.evaluate(async () => {
    const scrollers = [
      document.scrollingElement,
      document.documentElement,
      document.body,
      document.querySelector('#workspace-content'),
      document.querySelector('#main-content'),
      document.querySelector('main'),
      ...document.querySelectorAll('[class*="scroll"], .page, .soundings-page'),
    ].filter(Boolean);
    for (const el of scrollers) {
      try { el.scrollTop = el.scrollHeight; } catch {}
    }
    window.scrollTo(0, document.body.scrollHeight);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  });
  await page.waitForTimeout(250);
}

async function lastRowReachable(page) {
  await scrollAllToBottom(page);
  return page.evaluate(() => {
    const dock = document.querySelector('.phone-dock');
    const dockVisible = dock && getComputedStyle(dock).display !== 'none' && getComputedStyle(dock).visibility !== 'hidden';
    const dockTop = dockVisible ? dock.getBoundingClientRect().top : innerHeight;
    const main = document.querySelector('#workspace-content, #main-content, main') || document.body;
    const candidates = [...main.querySelectorAll('a[href], button, input, select, textarea, [role="button"], li, p, h2, h3, td')].filter((el) => {
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.width > 0;
    });
    const last = candidates.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
    if (!last) return { ok: false, reason: 'no last element' };
    const r = last.getBoundingClientRect();
    const name = (last.getAttribute('aria-label') || last.textContent || last.tagName).replace(/\s+/g, ' ').trim().slice(0, 100);
    return {
      name,
      selector: last.id ? `#${last.id}` : last.tagName.toLowerCase(),
      bottom: Math.round(r.bottom * 10) / 10,
      top: Math.round(r.top * 10) / 10,
      dockTop: Math.round(dockTop * 10) / 10,
      covered: dockVisible && r.bottom > dockTop + 1 && r.top < innerHeight,
      fullyAboveDock: r.bottom <= dockTop + 1,
      visible: r.bottom > 0 && r.top < dockTop,
      lastMainText: (main.innerText || '').trim().split('\n').filter(Boolean).slice(-4),
    };
  });
}

async function applyTextZoom(page) {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
  await page.waitForTimeout(400);
}

async function settle(page, path) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(350);
  if (path.startsWith('/hub')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1800);
  } else if (path.startsWith('/finance') && !path.includes('/vault')) {
    await page.getByText(/Net worth|Unlock|Set up|Vault locked|Create your vault/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1600);
  } else if (path.startsWith('/garage')) {
    await page.locator('[data-garage-state], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/town/clinic')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1600);
  } else if (path.startsWith('/town')) {
    await page.getByText(/Buildings|Town/i).first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/pixels')) {
    await page.locator('.year-grid, [role="grid"], h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/travel') || path.startsWith('/media')) {
    await page.locator('h1').first().waitFor({ timeout: 25000 }).catch(() => {});
    await page.waitForTimeout(1400);
  } else if (path.startsWith('/settings')) {
    await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(900);
  } else if (path.startsWith('/auth/login')) {
    await page.locator('h1').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(600);
  } else {
    await page.waitForTimeout(1000);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
}

async function waitFinanceLoaded(page) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < 30000) {
    last = (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim();
    if (/Net worth/.test(last) && /\$/.test(last) && !/Create your vault|Unlock/.test(last.slice(0, 80))) {
      return { loaded: true, ms: Date.now() - start, snippet: last.slice(0, 400) };
    }
    if (/Create your vault|Unlock to open|Vault locked/.test(last) && Date.now() - start > 4000) {
      return { loaded: false, locked: true, ms: Date.now() - start, snippet: last.slice(0, 400) };
    }
    await page.waitForTimeout(400);
  }
  return { loaded: false, ms: Date.now() - start, snippet: last.slice(0, 400) };
}

async function fillPassphrase(page) {
  const byId = page.locator('#vault-passphrase');
  if (await byId.count()) {
    await byId.fill(passphrase);
    return '#vault-passphrase';
  }
  const labelled = page.getByLabel('Vault passphrase');
  if (await labelled.count()) {
    await labelled.first().fill(passphrase);
    return 'label:Vault passphrase';
  }
  const pw = page.locator('input[type="password"]').first();
  await pw.fill(passphrase);
  return 'input[type=password]';
}

async function ensureVault(page) {
  await settle(page, '/finance');
  const url = page.url();
  const text = await page.locator('body').innerText();
  const result = { startUrl: url, startSnippet: text.replace(/\s+/g, ' ').trim().slice(0, 240) };
  if (url.includes('/vault/setup') || /Create your vault/.test(text)) {
    result.action = 'create';
    const used = await fillPassphrase(page);
    result.passField = used;
    const confirm = page.getByLabel('Confirm passphrase');
    if (await confirm.count()) await confirm.fill(passphrase);
    await shot(page, 'vault-setup');
    await page.getByRole('button', { name: /Create vault/ }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    result.afterUrl = page.url();
  } else if (url.includes('/vault/unlock') || /Vault locked|Unlock to open/i.test(text)) {
    result.action = 'unlock';
    if (!url.includes('/vault/unlock')) {
      const unlock = page.getByRole('link', { name: 'Unlock' }).first();
      if (await unlock.count()) await unlock.click();
      else await page.goto(base + '/finance/vault/unlock', { waitUntil: 'domcontentloaded' });
    }
    await page.locator('#vault-passphrase, input[type="password"]').first().waitFor({ timeout: 20000 });
    result.passField = await fillPassphrase(page);
    await shot(page, 'vault-unlock');
    await page.getByRole('button', { name: 'Unlock', exact: true }).click();
    await page.waitForURL((u) => !u.pathname.includes('/vault/'), { timeout: 120000 });
    result.afterUrl = page.url();
  } else {
    result.action = 'already-open';
  }
  result.finance = await waitFinanceLoaded(page);
  await shot(page, 'vault-after');
  return result;
}

function dialogActions(page) {
  return page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"], ui-dialog, .ui-dialog');
    if (!dialog) return { open: false };
    const buttons = [...dialog.querySelectorAll('button, a[href], ui-button')].map((el) => {
      const control = el.matches('ui-button') ? el.querySelector('button, a') || el : el;
      const r = control.getBoundingClientRect();
      return {
        name: (control.getAttribute('aria-label') || control.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40),
        x: Math.round(r.x * 10) / 10,
        y: Math.round(r.y * 10) / 10,
        w: Math.round(r.width * 10) / 10,
        h: Math.round(r.height * 10) / 10,
        right: Math.round(r.right * 10) / 10,
      };
    }).filter((b) => b.w > 0 && b.h > 0);
    const cancel = buttons.find((b) => /^cancel$/i.test(b.name));
    const commit = buttons.find((b) => /^(save|create|add|confirm|delete|unlock|log)/i.test(b.name) && !/^cancel$/i.test(b.name));
    let adjacent = null;
    if (cancel && commit) {
      const gapX = Math.max(0, Math.max(cancel.x, commit.x) - Math.min(cancel.right, commit.right));
      const sameRow = Math.abs(cancel.y - commit.y) < 12;
      const stacked = Math.abs(cancel.x - commit.x) < 24;
      adjacent = { gapX: Math.round(gapX * 10) / 10, sameRow, stacked, cancel, commit };
    }
    const title = dialog.querySelector('h1, h2, [id$="-title"]')?.textContent?.trim() || null;
    return { open: true, title, buttons, adjacent, role: dialog.getAttribute('role') };
  });
}

async function focusReturn(page, openSelector, closeHow = 'cancel') {
  const invoker = await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!(el instanceof HTMLElement)) return null;
    const control = el.matches('ui-button') ? el.querySelector('button, a') || el : el;
    control.focus();
    return {
      name: (control.getAttribute('aria-label') || control.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      id: control.id || null,
      tag: control.tagName.toLowerCase(),
    };
  }, openSelector);
  await page.locator(openSelector).first().click();
  await page.waitForTimeout(400);
  const opened = await dialogActions(page);
  if (closeHow === 'escape') await page.keyboard.press('Escape');
  else {
    const cancel = page.getByRole('button', { name: 'Cancel', exact: true }).first();
    if (await cancel.count()) await cancel.click();
    else await page.keyboard.press('Escape');
  }
  await page.waitForTimeout(350);
  const after = await page.evaluate(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return null;
    return {
      name: (el.getAttribute('aria-label') || el.textContent || el.id || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      id: el.id || null,
      tag: el.tagName.toLowerCase(),
      dialogOpen: !!document.querySelector('[role="dialog"]'),
    };
  });
  return { invoker, opened, after, returned: !!(invoker && after && (after.name === invoker.name || after.id === invoker.id)) };
}

const screens = [
  ['hub', '/hub'],
  ['finance', '/finance'],
  ['travel', '/travel'],
  ['media', '/media'],
  ['town', '/town'],
  ['clinic', '/town/clinic'],
  ['pixels', '/pixels'],
  ['garage', '/garage'],
  ['settings', '/settings'],
];

try {
  report.session = await sessionStatus();
  report.vault = await vaultStatus();
  if (report.session.status === 401) {
    report.incomplete.push('session 401; fixture reset was allowed but not performed by this reviewer');
  }
  log('session', report.session);
  log('vault', report.vault);

  // Login without cookies
  const loginCtx = await newContext({ cookies: false, viewport: { width: 390, height: 844 }, hasTouch: true });
  const loginPage = await loginCtx.newPage();
  loginPage.on('pageerror', (e) => report.errors.push(`login: ${e.message}`));
  await settle(loginPage, '/auth/login');
  report.viewportMeta = await loginPage.evaluate(() => document.querySelector('meta[name="viewport"]')?.getAttribute('content') || null);
  report.browserZoom = {
    viewport: report.viewportMeta,
    userScalableNo: /user-scalable\s*=\s*no/i.test(report.viewportMeta || ''),
    maximumScale1: /maximum-scale\s*=\s*1(\.0)?\b/i.test(report.viewportMeta || ''),
  };
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await loginPage.setViewportSize({ width: w, height: h });
    await settle(loginPage, '/auth/login');
    report.login[key] = await measure(loginPage);
    report.login[`${key}-skip`] = await firstTabSkip(loginPage);
    report.login[`${key}-focus`] = await sampleFocus(loginPage, 8);
    await shot(loginPage, `login-${key}`);
    await shot(loginPage, `login-${key}-skip`);
  }
  await loginPage.setViewportSize({ width: 390, height: 844 });
  await applyTextZoom(loginPage);
  report.login['390-zoom200'] = await measure(loginPage);
  await shot(loginPage, 'login-390-zoom200');
  await loginCtx.close();
  await save();
  log('login-done');

  const ctx = await newContext({ viewport: { width: 1280, height: 800 }, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => report.errors.push(e.message));
  page.on('dialog', async (d) => { report.lastNativeDialog = d.message(); await d.accept(); });

  report.vaultSetup = await ensureVault(page);
  report.vault = await vaultStatus();
  await save();
  log('vault-ready', report.vaultSetup);

  for (const [name, path] of screens) {
    report.screens[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page, path);
      if (name === 'finance') report.screens[name][`${key}-load`] = await waitFinanceLoaded(page);
      const top = await measure(page);
      await shot(page, `${name}-${key}`);
      const last = await lastRowReachable(page);
      await shot(page, `${name}-${key}-bottom`);
      await page.evaluate(() => window.scrollTo(0, 0));
      const skip = await firstTabSkip(page);
      const focus = await sampleFocus(page, 8);
      report.screens[name][key] = { measure: top, last, skip, focus };
      log('screen', { name, key, undersized: top.undersizedCount, overlaps: top.overlapCount, skip: skip.isSkip, lastCovered: last.covered });
    }
    await save();
  }

  // Dialogs and forms at 390 and 1280
  for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
    await page.setViewportSize({ width: w, height: h });

    await settle(page, '/town/clinic');
    const addWeight = page.getByRole('button', { name: /Add weight/i }).first();
    report.dialogs[`clinic-${key}`] = { hasAdd: await addWeight.count() };
    if (await addWeight.count()) {
      report.dialogs[`clinic-${key}-return`] = await focusReturn(page, 'button:has-text("Add weight"), ui-button:has-text("Add weight")');
      await addWeight.click();
      await page.waitForTimeout(400);
      report.dialogs[`clinic-${key}-open`] = await dialogActions(page);
      report.dialogs[`clinic-${key}-required`] = (await measure(page)).requiredWithRequiredWord;
      report.dialogs[`clinic-${key}-fields`] = (await measure(page)).fields;
      await shot(page, `clinic-dialog-${key}`);
      if (key === '390') {
        const dock = await page.evaluate(() => {
          const d = document.querySelector('.phone-dock');
          return d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null;
        });
        report.dialogs['clinic-390-dock'] = dock;
        await page.setViewportSize({ width: 390, height: 420 });
        await page.waitForTimeout(300);
        report.dialogs['clinic-390-keyboard-proxy'] = await page.evaluate(() => {
          const field = document.querySelector('#health-weight');
          const cancel = [...document.querySelectorAll('button')].find((b) => /^cancel$/i.test((b.textContent || '').trim()));
          const save = [...document.querySelectorAll('button')].find((b) => /^save$/i.test((b.textContent || '').trim()));
          const box = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { top: r.top, bottom: r.bottom, visible: r.bottom > 0 && r.top < innerHeight };
          };
          return { vh: innerHeight, field: box(field), cancel: box(cancel), save: box(save), note: 'viewport shrink proxy; real software keyboard unproven' };
        });
        await shot(page, 'clinic-dialog-390-keyboard-proxy');
        await page.setViewportSize({ width: 390, height: 844 });
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }

    await settle(page, '/garage');
    const addVehicle = page.getByRole('button', { name: /Add vehicle/i }).first();
    const addReading = page.getByRole('button', { name: /Add reading|Update reading/i }).first();
    report.forms[`garage-${key}`] = {
      addVehicle: await addVehicle.count(),
      addReading: await addReading.count(),
      snippet: (await page.locator('body').innerText()).replace(/\s+/g, ' ').trim().slice(0, 300),
    };
    if (await addVehicle.count()) {
      await addVehicle.click();
      await page.waitForTimeout(500);
      report.forms[`garage-${key}-add`] = await measure(page);
      report.dialogs[`garage-add-${key}`] = await dialogActions(page);
      await shot(page, `garage-add-${key}`);
      if (key === '390') {
        const nameField = page.getByLabel(/name/i).first();
        if (await nameField.count()) {
          await nameField.click();
          await page.waitForTimeout(300);
          report.forms['garage-390-editing-dock'] = await page.evaluate(() => {
            const d = document.querySelector('.phone-dock');
            return d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null;
          });
          await shot(page, 'garage-add-390-editing');
        }
      }
      const cancel = page.getByRole('button', { name: 'Cancel', exact: true }).first();
      if (await cancel.count()) await cancel.click();
      else await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      const discard = page.getByRole('button', { name: /Discard|Leave|Confirm/i }).first();
      if (await discard.count()) await discard.click().catch(() => {});
    } else if (await addReading.count()) {
      await addReading.click();
      await page.waitForTimeout(500);
      report.forms[`garage-${key}-reading`] = await measure(page);
      await shot(page, `garage-reading-${key}`);
      if (key === '390') {
        const field = page.locator('input').first();
        if (await field.count()) await field.click();
        await page.waitForTimeout(300);
        report.forms['garage-390-editing-dock'] = await page.evaluate(() => {
          const d = document.querySelector('.phone-dock');
          return d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null;
        });
        await shot(page, 'garage-reading-390-editing');
      }
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }

    await settle(page, '/travel');
    const plan = page.getByRole('link', { name: /Plan|Add trip|New trip/i }).first();
    const planBtn = page.getByRole('button', { name: /Plan|Add trip|New trip/i }).first();
    report.forms[`travel-${key}`] = { planLink: await plan.count(), planBtn: await planBtn.count() };
    if (await planBtn.count()) await planBtn.click();
    else if (await plan.count()) await plan.click();
    else await page.goto(base + '/travel/plan', { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(800);
    report.forms[`travel-${key}-plan`] = await measure(page);
    await shot(page, `travel-plan-${key}`);
    if (key === '390') {
      const dest = page.locator('input, textarea').first();
      if (await dest.count()) {
        await dest.click();
        await page.waitForTimeout(300);
        report.forms['travel-390-editing-dock'] = await page.evaluate(() => {
          const d = document.querySelector('.phone-dock');
          return d ? { text: d.innerText.replace(/\s+/g, ' ').trim(), label: d.getAttribute('aria-label'), editing: d.classList.contains('is-editing') } : null;
        });
        await shot(page, 'travel-plan-390-editing');
      }
    }

    await settle(page, '/media');
    const addMedia = page.getByRole('button', { name: /Add|Manual/i }).first();
    report.forms[`media-${key}`] = { add: await addMedia.count() };
    if (await addMedia.count()) {
      report.dialogs[`media-${key}-return`] = await focusReturn(page, 'button:has-text("Add"), ui-button:has-text("Add")').catch((e) => ({ error: String(e) }));
      await addMedia.click().catch(() => {});
      await page.waitForTimeout(500);
      report.dialogs[`media-${key}-open`] = await dialogActions(page);
      await shot(page, `media-add-${key}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    await save();
  }

  // Hub pins and pixels year cells specifically
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/hub');
  report.screens.hub.pins390 = await page.evaluate(() => {
    return [...document.querySelectorAll('a, button')].filter((el) => /^(Holdings|Trips|Library|Activity)$/i.test((el.textContent || '').trim())).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, selector: el.id ? `#${el.id}` : el.className };
    });
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/hub');
  report.screens.hub.pins1280 = await page.evaluate(() => {
    return [...document.querySelectorAll('a, button')].filter((el) => /^(Holdings|Trips|Library|Activity)$/i.test((el.textContent || '').trim())).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: el.textContent.trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 };
    });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/pixels');
  report.screens.pixels.yearCells390 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.year-grid button, .year-grid [role="gridcell"], [data-pixels-year] button, button.year-cell, .pixels-year button')];
    const fallback = cells.length ? cells : [...document.querySelectorAll('button')].filter((b) => /^\d{1,2}$/.test((b.textContent || '').trim()) || /January|February|day/i.test(b.getAttribute('aria-label') || ''));
    return fallback.slice(0, 12).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, selector: el.className };
    });
  });
  await shot(page, 'pixels-390-year');
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/pixels');
  report.screens.pixels.yearCells1280 = await page.evaluate(() => {
    const cells = [...document.querySelectorAll('.year-grid button, .year-grid [role="gridcell"], button.year-cell, .pixels-year button')];
    const fallback = cells.length ? cells : [...document.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') || '').length > 0).slice(0, 20);
    return fallback.slice(0, 12).map((el) => {
      const r = el.getBoundingClientRect();
      return { name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10, selector: String(el.className).slice(0, 60) };
    });
  });
  await shot(page, 'pixels-1280-year');

  // Town overlaps
  await page.setViewportSize({ width: 390, height: 844 });
  await settle(page, '/town');
  report.screens.town.overlaps390 = (await measure(page)).overlaps;
  await shot(page, 'town-390-remeasure');

  // aria-expanded live on dock and ui-button
  report.ariaExpanded.dock390 = await page.evaluate(() => {
    return [...document.querySelectorAll('.phone-dock button')].map((b) => ({
      name: b.textContent.trim(),
      expanded: b.getAttribute('aria-expanded'),
      controls: b.getAttribute('aria-controls'),
    }));
  });
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page, '/hub');
  report.ariaExpanded.uiButtonHub = (await measure(page)).uiButtons;
  report.ariaExpanded.hostOwnsExpandedHub = (await measure(page)).hostOwnsExpanded;
  const apps = page.locator('ui-button[aria-expanded], button[aria-expanded], [aria-expanded]').first();
  report.ariaExpanded.sample = await page.evaluate(() => {
    return [...document.querySelectorAll('[aria-expanded]')].slice(0, 25).map((el) => ({
      tag: el.tagName.toLowerCase(),
      name: (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 50),
      expanded: el.getAttribute('aria-expanded'),
      inner: el.tagName.toLowerCase() === 'ui-button'
        ? el.querySelector('button, a')?.getAttribute('aria-expanded')
        : null,
    }));
  });
  await save();

  // 200% text
  for (const [name, path] of screens) {
    report.zoom200[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      await page.setViewportSize({ width: w, height: h });
      await settle(page, path);
      if (name === 'finance') await waitFinanceLoaded(page);
      await applyTextZoom(page);
      const m = await measure(page);
      const last = await lastRowReachable(page);
      await shot(page, `${name}-${key}-zoom200`);
      report.zoom200[name][key] = {
        overflowX: m.overflowX,
        undersizedCount: m.undersizedCount,
        undersized: m.undersized.slice(0, 20),
        overlaps: m.overlaps.slice(0, 15),
        overlapCount: m.overlapCount,
        last,
        skip: m.skip,
      };
    }
    await save();
  }

  // keyboard-only sample
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [name, path] of screens) {
    await settle(page, path);
    if (name === 'finance') await waitFinanceLoaded(page);
    report.keyboard[name] = {
      skip: await firstTabSkip(page),
      focus: await sampleFocus(page, 12),
    };
    await shot(page, `${name}-390-keyboard`);
  }
  await save();

  // reduced motion
  await ctx.close();
  const motionCtx = await newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: 'reduce' });
  const motionPage = await motionCtx.newPage();
  motionPage.on('pageerror', (e) => report.errors.push(`motion: ${e.message}`));
  await ensureVault(motionPage);
  for (const [name, path] of [['hub', '/hub'], ['clinic', '/town/clinic'], ['town', '/town'], ['pixels', '/pixels']]) {
    await settle(motionPage, path);
    const durations = await motionPage.evaluate(() => {
      const samples = [...document.querySelectorAll('button, a, .ui-dialog, .phone-dock, *')].slice(0, 40).map((el) => {
        const s = getComputedStyle(el);
        return { tag: el.tagName.toLowerCase(), transition: s.transitionDuration, animation: s.animationDuration };
      });
      return {
        match: matchMedia('(prefers-reduced-motion: reduce)').matches,
        dataMotion: document.documentElement.getAttribute('data-motion'),
        nonzero: samples.filter((s) => {
          const t = parseFloat(s.transition) || 0;
          const a = parseFloat(s.animation) || 0;
          return t > 0.001 || a > 0.001;
        }).slice(0, 15),
      };
    });
    report.reducedMotion[name] = durations;
    await shot(motionPage, `${name}-390-reduced-motion`);
  }
  await settle(motionPage, '/town/clinic');
  const addW = motionPage.getByRole('button', { name: /Add weight/i }).first();
  if (await addW.count()) {
    const t0 = Date.now();
    await addW.click();
    await motionPage.locator('[role="dialog"]').first().waitFor({ timeout: 5000 }).catch(() => {});
    report.reducedMotion.clinicDialogMs = Date.now() - t0;
    report.reducedMotion.clinicDialog = await dialogActions(motionPage);
    await shot(motionPage, 'clinic-dialog-390-reduced-motion');
  }
  await motionCtx.close();
  await save();

  // dark theme
  const darkCtx = await newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, theme: 'dark', colorScheme: 'dark' });
  const darkPage = await darkCtx.newPage();
  darkPage.on('pageerror', (e) => report.errors.push(`dark: ${e.message}`));
  await ensureVault(darkPage);
  report.dark.screens = {};
  for (const [name, path] of [...screens, ['login', '/auth/login']]) {
    report.dark.screens[name] = {};
    for (const [w, h, key] of [[390, 844, '390'], [1280, 800, '1280']]) {
      if (name === 'login') {
        // keep cookies; login may redirect. still measure.
      }
      await darkPage.setViewportSize({ width: w, height: h });
      await settle(darkPage, path);
      if (name === 'finance') await waitFinanceLoaded(darkPage);
      const m = await measure(darkPage);
      const skip = await firstTabSkip(darkPage);
      await shot(darkPage, `${name}-${key}-dark`);
      report.dark.screens[name][key] = {
        theme: m.theme,
        overflowX: m.overflowX,
        skip,
        undersizedCount: m.undersizedCount,
        smallLabelFails: m.smallLabelFails,
        bodySnippet: m.bodySnippet.slice(0, 200),
      };
    }
  }
  report.contrast11.darkFinance = report.dark.screens.finance;
  await darkCtx.close();

  // light contrast 11px on finance home
  const lightCtx = await newContext({ viewport: { width: 1280, height: 800 } });
  const lightPage = await lightCtx.newPage();
  await ensureVault(lightPage);
  await settle(lightPage, '/finance');
  await waitFinanceLoaded(lightPage);
  const lightM = await measure(lightPage);
  report.contrast11.finance1280 = { smallLabels: lightM.smallLabels, fails: lightM.smallLabelFails };
  await shot(lightPage, 'finance-1280-contrast');
  await lightPage.setViewportSize({ width: 390, height: 844 });
  await settle(lightPage, '/finance');
  await waitFinanceLoaded(lightPage);
  const light390 = await measure(lightPage);
  report.contrast11.finance390 = { smallLabels: light390.smallLabels, fails: light390.smallLabelFails };
  report.requiredNames.clinic = null;
  await settle(lightPage, '/town/clinic');
  const add = lightPage.getByRole('button', { name: /Add weight/i }).first();
  if (await add.count()) {
    await add.click();
    await lightPage.waitForTimeout(400);
    const cm = await measure(lightPage);
    report.requiredNames.clinic = { fields: cm.fields, requiredWithRequiredWord: cm.requiredWithRequiredWord };
    await shot(lightPage, 'clinic-required-names');
    await lightPage.keyboard.press('Escape');
  }
  await settle(lightPage, '/auth/login');
  // may redirect if session cookies present
  report.requiredNames.loginAttempt = { url: lightPage.url(), fields: (await measure(lightPage)).fields };
  await lightCtx.close();

  report.finishedAt = new Date().toISOString();
  await save();
  log('done');
} catch (err) {
  report.errors.push(String(err && err.stack || err));
  report.incomplete.push(`audit threw: ${err}`);
  await save();
  console.error(err);
  process.exitCode = 1;
} finally {
  await browser.close();
}
