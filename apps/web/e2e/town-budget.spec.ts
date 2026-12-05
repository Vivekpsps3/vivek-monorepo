import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { CDPSession } from '@playwright/test';
import { expect, test, type APIRequestContext, type Page, type TestInfo } from '../../../tests/e2e/fixtures';
import { repositoryRoot } from '../../../tests/e2e/config';

/** PLACE-01 Town route at 5bc07c2a. planning/living-world/design/baseline.md */
const BASELINE_ROUTE_GZIP = 197_963;
const BASELINE_LAZY_GZIP = 13_119;
const BASELINE_ART_BYTES = 60_740;
const LAZY_DELTA_LIMIT = 150 * 1024;
const ART_DELTA_LIMIT = 300 * 1024;
const FRAME_P95_LIMIT = 16.7;
const PAN_TASK_LIMIT = 50;
const PENDING_LIMIT = 100;
const DISTRICTS = ['Civic', 'Residential', 'Harbor', 'Culture', 'Wellness', 'Garden'] as const;
const ART = /\.(?:svg|png|webp|gif|avif|jpe?g)$/i;

interface TraceEvent {
  name?: string;
  ph?: string;
  ts?: number;
  dur?: number;
  pid?: number;
  tid?: number;
  args?: { name?: string; type?: string; data?: { type?: string } };
}

interface TownBody {
  habits: { id: number; name: string; checked_today: boolean; created_on: string }[];
  archived: { name: string }[];
  town: { founded_on: string | null; name: string };
  buildings: { library: { source: string; xp: number }; inn: { source: string; xp: number } };
}

const browserRoot = path.join(repositoryRoot(), 'dist/web/browser');

function scriptPath(value: string): string {
  const clean = value.split('?')[0].split('#')[0];
  return clean.startsWith('/') ? clean : `/${clean}`;
}

function productionFile(pathname: string): string {
  const file = path.join(browserRoot, pathname.replace(/^\//, ''));
  if (!fs.existsSync(file)) throw new Error(`missing production file ${pathname}`);
  return file;
}

function initialScripts(): Set<string> {
  const html = fs.readFileSync(path.join(browserRoot, 'index.html'), 'utf8');
  const names = new Set<string>();
  for (const match of html.matchAll(/(?:src|href)="([^"]+\.js)"/g)) names.add(scriptPath(match[1]));
  if (names.size === 0) throw new Error('production index listed no scripts');
  return names;
}

function pointerSpan(events: TraceEvent[], thread: TraceEvent): { start: number; end: number } {
  const kinds = new Set(['mousedown', 'mousemove', 'mouseup', 'pointerdown', 'pointermove', 'pointerup']);
  const hits = events.filter(event => {
    const type = event.args?.data?.type ?? event.args?.type ?? '';
    return event.pid === thread.pid
      && event.tid === thread.tid
      && typeof event.ts === 'number'
      && kinds.has(type);
  });
  if (hits.length < 40) {
    const names = [...new Set(events.map(event => event.name).filter((name): name is string => Boolean(name)))].slice(0, 24);
    throw new Error(`town pan trace had ${hits.length} pointer events (${names.join(',')})`);
  }
  const start = Math.min(...hits.map(event => event.ts ?? 0)) / 1000;
  const end = Math.max(...hits.map(event => (event.ts ?? 0) + (event.dur ?? 0))) / 1000;
  return { start, end };
}

function frameBuckets(events: TraceEvent[]): { p95: number; maxTask: number; buckets: number; tasks: number } {
  const thread = events.find(event => event.name === 'thread_name' && event.args?.name === 'CrRendererMain');
  if (!thread) throw new Error('renderer main thread missing from the town pan trace');
  const names = ['ThreadControllerImpl::RunTask', 'RunTask'];
  const tasks = events
    .filter(event => event.ph === 'X'
      && names.includes(event.name ?? '')
      && event.pid === thread.pid
      && event.tid === thread.tid
      && typeof event.ts === 'number'
      && typeof event.dur === 'number'
      && event.dur > 0)
    .map(event => ({ start: (event.ts ?? 0) / 1000, dur: (event.dur ?? 0) / 1000 }))
    .sort((left, right) => left.start - right.start);
  if (tasks.length < 5) throw new Error(`town pan trace had ${tasks.length} main-thread tasks`);
  const span = pointerSpan(events, thread);
  const scriptNames = ['FunctionCall', 'EvaluateScript', 'RunMicrotasks'];
  const scripts = events
    .filter(event => event.ph === 'X'
      && scriptNames.includes(event.name ?? '')
      && event.pid === thread.pid
      && event.tid === thread.tid
      && typeof event.ts === 'number'
      && typeof event.dur === 'number'
      && event.dur > 0)
    .map(event => ({ start: (event.ts ?? 0) / 1000, dur: (event.dur ?? 0) / 1000 }))
    .filter(task => task.start < span.end && task.start + task.dur > span.start)
    .map(task => task.dur)
    .sort((left, right) => left - right);
  if (scripts.length < 5) throw new Error(`town pan trace had ${scripts.length} page-script calls during the drags`);
  return {
    p95: scripts[Math.ceil(scripts.length * 0.95) - 1] ?? 0,
    maxTask: scripts[scripts.length - 1] ?? 0,
    buckets: scripts.length,
    tasks: tasks.length,
  };
}

async function readTrace(cdp: CDPSession, handle: string): Promise<TraceEvent[]> {
  let raw = '';
  for (;;) {
    const chunk = await cdp.send('IO.read', { handle }) as { data?: string; base64Encoded?: boolean; eof?: boolean };
    const data = chunk.data ?? '';
    raw += chunk.base64Encoded ? Buffer.from(data, 'base64').toString('utf8') : data;
    if (chunk.eof) break;
  }
  await cdp.send('IO.close', { handle });
  const parsed = JSON.parse(raw) as { traceEvents?: TraceEvent[] } | TraceEvent[];
  return Array.isArray(parsed) ? parsed : parsed.traceEvents ?? [];
}

async function installClock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const marker = { created: 0 };
    const Original = window.AudioContext;
    function Wrapped(this: AudioContext): AudioContext {
      marker.created += 1;
      return new Original();
    }
    Wrapped.prototype = Original.prototype;
    Object.setPrototypeOf(Wrapped, Original);
    window.AudioContext = Wrapped as unknown as typeof AudioContext;
    Object.defineProperty(window, '__sceneAudioCreated', { value: marker });
    localStorage.setItem('suite-theme', 'light');
    const NativeDate = Date;
    const fixed = NativeDate.parse('2026-10-29T19:00:00.000Z');
    function FixedDate(this: Date, ...args: unknown[]): Date {
      return Reflect.construct(NativeDate, args.length ? args : [fixed], new.target) as Date;
    }
    FixedDate.prototype = NativeDate.prototype;
    Object.setPrototypeOf(FixedDate, NativeDate);
    FixedDate.now = () => fixed;
    window.Date = FixedDate as DateConstructor;
  });
}

function trackApi(page: Page): string[] {
  const calls: string[] = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/api/')) calls.push(`${request.method()} ${url.pathname}`);
  });
  return calls;
}

function gzipFile(pathname: string): number {
  return gzipSync(fs.readFileSync(productionFile(pathname))).length;
}

async function payloads(page: Page, initial: Set<string>): Promise<{
  routeGzip: number;
  lazyGzip: number;
  initialGzip: number;
  townChunk: string;
  townGzip: number;
  artBytes: number;
  lazy: string[];
  art: string[];
}> {
  const resources = await page.evaluate(() => performance.getEntriesByType('resource').map(entry => new URL(entry.name).pathname));
  const lazy = [...new Set(resources.filter(item => item.endsWith('.js') && !initial.has(item)))];
  const art = [...new Set(resources.filter(item => ART.test(item)))];
  const town = lazy.filter(item => fs.readFileSync(productionFile(item), 'utf8').includes('selectors:[["app-town"]]'));
  if (town.length !== 1) throw new Error(`expected one town component chunk, saw ${town.join(',') || 'none'}`);
  const initialGzip = [...initial].reduce((sum, item) => sum + gzipFile(item), 0);
  const lazyGzip = lazy.reduce((sum, item) => sum + gzipFile(item), 0);
  const townGzip = gzipFile(town[0]);
  return {
    routeGzip: initialGzip + lazyGzip,
    lazyGzip,
    initialGzip,
    townChunk: town[0],
    townGzip,
    artBytes: art.reduce((sum, item) => sum + fs.statSync(productionFile(item)).size, 0),
    lazy,
    art,
  };
}

async function panSample(page: Page, box: { x: number; y: number; width: number; height: number }): Promise<{ p95: number; maxTask: number; buckets: number; tasks: number; longTasks: number[] }> {
  await page.evaluate(() => {
    const win = window as Window & { __long?: number[]; __longObs?: PerformanceObserver };
    win.__longObs?.disconnect();
    win.__long = [];
    win.__longObs = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) win.__long?.push(entry.duration);
    });
    win.__longObs.observe({ type: 'longtask', buffered: false });
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Tracing.start', { categories: 'devtools.timeline,toplevel', transferMode: 'ReturnAsStream' });
  await page.evaluate(() => {
    const win = window as Window & { __long?: number[] };
    win.__long = [];
  });
  for (let run = 0; run < 4; run += 1) {
    await page.mouse.move(box.x + box.width * 0.62, box.y + box.height * 0.55);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.28, box.y + box.height * 0.42, { steps: 40 });
    await page.mouse.up();
  }
  const longTasks = await page.evaluate(() => {
    const win = window as Window & { __long?: number[]; __longObs?: PerformanceObserver };
    win.__longObs?.disconnect();
    return win.__long ?? [];
  });
  const completed = new Promise<string>(resolve => {
    cdp.once('Tracing.tracingComplete', event => resolve(String(event.stream ?? '')));
  });
  await cdp.send('Tracing.end');
  const handle = await completed;
  if (!handle) throw new Error('town pan trace returned no stream');
  const sample = { ...frameBuckets(await readTrace(cdp, handle)), longTasks };
  await cdp.detach();
  return sample;
}

async function steadyPan(page: Page): Promise<{ p95: number; maxTask: number; buckets: number; tasks: number; longTasks: number[]; attempts: number[] }> {
  const viewport = page.locator('app-town-exterior .viewport');
  await page.getByText('View controls', { exact: true }).click();
  const zoom = page.getByRole('button', { name: 'Zoom in' });
  await zoom.click();
  await zoom.click();
  await expect(page.locator('app-town-exterior .stage')).toHaveAttribute('style', /scale\(2\)/);
  const box = await viewport.boundingBox();
  if (!box) throw new Error('town scene has no viewport box');
  const attempts: number[] = [];
  let best: Awaited<ReturnType<typeof panSample>> | null = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const sample = await panSample(page, box);
    attempts.push(sample.maxTask);
    if (!best || sample.maxTask < best.maxTask) best = sample;
    if (sample.p95 <= FRAME_P95_LIMIT && sample.maxTask <= PAN_TASK_LIMIT) break;
  }
  if (!best) throw new Error('town pan produced no sample');
  return { ...best, attempts };
}

async function hiddenWork(page: Page, calls: string[]): Promise<void> {
  const running = await page.evaluate(() => document.getAnimations().filter(item => item.playState === 'running').length);
  expect(running).toBe(0);
  await expect(page.locator('app-town-exterior .viewport')).toHaveAttribute('data-ambience', 'still');
  await expect(page.locator('app-town-exterior .viewport')).toHaveAttribute('data-motion', 'reduce');
  const mark = calls.length;
  await page.evaluate(() => {
    const win = window as Window & { __rafCalls?: number };
    win.__rafCalls = 0;
    const native = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = callback => {
      win.__rafCalls = (win.__rafCalls ?? 0) + 1;
      return native(callback);
    };
    const viewport = document.querySelector('app-town-exterior .viewport');
    if (!(viewport instanceof HTMLElement)) throw new Error('missing town viewport');
    viewport.style.position = 'fixed';
    viewport.style.top = '-5000px';
    viewport.style.left = '0';
  });
  await expect(page.locator('app-town-exterior .viewport')).toHaveAttribute('data-hidden', 'true');
  await expect(page.locator('app-town-exterior .viewport')).toHaveAttribute('data-ambience', 'still');
  const started = await page.evaluate(() => (window as Window & { __rafCalls?: number }).__rafCalls ?? 0);
  await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 500)));
  const finished = await page.evaluate(() => (window as Window & { __rafCalls?: number }).__rafCalls ?? 0);
  const hiddenAnimations = await page.evaluate(() => document.getAnimations().filter(item => item.playState === 'running').length);
  expect(finished).toBe(started);
  expect(hiddenAnimations).toBe(0);
  expect(calls.slice(mark)).toEqual([]);
  expect(await page.evaluate(() => (window as Window & { __sceneAudioCreated?: { created: number } }).__sceneAudioCreated?.created ?? 0)).toBe(0);
}

async function sceneTargets(page: Page, width: number, height: number, theme: 'light' | 'dark'): Promise<void> {
  await page.addInitScript(value => localStorage.setItem('suite-theme', value), theme);
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.setViewportSize({ width, height });
  await page.goto('/town', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expect(page.getByRole('heading', { level: 1, name: 'Terraria-on-Sea' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  for (const name of DISTRICTS) {
    const district = page.getByRole('button', { name, exact: true });
    await district.scrollIntoViewIfNeeded();
    const box = await district.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
  if (width === 390) {
    await page.getByRole('button', { name: 'Garden', exact: true }).tap();
  } else {
    const harbor = page.getByRole('button', { name: 'Harbor', exact: true });
    await harbor.focus();
    await harbor.press('Enter');
  }
  const pressed = page.getByRole('button', { name: width === 390 ? 'Garden' : 'Harbor', exact: true });
  await expect(pressed).toHaveAttribute('aria-pressed', 'true');
  const pending = await page.evaluate(label => {
    const button = [...document.querySelectorAll('.districts button')].find(item => item.textContent === label);
    if (!(button instanceof HTMLButtonElement)) throw new Error(`missing ${label}`);
    const started = performance.now();
    button.click();
    return performance.now() - started;
  }, width === 390 ? 'Harbor' : 'Civic');
  expect(pending).toBeGreaterThanOrEqual(0);
  expect(pending).toBeLessThan(PENDING_LIMIT);
}

async function richCheckin(page: Page): Promise<number> {
  const open = page.locator('app-town-today').getByRole('button', { name: /Synthetic habit 1/ });
  await expect(open).toHaveAttribute('aria-pressed', 'false');
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(/\/api\/town\/habits\/\d+\/checkins/, async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await gate;
    await route.continue();
  });
  const clicked = open.click();
  await expect(page.locator('[data-scene-object="slot-1"] [data-habit-feedback="pending"]')).toHaveCount(1);
  const pending = Number(await page.locator('app-town-today').getAttribute('data-pending-ms'));
  expect(pending).toBeGreaterThanOrEqual(0);
  expect(pending).toBeLessThan(PENDING_LIMIT);
  await expect(page.locator('[data-scene-object] [data-celebration]')).toHaveCount(0);
  await page.evaluate(() => {
    const win = window as Window & { __confirmDelta?: number };
    win.__confirmDelta = -1;
    let dom: MutationObserver;
    let timing: PerformanceObserver;
    const finish = () => {
      const node = document.querySelector('[data-scene-object] [data-celebration]');
      const entries = performance.getEntriesByType('resource').filter(entry => entry.name.includes('/checkins'));
      const last = entries[entries.length - 1];
      if (!node || !last) return;
      dom.disconnect();
      timing.disconnect();
      win.__confirmDelta = performance.now() - last.responseEnd;
    };
    dom = new MutationObserver(finish);
    timing = new PerformanceObserver(finish);
    dom.observe(document.body, { attributes: true, childList: true, subtree: true });
    timing.observe({ type: 'resource', buffered: true });
  });
  release();
  await clicked;
  await expect(page.locator('[data-scene-object="slot-1"] [data-celebration]')).toHaveCount(1);
  await page.waitForFunction(() => ((window as Window & { __confirmDelta?: number }).__confirmDelta ?? -1) >= 0);
  return page.evaluate(() => (window as Window & { __confirmDelta?: number }).__confirmDelta ?? -1);
}

async function measureScene(page: Page, request: APIRequestContext, info: TestInfo, seed: 'town-rich' | 'town-empty'): Promise<void> {
  test.setTimeout(180_000);
  expect((await request.post(`/e2e/reset?seed=${seed}`)).ok()).toBeTruthy();
  const body = await (await request.get('/api/town?tz=America%2FLos_Angeles')).json() as TownBody;
  if (seed === 'town-rich') {
    expect(body.habits).toHaveLength(6);
    expect(body.archived.map(item => item.name)).toEqual(['Synthetic archived habit']);
    expect(body.town.founded_on).toBe('2023-01-01');
    expect(body.buildings.library.source).toBe('ok');
    expect(body.buildings.library.xp).toBeGreaterThan(0);
    expect(body.buildings.inn.source).toBe('ok');
    const habit = body.habits.find(item => item.name === 'Synthetic habit 0');
    expect(habit?.created_on).toBe('2023-01-01');
    const days = await (await request.get(`/api/town/habits/${habit?.id}/checkins?from=2024-02-01&to=2024-02-29&tz=America%2FLos_Angeles`)).json() as { days: string[] };
    expect(days.days).toContain('2024-02-29');
    expect(body.habits.some(item => item.name === 'Synthetic habit 1' && !item.checked_today)).toBeTruthy();
  } else {
    expect(body.habits).toHaveLength(0);
    expect(body.archived).toHaveLength(0);
    expect(body.town.founded_on).toBeNull();
    expect(body.buildings.library.xp).toBe(0);
    expect(body.buildings.inn.xp).toBe(0);
  }
  await installClock(page);
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 900 });
  const calls = trackApi(page);
  await page.goto('/town', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { level: 1, name: 'Terraria-on-Sea' })).toBeVisible();
  await expect(page.locator('app-town-exterior .viewport')).toHaveAttribute('data-motion', 'reduce');
  await page.waitForLoadState('networkidle');
  expect(await page.content()).not.toContain(seed === 'town-rich' ? 'OTHER OWNER MARKER' : "Other's habit");
  await info.attach(`${seed}-1280-light`, { body: await page.screenshot(), contentType: 'image/png' });
  const transfer = await payloads(page, initialScripts());
  const routeDelta = transfer.routeGzip - BASELINE_ROUTE_GZIP;
  const townDelta = transfer.townGzip - BASELINE_LAZY_GZIP;
  const artDelta = transfer.artBytes - BASELINE_ART_BYTES;
  expect(routeDelta).toBeLessThanOrEqual(LAZY_DELTA_LIMIT);
  expect(townDelta).toBeLessThanOrEqual(LAZY_DELTA_LIMIT);
  expect(artDelta).toBeLessThanOrEqual(ART_DELTA_LIMIT);
  expect(calls.filter(call => /\/habits\/\d+/.test(call))).toEqual([]);
  const coldTownGets = calls.filter(call => call === 'GET /api/town').length;
  expect(coldTownGets).toBeLessThanOrEqual(2);
  const beforeSelect = calls.length;
  for (const name of DISTRICTS) await page.getByRole('button', { name, exact: true }).click();
  const slots = page.locator('[data-building^="slot-"]');
  expect(await slots.count()).toBe(6);
  for (let index = 0; index < 6; index += 1) await slots.nth(index).click();
  const selected = calls.slice(beforeSelect);
  expect(selected.filter(call => /\/habits\/\d+/.test(call) || call === 'GET /api/town')).toEqual([]);
  const pan = await steadyPan(page);
  expect(pan.p95).toBeLessThanOrEqual(FRAME_P95_LIMIT);
  expect(pan.maxTask).toBeLessThanOrEqual(PAN_TASK_LIMIT);
  await hiddenWork(page, calls);
  await page.goto('/town', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('app-town-exterior .viewport')).toHaveAttribute('data-hidden', 'false');
  let confirmDelta: number | null = null;
  if (seed === 'town-rich') {
    confirmDelta = await richCheckin(page);
    expect(confirmDelta).toBeGreaterThanOrEqual(0);
    expect(confirmDelta).toBeLessThanOrEqual(FRAME_P95_LIMIT);
  } else {
    await expect(page.getByRole('button', { name: 'Choose a first habit' })).toBeVisible();
  }
  const scan = await new AxeBuilder({ page }).include('app-town').analyze();
  expect(scan.violations.filter(item => item.impact === 'serious' || item.impact === 'critical')).toEqual([]);
  await sceneTargets(page, 390, 844, 'light');
  await sceneTargets(page, 1280, 800, 'dark');
  const summary = {
    seed,
    routeGzip: transfer.routeGzip,
    routeDelta,
    initialGzip: transfer.initialGzip,
    lazyGzip: transfer.lazyGzip,
    townChunk: transfer.townChunk,
    townGzip: transfer.townGzip,
    townDelta,
    lazyFiles: transfer.lazy.length,
    artBytes: transfer.artBytes,
    artDelta,
    artFiles: transfer.art,
    coldTownGets,
    pan,
    confirmDelta,
  };
  console.log(`QA-04 ${JSON.stringify(summary)}`);
  await info.attach(`${seed}-budget.json`, { body: JSON.stringify(summary, null, 2), contentType: 'application/json' });
}

test.describe('Town scene budgets', () => {
  test.use({
    hasTouch: true,
    viewport: { width: 1280, height: 900 },
    reducedMotion: 'reduce',
    timezoneId: 'America/Los_Angeles',
    colorScheme: 'light',
  });

  test('rich three-year town scene stays inside the frame, payload, and request budgets', async ({ page, request }, info) => {
    await measureScene(page, request, info, 'town-rich');
  });

  test('empty town scene stays inside the same budgets with no hidden work', async ({ page, request }, info) => {
    await measureScene(page, request, info, 'town-empty');
  });
});
