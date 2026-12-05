import { Location } from '@angular/common';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withRouterConfig } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SESSION_CONTEXT } from '@vivek/ui';
import { legacyWorldGuard } from './legacy-world.guard';

@Component({ selector: 'app-legacy-room', standalone: true, template: 'room' })
class RoomStub {}

@Component({ selector: 'app-legacy-day', standalone: true, template: 'day' })
class DayStub {}

describe('legacy world guard', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'town/home/living', component: RoomStub },
          {
            path: 'town/world',
            canActivate: [legacyWorldGuard],
            runGuardsAndResolvers: 'paramsOrQueryParamsChange',
            children: [
              { path: '', pathMatch: 'full', children: [] },
            ],
          },
          { path: 'pixels/day', component: DayStub },
          { path: 'town', component: RoomStub },
          { path: 'pixels/life', component: RoomStub },
        ], withRouterConfig({ canceledNavigationResolution: 'computed' })),
        { provide: SESSION_CONTEXT, useValue: { currentUser: { id: 7 } } },
      ],
    });
  });

  function query(url: string): URLSearchParams {
    return new URL(url, 'http://localhost').searchParams;
  }

  it('replaces an in-app day link and Back returns to the original room', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/town/home/living?object=living-frame&date=2024-03-10');
    await harness.navigateByUrl('/town/world?day=2024-02-29&note=vault-secret-marker');
    const router = TestBed.inject(Router);
    expect(router.url).not.toContain('/town/world');
    expect(router.url).not.toContain('vault-secret-marker');
    expect(query(router.url).get('date')).toBe('2024-02-29');
    expect(query(router.url).get('next')).toBe('/town/home/living?object=living-frame&date=2024-03-10');
    expect(harness.routeNativeElement?.textContent).toContain('day');

    const location = TestBed.inject(Location);
    expect(location.path()).toContain('/pixels/day');
    const state = location.getState() as { suiteReturnSource?: { path?: string } };
    expect(state.suiteReturnSource?.path).toContain('/pixels/day');
    // The harness does not bootstrap the app, so the popstate listener that
    // initialNavigation installs in main.ts is not running yet.
    router.setUpLocationChangeListener();
    location.back();
    const deadline = Date.now() + 2000;
    while (Date.now() < deadline && router.url.split('?')[0] !== '/town/home/living') {
      await new Promise(resolve => setTimeout(resolve, 50));
      harness.detectChanges();
    }
    await harness.fixture.whenStable();
    expect(router.url.split('?')[0]).withContext(location.path()).toBe('/town/home/living');
    expect(location.path().split('?')[0]).toBe('/town/home/living');
    expect(query(router.url).get('date')).toBe('2024-03-10');
    expect(query(location.path()).get('object')).toBe('living-frame');
    expect(router.url).not.toContain('2024-02-29');
    expect(location.path()).not.toContain('2024-02-29');
    expect(harness.routeNativeElement?.textContent).toContain('room');
  });

  it('sends a scene visit to the Pixels day and redirects a direct Monday in Los Angeles civil time', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/town/world?day=2024-02-29&from=year&year=2024&visit=2024-02-29');
    const router = TestBed.inject(Router);
    expect(router.url).not.toContain('/town/world');
    expect(query(router.url).get('date')).toBe('2024-02-29');
    expect(query(router.url).get('from')).toBe('year');
    expect(query(router.url).get('year')).toBe('2024');
    expect(harness.routeNativeElement?.textContent).toContain('day');

    await harness.navigateByUrl('/town/world?visit=2026-10-12');
    expect(router.url).not.toContain('/town/world');
    expect(query(router.url).get('date')).toBe('2026-10-12');

    await harness.navigateByUrl('/town/world');
    expect(router.url.split('?')[0]).toBe('/town');
    expect(harness.routeNativeElement?.textContent).toContain('room');

    await harness.navigateByUrl('/town/world?day=2024-02-29&from=year&from=life');
    expect(router.url).not.toContain('/town/world');
    expect(query(router.url).get('date')).toBe('2024-02-29');

    await harness.navigateByUrl('/town/world?week=2026-03-09');
    expect(router.url).not.toContain('/town/world');
    expect(query(router.url).get('date')).toBe('2026-03-09');
    expect(router.url).not.toContain('2026-03-02');
    expect(harness.routeNativeElement?.textContent).toContain('day');

    await harness.navigateByUrl('/town/world?day=2023-02-29&week=2024-02-26');
    expect(query(router.url).get('date')).toBe('2023-02-29');
    expect(router.url).not.toContain('2024-02-26');
    expect(query(router.url).get('from')).toBeNull();
    expect(query(router.url).get('next')).toBe('/town');
  });
});