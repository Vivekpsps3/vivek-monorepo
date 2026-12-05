import { returnPath } from '@vivek/ui';
import {
  LAYOUT_NOTE,
  formatVisitDay,
  historyDayQuery,
  isoMondayDate,
  legacyReturnLabel,
  legacyWorldDestination,
  originLabel,
  originRoute,
  readDateSelection,
  selectionOrigin,
  townVisitQuery,
  visitAppearance,
  visitSentence,
} from './date-visit';

describe('date visit selection', () => {
  function read(query: string) {
    return readDateSelection(new URLSearchParams(query));
  }

  it('accepts one year day and one life week, and refuses a second value', () => {
    expect(read('visit=2024-02-29&from=year&year=2024')).toEqual({
      status: 'ready',
      selection: { kind: 'year', year: '2024', day: '2024-02-29' },
    });
    expect(read('day=2024-02-29&from=life&span=2024-02-26')).toEqual({
      status: 'ready',
      selection: { kind: 'life', span: '2024-02-26', day: '2024-02-29' },
    });
    expect(read('visit=2024-02-29&visit=2024-03-01&from=year&year=2024').status).toBe('invalid');
    expect(read('from=week&visit=2024-02-29').status).toBe('invalid');
    expect(read('visit=2024-02-31&from=year&year=2024')).toEqual({
      status: 'invalid',
      notice: '2024-02-31 is not a date.',
    });
    expect(read('from=life&span=2024-02-31').status).toBe('invalid');
    expect(read('week=2024-02-26&day=2024-02-29').status).toBe('absent');
  });

  it('keeps the life week start and the year day as the return path', () => {
    const year = { kind: 'year' as const, year: '2024', day: '2024-02-29' };
    const life = { kind: 'life' as const, span: '2024-02-26', day: '2024-02-29' };
    expect(selectionOrigin(year)).toBe('/pixels?year=2024&day=2024-02-29');
    expect(selectionOrigin(life)).toBe('/pixels/life?span=2024-02-26');
    expect(originRoute(life).commands).toEqual(['/pixels/life']);
    expect(townVisitQuery(life)).toEqual({ visit: '2024-02-29', from: 'life', span: '2024-02-26' });
    expect(historyDayQuery(year)).toEqual({
      date: '2024-02-29',
      from: 'year',
      year: '2024',
      next: '/town?visit=2024-02-29&from=year&year=2024',
    });
    expect(historyDayQuery(life)).toEqual({
      date: '2024-02-29',
      from: 'life',
      span: '2024-02-26',
      year: '2024',
      next: '/town?visit=2024-02-29&from=life&span=2024-02-26',
    });
    expect(read('visit=2024-02-29&day=2024-02-28&from=year&year=2024')).toEqual({
      status: 'ready',
      selection: year,
    });
    expect(originLabel(life)).toBe('Back to week of Mon, Feb 26, 2024');
    expect(formatVisitDay('2024-02-29')).toBe('Thu, Feb 29, 2024');
    expect(selectionOrigin({ kind: 'year', year: '2023', day: '2024-02-29' })).toBe('/pixels?year=2023');
  });

  it('keeps unrecorded, future, unavailable, and recorded days distinct', () => {
    const base = { date: '2024-02-29', today: '2026-10-29', status: 'ready' as const, records: 0, sourceUnavailable: false };
    expect(visitAppearance(base)).toBe('unrecorded');
    expect(visitAppearance({ ...base, records: 2 })).toBe('recorded');
    expect(visitAppearance({ ...base, date: '2026-12-01' })).toBe('future');
    expect(visitAppearance({ ...base, date: '2026-12-01', records: 1 })).toBe('future');
    expect(visitAppearance({ ...base, sourceUnavailable: true })).toBe('unavailable');
    expect(visitAppearance({ ...base, status: 'unavailable', records: 4 })).toBe('unavailable');
    expect(visitAppearance({ ...base, status: 'expired' })).toBe('expired');
    expect(visitAppearance({ ...base, status: 'loading', records: 3 })).toBe('loading');
    expect(visitAppearance({ ...base, today: '' })).toBe('undated');
    expect(visitAppearance({ ...base, today: '', records: 1 })).toBe('recorded');
    expect(visitSentence('unrecorded', '2024-02-29')).not.toContain('unavailable');
    expect(visitSentence('unrecorded', '2024-02-29')).not.toContain('ahead');
    expect(visitSentence('future', '2026-12-01')).not.toContain('Nothing recorded');
    expect(visitSentence('unavailable', '2024-02-29')).not.toContain('Nothing recorded');
    expect(LAYOUT_NOTE).toContain('not reconstructed');
  });
});

describe('legacy world dates', () => {
  function destination(query: string, previous = '/'): string {
    return legacyWorldDestination(new URLSearchParams(query), previous);
  }

  function params(path: string): URLSearchParams {
    return new URL(path, 'http://localhost').searchParams;
  }

  it('uses the UTC Monday across leap, Sunday, year, and identity boundaries', () => {
    expect(isoMondayDate('2024-02-25')).toBe('2024-02-19');
    expect(isoMondayDate('2024-02-26')).toBe('2024-02-26');
    expect(isoMondayDate('2024-02-29')).toBe('2024-02-26');
    expect(isoMondayDate('2024-02-19')).toBe('2024-02-19');
    expect(isoMondayDate('2000-02-29')).toBe('2000-02-28');
    expect(isoMondayDate('2026-01-01')).toBe('2025-12-29');
    expect(isoMondayDate('2025-12-29')).toBe('2025-12-29');
    expect(isoMondayDate('2026-03-08')).toBe('2026-03-02');
    expect(isoMondayDate('2026-03-09')).toBe('2026-03-09');
  });

  it('redirects a day to that Pixels day and a week to its Monday without a loop or a clock', () => {
    const clock = Date.now;
    Date.now = () => { throw new Error('legacy redirect read the clock'); };
    try {
      const leap = destination('day=2024-02-29')!;
      expect(params(leap).get('date')).toBe('2024-02-29');
      expect(params(leap).get('from')).toBe('year');
      expect(params(leap).get('year')).toBe('2024');
      expect(params(leap).get('next')).toBe('/town?visit=2024-02-29&from=year&year=2024');
      expect(returnPath(leap)).toBe(leap);
      expect(leap).not.toContain('/town/world');
      expect(leap).not.toContain('2026-12-04');

      const monday = destination('week=2026-03-09')!;
      expect(params(monday).get('date')).toBe('2026-03-09');
      expect(params(monday).get('year')).toBe('2026');
      expect(monday).not.toContain('2026-03-02');

      const yearBoundary = destination('week=2026-01-01')!;
      expect(params(yearBoundary).get('date')).toBe('2025-12-29');
      expect(params(yearBoundary).get('year')).toBe('2025');
      expect(yearBoundary).not.toContain('year=2026');

      expect(params(destination('week=2024-02-29')!).get('date')).toBe('2024-02-26');
      expect(params(destination('week=2024-02-25')!).get('date')).toBe('2024-02-19');
      expect(params(destination('week=2000-02-29')!).get('date')).toBe('2000-02-28');
    } finally {
      Date.now = clock;
    }
  });

  it('keeps a valid day over a conflicting week and does not repair an invalid day', () => {
    const conflict = destination('day=2024-02-29&week=2026-01-01')!;
    expect(params(conflict).get('date')).toBe('2024-02-29');
    expect(params(conflict).get('year')).toBe('2024');
    expect(conflict).not.toContain('2025-12-29');

    const invalid = destination('day=2023-02-29&week=2024-02-26')!;
    expect(params(invalid).get('date')).toBe('2023-02-29');
    expect(params(invalid).get('from')).toBeNull();
    expect(params(invalid).get('year')).toBeNull();
    expect(params(invalid).get('next')).toBe('/town');
    expect(invalid).not.toContain('2024-02-26');
    expect(returnPath(invalid)).toBe(invalid);

    const leapCentury = destination('day=1900-02-29')!;
    expect(params(leapCentury).get('date')).toBe('1900-02-29');
    expect(params(leapCentury).get('from')).toBeNull();

    const repeated = new URLSearchParams();
    repeated.append('day', '2024-02-29');
    repeated.append('day', '2024-03-01');
    repeated.append('week', '2024-02-26');
    const duplicate = legacyWorldDestination(repeated, '/')!;
    expect(duplicate.startsWith('/pixels/day')).toBeTrue();
    expect(params(duplicate).has('date')).toBeFalse();
    expect(duplicate).not.toContain('2024-02-26');

    const empty = destination('day=&week=2024-02-26')!;
    expect(params(empty).has('date')).toBeFalse();
    expect(empty).not.toContain('2024-02-26');

    const unsafe = destination('day=../vault-secret-marker&note=vault-secret-marker')!;
    expect(unsafe).not.toContain('vault-secret-marker');
    expect(unsafe).not.toContain('note=');
    expect(params(unsafe).has('date')).toBeFalse();
  });

  it('sends a scene visit to the Pixels day and returns to the original room without private fields', () => {
    const yearScene = destination('day=2024-02-29&from=year&year=2024&visit=2024-02-29');
    expect(params(yearScene).get('date')).toBe('2024-02-29');
    expect(params(yearScene).get('from')).toBe('year');
    expect(params(yearScene).get('year')).toBe('2024');
    expect(params(yearScene).get('next')).toBe('/town?visit=2024-02-29&from=year&year=2024');
    expect(yearScene).not.toContain('/town/world');
    expect(returnPath(yearScene)).toBe(yearScene);

    const lifeScene = destination('day=2024-02-29&from=life&span=2024-02-29&visit=2024-02-29');
    expect(params(lifeScene).get('date')).toBe('2024-02-29');
    expect(params(lifeScene).get('from')).toBe('life');
    expect(params(lifeScene).get('span')).toBe('2024-02-29');
    expect(params(lifeScene).get('year')).toBe('2024');
    expect(params(lifeScene).get('next')).toBe('/town?visit=2024-02-29&from=life&span=2024-02-29');
    expect(lifeScene).not.toContain('/town/world');

    const visitOnly = destination('visit=2026-10-12');
    expect(params(visitOnly).get('date')).toBe('2026-10-12');
    expect(params(visitOnly).get('from')).toBe('year');
    expect(params(visitOnly).get('year')).toBe('2026');
    expect(visitOnly).not.toContain('/town/world');

    const lifeVisit = destination('visit=2024-02-29&from=life&span=2024-02-26');
    expect(params(lifeVisit).get('from')).toBe('life');
    expect(params(lifeVisit).get('span')).toBe('2024-02-26');
    expect(params(lifeVisit).get('date')).toBe('2024-02-29');

    const invalidScene = destination('day=2023-02-29&from=year&year=2024&week=2024-02-26');
    expect(params(invalidScene).get('date')).toBe('2023-02-29');
    expect(params(invalidScene).get('from')).toBeNull();
    expect(invalidScene).not.toContain('2024-02-26');
    expect(invalidScene).not.toContain('year=2024');

    expect(destination('note=vault-secret-marker')).toBe('/town');
    expect(destination('note=vault-secret-marker')).not.toContain('vault-secret-marker');
    expect(destination('')).toBe('/town');

    const both = new URLSearchParams();
    both.append('from', 'year');
    both.append('from', 'life');
    both.append('day', '2024-02-29');
    expect(legacyWorldDestination(both, '/')).not.toBeNull();
    expect(destination('day=2024-02-29&from=Year')).not.toBeNull();

    const room = '/town/home/living?object=living-frame&date=2024-03-10';
    const opened = destination('day=2024-02-29&note=vault-secret-marker', `${room}&note=vault-secret-marker`)!;
    expect(params(opened).get('date')).toBe('2024-02-29');
    expect(params(opened).get('next')).toBe(room);
    expect(opened).not.toContain('vault-secret-marker');
    expect(returnPath(opened)).toBe(opened);

    const explicit = destination(
      `day=2024-02-29&next=${encodeURIComponent(room + '&note=vault-secret-marker')}`,
      '/',
    )!;
    expect(params(explicit).get('next')).toBe(room);
    expect(explicit).not.toContain('vault-secret-marker');

    const inAppWins = destination(`week=2026-01-01&next=${encodeURIComponent('/town')}`, room)!;
    expect(params(inAppWins).get('date')).toBe('2025-12-29');
    expect(params(inAppWins).get('next')).toBe(room);

    expect(legacyReturnLabel(room)).toBe('Back to Living');
    expect(legacyReturnLabel('/town/home/study?date=2024-03-10')).toBe('Back to Study');
    expect(legacyReturnLabel('/town/home/bedroom')).toBe('Back to Bedroom');
    expect(legacyReturnLabel('/town/home/courtyard')).toBe('Back to Courtyard');
    expect(legacyReturnLabel('/travel/terminal?room=gallery&day=2024-03-10')).toBe('Back to Terminal');
    expect(legacyReturnLabel('/pixels/life?span=2024-02-29')).toBe('Back to this life week');
    expect(legacyReturnLabel('/pixels?year=2024')).toBe('Back to Pixels');
    expect(legacyReturnLabel('/town?visit=2024-02-29&from=year&year=2024')).toBe('Back to Town');
    expect(legacyReturnLabel('/hub')).toBe('Back');
  });
});
