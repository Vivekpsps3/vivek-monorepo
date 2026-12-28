import { isGarageVehicleId, isHealthEntryId, isReturnTarget, returnPath, vaultSetupHref, vaultUnlockHref } from './return-context';

describe('return context', () => {
  it('carries known date, collection and pagination coordinates', () => {
    for (const path of [
      '/finance/spending?t=calendar&month=2026-11&date=2026-11-18',
      '/pixels?year=2024&day=2024-02-29',
      '/pixels/day?date=2024-02-29&from=year&year=2024',
      '/pixels/day?date=2024-02-29&from=life&year=2024&span=2024-02-29',
      '/pixels/life?span=2024-02-29',
      '/media/library?kind=artist&sort=title&offset=24',
      '/media/calendar?month=2026-11',
      '/travel/calendar?month=2026-11',
      '/travel/trips/42?day=2024-02-29',
      '/travel/terminal?object=board&trip=4&leg=9&day=2026-12-12',
      '/travel/terminal?trip=4&day=2024-03-10&room=gallery',
      '/town/home/living?object=living-frame&date=2024-03-10',
      '/town/home/study?object=study-desk&date=2024-03-10',
      '/town/home/bedroom?object=bedroom-frame&date=2024-03-10',
      '/town/home/courtyard?date=2024-03-10',
      '/town/home/living?object=living-frame&date=2024-03-10&trip=4',
      '/settings/keys',
      '/settings/calendars',
      '/settings/finance?task=backup',
      '/settings/finance?task=restore',
      '/settings/finance?task=passphrase',
      '/settings/photos',
      '/town/clinic?entry=hlt_SyntheticWeightEntryAB&object=weight',
      '/garage',
      '/garage?v=gar_AAAAAAAAAAAAAAAAAAAAAA&tab=overview',
      '/town/gym?entry=hlt_SyntheticLiftEntryABCD&object=desk&up=cabinet',
      '/town/cosmetics?item=oak-seat&part=night',
      '/town/home/living?item=oak-seat&part=night',
      '/town/home/study?item=desk&part=day&object=study-desk',
      '/town/workshop?item=hanging-ivy&part=night',
      '/finance/spending?month=all',
      '/finance/pay?month=2026-10&history=1&year=custom&start=2024-02-29&end=2024-12-31',
      '/finance/bills?kind=subscription&status=active&order=latest',
      '/finance/imports?start=bank',
      '/finance/imports?start=fidelity',
      '/finance/imports?start=activity-export',
      '/finance/imports?start=holdings-export',
      '/finance/planning/retirement',
      '/finance/spending?date=2024-02-29&pixelsDay=2024-02-29',
      '/finance/have?t=hall&entry=town',
      '/finance/have?t=gallery&entry=town',
      '/finance/have?t=study&entry=town',
      '/town?building=treasury',
      '/town?visit=2024-02-29&from=year&year=2024',
      '/town?visit=2024-02-29&from=life&span=2024-02-26',
    ]) {
      expect(returnPath(path)).withContext(path).toBe(path);
    }
  });

  it('drops private values, invalid dates, duplicate coordinates and fragments', () => {
    expect(returnPath('/finance/spending?t=calendar&date=2026-02-31&name=private&account=private&edit=42#private'))
      .toBe('/finance/spending?t=calendar');
    expect(returnPath('/finance/spending?date=2024-02-29&pixelsDay=2024-02-31&trip=123&account=private&edit=42'))
      .toBe('/finance/spending?date=2024-02-29');
    expect(returnPath('/finance/pay?month=invalid&history=1&year=0000&start=2024-02-30&end=2024-12-31&name=private'))
      .toBe('/finance/pay?history=1&end=2024-12-31');
    expect(returnPath('/finance/imports?start=bank&reattach=4&reattach_file=statement.csv&account=private'))
      .toBe('/finance/imports?start=bank');
    expect(returnPath('/settings/finance?task=restore&file=private.vvr&password=secret')).toBe('/settings/finance?task=restore');
    expect(returnPath('/settings/finance?task=backup&task=restore')).toBe('/settings/finance');
    expect(returnPath('/settings/finance?task=replace')).toBe('/settings/finance');
    expect(returnPath('/finance/imports?start=other')).toBe('/finance/imports');
    expect(returnPath('/finance/have?t=hall')).toBe('/finance/have');
    expect(returnPath('/finance/have?t=holdings&entry=town')).toBe('/finance/have?t=holdings');
    expect(returnPath('/finance/have?t=gallery&entry=town&from=2026-10-01&q=private&account=private&position=9'))
      .toBe('/finance/have?t=gallery&entry=town');
    expect(returnPath('/finance/have?t=gallery&entry=town&entry=external&from=2026-10-01&q=private&account=private&position=9'))
      .toBe('/finance/have');
    expect(returnPath('/finance/bills?kind=bill&kind=subscription&order=private&status=inactive&edit=42#private'))
      .toBe('/finance/bills?status=inactive');
    expect(returnPath('/media/library?kind=artist&kind=book&q=private&tag=private&offset=24&expanded=42'))
      .toBe('/media/library?offset=24');
    expect(returnPath('/media/library?kind=book&face=text&status=in_progress&sort=title&q=private'))
      .toBe('/media/library?kind=book&status=in_progress&sort=title&face=text');
    expect(returnPath('/media/library?kind=book&face=poster')).toBe('/media/library?kind=book');
    expect(returnPath('/media/library?kind=book&face=text&face=spine')).toBe('/media/library?kind=book');
    expect(returnPath('/garage?v=BlueHatch&name=private&vin=1HGCM')).toBe('/garage');
    expect(returnPath('/garage?v=gar_AAAAAAAAAAAAAAAAAAAAAA&v=gar_BBBBBBBBBBBBBBBBBBBBBB')).toBe('/garage');
    expect(returnPath('/town/clinic?entry=hlt_short&kg=80')).toBe('/town/clinic');
    expect(returnPath('/town/clinic?entry=hlt_SyntheticWeightEntryAB&entry=hlt_SyntheticLiftEntryABCD')).toBe('/town/clinic');
    expect(returnPath('/town/clinic?object=station&up=wall')).toBe('/town/clinic');
    expect(returnPath('/town/gym?object=bp&up=176.4')).toBe('/town/gym');
    expect(returnPath('/town/gym?entry=80&weight=176.4')).toBe('/town/gym');
    expect(returnPath('/town/home/living?object=living-frame&note=secret&scale=1.5')).toBe('/town/home/living?object=living-frame');
    expect(returnPath('/town/home/study?object=living-frame')).toBe('/town/home/study');
    expect(returnPath('/town/home/study?item=desk&item=fern&part=dusk&note=private')).toBe('/town/home/study');
    expect(returnPath('/town/hall?object=rules&edit=15&history=15&balance=10')).toBe('/town/hall?object=rules');
    expect(returnPath('/town/library/study?new=1&note=secret')).toBe('/town/library/study?new=1');
    expect(returnPath('/town/library/study/41?note=secret')).toBe('/town/library/study/41');
    expect(returnPath('/town/library/study/0')).toBeNull();
    expect(returnPath('/town/library/study/nope')).toBeNull();
    expect(returnPath('/town/review?week=2026-12-28')).toBe('/town/review?week=2026-12-28');
    expect(returnPath('/town/review?week=2027-01-04')).toBe('/town/review?week=2027-01-04');
    expect(returnPath('/town/review?week=2027-01-03&note=secret')).toBe('/town/review');
    expect(returnPath('/town/hall?object=treasury&weeks=8')).toBe('/town/hall');
    expect(returnPath('/town/cosmetics?item=oak-seat&part=dusk&note=private')).toBe('/town/cosmetics?item=oak-seat');
    expect(returnPath('/travel/trips/42?day=2026-02-31&title=private#private')).toBe('/travel/trips/42');
    expect(returnPath('/travel/terminal?object=ferry&trip=0&leg=9&day=2026-02-31&note=private'))
      .toBe('/travel/terminal?leg=9');
    expect(returnPath('/town/home/living?date=2024-03-10&trip=private')).toBe('/town/home/living?date=2024-03-10');
    expect(returnPath('/town/home/living?date=2024-02-31')).toBe('/town/home/living');
    expect(returnPath('/town/home/living?date=2024-03-10&room=gallery')).toBe('/town/home/living?date=2024-03-10');
    expect(returnPath('/travel/terminal?room=ferry&day=2024-03-10')).toBe('/travel/terminal?day=2024-03-10');
    expect(returnPath('/town/home/exterior?date=2024-03-10')).toBeNull();
    expect(returnPath('/town?visit=2024-02-31&from=year&year=2024&note=secret')).toBe('/town?from=year&year=2024');
    expect(returnPath('/town?visit=2024-02-29&note=secret')).toBe('/town?visit=2024-02-29');
    const living = '/town/home/living?object=living-frame&date=2024-03-10';
    const day = '/pixels/day?date=2024-02-29&from=year&year=2024&next=' + encodeURIComponent(living);
    expect(returnPath(day)).toBe(day);
    expect(new URL(returnPath(day)!, 'http://localhost').searchParams.get('next')).toBe(living);
    expect(isReturnTarget(living)).toBeTrue();
    expect(isReturnTarget('/town/world?day=2024-02-29')).toBeFalse();
    expect(isReturnTarget('/pixels/day?date=2024-02-29&from=year&year=2024')).toBeFalse();
    expect(isReturnTarget('/pixels/day?date=2024-02-29&next=' + encodeURIComponent('/town'))).toBeFalse();
    expect(returnPath('/pixels/day?date=2024-02-31&from=year&year=2024')).toBe('/pixels/day?date=2024-02-31&from=year&year=2024');
    expect(returnPath('/pixels/day?date=2024-02-29&next=/town&next=/hub')).toBe('/pixels/day?date=2024-02-29');
    expect(returnPath('/pixels/day?date=2024-02-29&next=' + encodeURIComponent('/town/home/living?note=secret&date=2024-03-10')))
      .toBe('/pixels/day?date=2024-02-29&next=' + encodeURIComponent('/town/home/living?date=2024-03-10'));
  });

  it('rejects external, unknown, and recursive authentication destinations', () => {
    for (const path of [
      '//example.test', '/finance/%2F%2Fexample.test', '/finance/vault/unlock?next=/pixels',
      '/finance/vault/setup', '/auth/login', '/finance/not-an-app-route',
      '/travel/trips', '/travel/trips/0', '/travel/trips/9999999999999999', '/settings/connectors',
    ]) {
      expect(vaultUnlockHref(path)).withContext(path).toBe('/finance/vault/unlock');
    }
    const clinic = '/town/clinic?entry=hlt_SyntheticWeightEntryAB';
    expect(vaultUnlockHref(clinic)).toBe('/finance/vault/unlock?next=' + encodeURIComponent(clinic));
    expect(vaultUnlockHref('/garage?v=gar_AAAAAAAAAAAAAAAAAAAAAA')).toBe(
      '/finance/vault/unlock?next=' + encodeURIComponent('/garage?v=gar_AAAAAAAAAAAAAAAAAAAAAA'),
    );
    expect(vaultSetupHref(clinic)).toBe('/finance/vault/setup?next=' + encodeURIComponent(clinic));
    expect(vaultSetupHref('/town/clinic?kg=80')).toBe('/finance/vault/setup?next=' + encodeURIComponent('/town/clinic'));
  });

  it('accepts only digit-free 22-character health entry ids', () => {
    for (const id of ['hlt_SyntheticWeightEntryAB', 'hlt_SyntheticLiftEntryABCD', 'hlt_CorruptRowNoticeABCDEF']) {
      expect(id.slice(4)).withContext(id).toHaveSize(22);
      expect(id).withContext(id).not.toMatch(/\d/);
      expect(isHealthEntryId(id)).withContext(id).toBeTrue();
    }
    expect(isHealthEntryId('hlt_short')).toBeFalse();
    expect(isHealthEntryId('80')).toBeFalse();
    expect(isHealthEntryId('hlt_SyntheticWeightEntryAB1')).toBeFalse();
  });

  it('accepts only opaque Garage vehicle ids', () => {
    expect(isGarageVehicleId('gar_AAAAAAAAAAAAAAAAAAAAAA')).toBeTrue();
    expect(isGarageVehicleId('Blue hatch')).toBeFalse();
    expect(isGarageVehicleId('gar_short')).toBeFalse();
  });
});
