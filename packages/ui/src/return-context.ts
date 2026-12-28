import { Location } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { safeNextPathFrom } from './after-auth';
import { SESSION_CONTEXT } from './session-context';

const spendingTabs = ['activity', 'calendar', 'review', 'imports', 'spend', 'pay'];
const financeTasks = ['backup', 'restore', 'passphrase'];
const treasuryTabs = ['hall', 'gallery', 'study'];
const flag = ['1'];
const hubSources = ['', 'travel', 'media', 'travel,media', 'media,travel'];
const recordId = (value: string) => /^[1-9]\d{0,15}$/.test(value) && Number.isSafeInteger(Number(value));
const month = (value: string) => /^(?!0000)\d{4}-(?:0[1-9]|1[0-2])$/.test(value);

function isIsoMondayDate(value: string): boolean {
  if (!isReturnDate(value)) return false;
  return new Date(`${value}T00:00:00Z`).getUTCDay() === 1;
}

export function isReturnDate(value: string): boolean {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

type Coordinate = readonly string[] | ((value: string) => boolean | string);

const compensationRange = {
  year: (value: string) => value === 'all' || value === 'custom' || /^(?!0000)\d{4}$/.test(value),
  start: isReturnDate, end: isReturnDate,
  compensation_start: isReturnDate, compensation_end: isReturnDate,
};

const townFurniture = {
  item: (value: string) => /^[a-z][a-z0-9-]{0,39}$/.test(value),
  part: ['day', 'night'],
};

const destinations: Readonly<Record<string, Readonly<Record<string, Coordinate>>>> = {
  '/finance': {},
  '/finance/embed': {},
  '/finance/have': { t: ['sheet', 'balance', 'assets', 'liabilities', 'holdings', ...treasuryTabs], entry: ['town'] },
  '/finance/spending': {
    t: spendingTabs, v: ['all', 'income', 'spending'], month: value => value === 'all' || month(value),
    date: isReturnDate, from: isReturnDate, through: isReturnDate, pixelsDay: isReturnDate,
    periodStart: isReturnDate, periodEnd: isReturnDate, priorStart: isReturnDate, priorEnd: isReturnDate, add: flag, receipts: flag,
  },
  '/finance/imports': { start: ['bank', 'fidelity', 'activity-export', 'holdings-export'] },
  '/finance/bills': {
    kind: ['all', 'bill', 'subscription'], status: ['all', 'active', 'inactive'], order: ['latest', 'soonest'],
  },
  '/finance/pay': { month, history: flag, ...compensationRange },
  '/finance/income': { month, history: flag, ...compensationRange },
  '/finance/recurring': {
    t: ['income', 'spend', 'pay', 'bills', 'subs', 'compensation'], month, history: flag, ...compensationRange,
    kind: ['all', 'bill', 'subscription'], status: ['all', 'active', 'inactive'], order: ['latest', 'soonest'],
  },
  '/finance/planning': {
    t: ['growth', 'stocks', 'compensation'], ...compensationRange,
    tool: ['simulation', 'retirement-target', 'savings-goal', 'debt-payoff'],
  },
  '/finance/planning/retirement': {},
  '/finance/planning/simulation': {},
  '/finance/planning/savings': {},
  '/finance/planning/debt': {},
  '/finance/planning/projection': {},
  '/finance/planning/research': {},
  '/town': {
    building: ['treasury'],
    visit: isReturnDate,
    from: ['year', 'life'],
    year: value => /^(?!0+$)\d{1,4}$/.test(value),
    span: isReturnDate,
  },
  '/town/home': {},
  '/town/home/living': { ...townFurniture, object: ['living-rug', 'living-table', 'living-seat', 'living-lantern', 'living-frame'], date: isReturnDate, trip: recordId },
  '/town/home/study': { ...townFurniture, object: ['study-desk', 'study-lamp', 'study-shelf'], date: isReturnDate, trip: recordId },
  '/town/home/bedroom': { ...townFurniture, object: ['bedroom-bed', 'bedroom-record', 'bedroom-frame'], date: isReturnDate, trip: recordId },
  '/town/home/courtyard': { ...townFurniture, object: ['courtyard-planter', 'courtyard-fern', 'courtyard-seat', 'courtyard-lantern'], date: isReturnDate, trip: recordId },
  '/town/library': {},
  '/town/library/study': { new: ['1'] },
  '/town/hall': { object: ['rules', 'progress', 'archive'] },
  '/town/cosmetics': townFurniture,
  '/town/workshop': { ...townFurniture, item: value => /^[a-z0-9][a-z0-9:_-]{0,63}$/.test(value) },
  '/town/review': { week: isIsoMondayDate },
  '/town/clinic': { entry: isHealthEntryId, object: ['reception', 'weight', 'rhr', 'bp', 'sleep', 'labs', 'checkups'] },
  '/town/gym': { entry: isHealthEntryId, object: ['desk', 'station', 'bench'], up: ['wall', 'cabinet'] },
  '/town/world': { day: isReturnDate, week: isReturnDate },
  '/pixels': { year: value => /^(?!0+$)\d{1,4}$/.test(value), day: isReturnDate },
  '/pixels/day': {
    // A legacy token that is not a civil date stays so the day page can name it.
    date: value => isReturnDate(value) || /^[A-Za-z0-9._:-]{1,40}$/.test(value),
    from: ['year', 'life'],
    year: value => /^(?!0+$)\d{1,4}$/.test(value),
    span: isReturnDate,
    next: canonicalReturnTarget,
  },
  '/pixels/life': { span: isReturnDate },
  '/pixels/photos': { month, year: value => /^(?!0000)\d{4}$/.test(value) },
  '/garage': { v: isGarageVehicleId, tab: ['overview', 'schedule', 'history'] },
  '/hub': { sources: hubSources },
  '/hub/admin': {},
  '/hub/agenda': { date: isReturnDate, sources: hubSources },
  '/media': {},
  '/media/library': {
    kind: ['', 'movie', 'tv', 'book', 'artist', 'album', 'track', 'game'],
    status: ['want', 'anticipating', 'in_progress', 'completed', 'paused', 'dropped', 'following', 'unfollowed'],
    sort: ['activity', 'title', 'rating', 'newest'], fav: flag,
    offset: value => /^(?:0|[1-9]\d{0,6})$/.test(value),
    face: ['spine', 'text'],
  },
  '/media/calendar': { month },
  '/media/add': {},
  '/media/search': {},
  '/travel': {},
  '/travel/terminal': {
    object: ['board', 'desk', 'table'],
    trip: value => /^[1-9]\d{0,15}$/.test(value),
    leg: value => /^[1-9]\d{0,15}$/.test(value),
    day: isReturnDate,
    room: ['map', 'gallery'],
  },
  '/travel/calendar': { month },
  '/travel/trips/new': {},
  '/travel/memories': {},
  '/travel/settings': {},
  '/travel/pto': {},
  '/settings': {},
  '/settings/account': {},
  '/settings/profile': {},
  '/settings/appearance': {},
  '/settings/game': {},
  '/settings/connections': {},
  '/settings/finance': { task: financeTasks },
  '/settings/travel': {},
  '/settings/keys': {},
  '/settings/calendars': {},
  '/settings/photos': {},
};

const financeAliases = new Set([
  'balance-sheet', 'portfolio', 'transactions', 'calendar', 'fixed-expenses',
  'subscriptions', 'investment-insights', 'stock-lab', 'charts',
]);

/** Return links carry public navigation coordinates, never free-form filters or record fields. */
export function returnPath(next: string): string | null {
  const path = safeNextPathFrom(next);
  if (!path) return null;
  const url = new URL(path, window.location.origin);
  const pathname = url.pathname.replace(/\/$/, '') || '/';
  const studyConcept = /^\/town\/library\/study\/([1-9]\d{0,18})$/.exec(pathname);
  if (studyConcept) {
    const id = Number(studyConcept[1]);
    return Number.isSafeInteger(id) ? pathname : null;
  }
  const trip = /^\/travel\/trips\/([1-9]\d*)$/.exec(pathname);
  if (trip && !recordId(trip[1])) return null;
  if (!trip && !Object.hasOwn(destinations, pathname)) {
    return pathname.startsWith('/finance/') && financeAliases.has(pathname.slice('/finance/'.length))
      ? pathname : null;
  }
  const allowed = trip ? { day: isReturnDate } : destinations[pathname];
  const query = new URLSearchParams();
  for (const [key, rule] of Object.entries(allowed)) {
    const [value, ...duplicates] = url.searchParams.getAll(key);
    if (value === undefined || duplicates.length) continue;
    const kept = typeof rule === 'function' ? rule(value) : rule.includes(value);
    if (kept === true) query.set(key, value);
    else if (typeof kept === 'string' && kept) query.set(key, kept);
  }
  if (pathname === '/finance/have') {
    // Treasury rooms resume after the Town entrance. Direct Finance retains its Accounts fallback.
    if (!treasuryTabs.includes(query.get('t') ?? '')) query.delete('entry');
    else if (!query.has('entry')) query.delete('t');
  }
  const suffix = query.toString();
  return suffix ? pathname + '?' + suffix : pathname;
}

let returnTargetDepth = 0;

/** Store the public form of `next`, with private fields removed. Nested day links are not returns. */
function canonicalReturnTarget(value: string): string | false {
  if (returnTargetDepth > 0) return false;
  returnTargetDepth += 1;
  try {
    const raw = value.split('#')[0] ?? '';
    if (raw.length > 240 || !raw.startsWith('/') || raw.startsWith('//')) return false;
    const path = returnPath(raw);
    if (!path) return false;
    const base = path.split('?')[0];
    return base !== '/town/world' && base !== '/pixels/day' ? path : false;
  } finally {
    returnTargetDepth -= 1;
  }
}

/** A canonical public path that can be stored on a legacy World redirect. */
export function isReturnTarget(value: string): boolean {
  if (returnTargetDepth > 0 || value.length > 240 || !value.startsWith('/') || value.startsWith('//') || value.includes('#')) {
    return false;
  }
  returnTargetDepth += 1;
  try {
    const path = returnPath(value);
    if (!path || path !== value) return false;
    const base = path.split('?')[0];
    return base !== '/town/world' && base !== '/pixels/day';
  } finally {
    returnTargetDepth -= 1;
  }
}

export function vaultReturnQuery(next: string): { next?: string } {
  const valid = returnPath(next);
  return valid ? { next: valid } : {};
}

/** Health client ids are navigation coordinates, not measurement values. */
export function isHealthEntryId(value: string): boolean {
  return /^hlt_[A-Za-z0-9_-]{22}$/.test(value);
}

/** Garage vehicle ids are navigation coordinates, not names or VINs. */
export function isGarageVehicleId(value: string): boolean {
  return /^gar_[A-Za-z0-9_-]{22}$/.test(value);
}

export function vaultUnlockHref(next: string): string {
  const valid = returnPath(next);
  return '/finance/vault/unlock' + (valid ? '?next=' + encodeURIComponent(valid) : '');
}

export function vaultSetupHref(next: string): string {
  const valid = returnPath(next);
  return '/finance/vault/setup' + (valid ? '?next=' + encodeURIComponent(valid) : '');
}

export function currentVaultReturn(): string | null {
  return returnPath(new URLSearchParams(window.location.search).get('next') ?? '');
}

interface ViewPosition {
  top: number;
  focus: string | null;
}

function focusKey(value: unknown, path: string): string | null {
  if (typeof value !== 'string') return null;
  if (path === '/finance/imports') return financeTasks.includes(value) ? value : null;
  if (path === '/town' && (value === 'inn' || value === 'treasury')) return value;
  return /^\d{1,16}$/.test(value) || isReturnDate(value) ? value : null;
}

const SOURCE = 'suiteReturnSource';
const VIEW = 'suiteReturnView';
const SETTINGS_LIFETIME_MS = 60 * 60 * 1000;

interface SettingsOrigin {
  path: string;
  owner: number;
  settings: { steps: number; expiresAt: number };
}

function settingsExpiry(value: unknown): value is number {
  const now = Date.now();
  return typeof value === 'number' && Number.isSafeInteger(value)
    && value > now && value <= now + SETTINGS_LIFETIME_MS;
}

interface HistoryState {
  [SOURCE]?: { path?: unknown; owner?: unknown; settings?: { steps?: unknown; expiresAt?: unknown } };
  [VIEW]?: { path?: unknown; owner?: unknown; top?: unknown; focus?: unknown; settingsUntil?: unknown };
}

/** Owner-bound presentation state on the originating browser entry. */
@Injectable({ providedIn: 'root' })
export class ReturnContext {
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly session = inject(SESSION_CONTEXT, { optional: true });
  private settingsExitOwner?: number;

  private get owner(): number | undefined { return this.session?.currentUser?.id; }

  link(source: string): Record<string, unknown> {
    const path = returnPath(source);
    return path && this.owner ? { [SOURCE]: { path, owner: this.owner } } : {};
  }

  sourceState(source: string): Record<string, unknown> {
    const expected = returnPath(source);
    const saved = this.state()[SOURCE];
    if (!expected || !this.owner || saved?.owner !== this.owner || saved.path !== expected) return {};
    return { [SOURCE]: { path: expected, owner: this.owner } };
  }

  back(source: string): boolean {
    if (!Object.hasOwn(this.sourceState(source), SOURCE)) return false;
    if (this.state()[SOURCE]?.settings !== undefined) {
      const origin = this.settingsOrigin();
      if (!origin) return false;
      this.settingsExitOwner = origin.owner;
      this.location.historyGo(-origin.settings.steps);
    } else {
      this.location.back();
    }
    return true;
  }

  /** The explicit task exit restores its opener. Native Back keeps normal page focus. */
  consumeSettingsExit(): boolean {
    const owner = this.settingsExitOwner;
    this.settingsExitOwner = undefined;
    return owner !== undefined && owner === this.owner;
  }

  /** Carry this entry through section links while keeping the original browser entry intact. */
  continueSettings(): Record<string, unknown> {
    const origin = this.settingsOrigin();
    if (!origin) return {};
    return { [SOURCE]: { ...origin, settings: { ...origin.settings, steps: origin.settings.steps + 1 } } };
  }

  startSettings(source: string, focus: string | null = null): Record<string, unknown> {
    const path = returnPath(source);
    const owner = this.owner;
    if (!path || !owner) return {};
    const pathname = path.split('?')[0];
    if (pathname === '/settings' || pathname.startsWith('/settings/')) return this.continueSettings();
    const expiresAt = Date.now() + SETTINGS_LIFETIME_MS;
    this.saveView(pathname, focus, expiresAt);
    return { [SOURCE]: { path, owner, settings: { steps: 1, expiresAt } } satisfies SettingsOrigin };
  }

  settingsOrigin(): SettingsOrigin | null {
    const saved = this.state()[SOURCE];
    const owner = this.owner;
    if (!owner || saved?.owner !== owner || typeof saved.path !== 'string') return null;
    const path = returnPath(saved.path);
    if (!path || path !== saved.path || path === '/settings' || path.startsWith('/settings/')) return null;
    const { steps, expiresAt } = saved.settings ?? {};
    if (typeof steps !== 'number' || !Number.isSafeInteger(steps) || steps < 1 || steps >= window.history.length
      || !settingsExpiry(expiresAt)) return null;
    return { path, owner, settings: { steps, expiresAt } };
  }

  settingsView(path: string): ViewPosition | null {
    return settingsExpiry(this.state()[VIEW]?.settingsUntil) ? this.view(path) : null;
  }

  finishVault(): Promise<boolean> {
    const next = currentVaultReturn();
    if (next && this.back(next)) return Promise.resolve(true);
    return this.router.navigateByUrl(next ?? (window.self === window.top ? '/finance' : '/finance/embed'), {
      replaceUrl: true,
    });
  }

  saveView(path: string, focus: string | null = null, settingsUntil?: number): void {
    if (typeof window === 'undefined' || !this.owner || !this.at(path)) return;
    const current = this.state();
    const owner = this.owner;
    const previous = current[VIEW];
    const expiry = settingsUntil ?? (previous?.owner === owner && previous.path === path ? previous.settingsUntil : undefined);
    window.history.replaceState({
      ...current,
      [VIEW]: { owner, path, top: Math.round(window.scrollY), focus: focusKey(focus, path), settingsUntil: expiry },
    }, '');
  }

  view(path: string): ViewPosition | null {
    const saved = this.state()[VIEW];
    if (!this.owner || saved?.owner !== this.owner || saved.path !== path) return null;
    if (typeof saved.top !== 'number' || !Number.isSafeInteger(saved.top) || saved.top < 0) return null;
    return { top: saved.top, focus: focusKey(saved.focus, path) };
  }

  /** Saved return path for this owner, or null when the entry has none. */
  origin(): string | null {
    const saved = this.state()[SOURCE];
    if (!this.owner || saved?.owner !== this.owner || typeof saved.path !== 'string') return null;
    return returnPath(saved.path);
  }

  private at(path: string): boolean {
    return this.router.url.split(/[?#]/)[0].replace(/\/$/, '') === path
      && this.location.path().split(/[?#]/)[0].replace(/\/$/, '') === path;
  }

  private state(): HistoryState {
    return (this.location.getState() as HistoryState | null) ?? {};
  }
}
