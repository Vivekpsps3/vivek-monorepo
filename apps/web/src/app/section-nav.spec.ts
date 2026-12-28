import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { UiSectionNavComponent, type UiSectionNavItem } from '@vivek/ui';
import { financeSections } from '../../../finance/frontend/src/public-api';
import { mediaSections, routes as mediaRoutes } from '../../../media/frontend/src/public-api';
import { travelSections, routes as travelRoutes } from '../../../travel/frontend/src/public-api';

@Component({ standalone: true, template: '' })
class Blank {}

describe('section nav', () => {
  it('uses the app-owned destinations in the local layouts', () => {
    const travelLayout = travelRoutes[0].component;
    const mediaLayout = mediaRoutes[0].component;
    if (!travelLayout || !mediaLayout) throw new Error('section layouts are missing from the public routes');
    expect(new travelLayout().sections).toBe(travelSections);
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: Blank }])] });
    const media = TestBed.createComponent(mediaLayout);
    expect(media.componentInstance.sections).toBe(mediaSections);
  });

  it('keeps Library as the mixed destination and carries Discover kind', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: Blank }])] });
    const router = TestBed.inject(Router);
    const mediaLayout = mediaRoutes[0].component;
    if (!mediaLayout) throw new Error('media layout missing');
    await router.navigateByUrl('/media/library?kind=artist&status=following&sort=title&q=harbor&offset=24');
    const fixture = TestBed.createComponent(mediaLayout);
    fixture.detectChanges();
    const href = (name: string) => {
      const link = [...fixture.nativeElement.querySelectorAll('a')].find(anchor => anchor.textContent?.trim() === name) as HTMLAnchorElement;
      return new URL(link.getAttribute('href') || '', 'http://local');
    };
    expect(href('Library').pathname).toBe('/media/library');
    expect(href('Library').search).toBe('');
    expect(href('Discover').pathname).toBe('/media/discover');
    expect(href('Discover').searchParams.get('kind')).toBe('artist');
    expect(href('Now').pathname).toBe('/media');
    expect(href('Calendar').pathname).toBe('/media/calendar');
    expect([...fixture.nativeElement.querySelectorAll('a')].map(anchor => anchor.textContent?.trim())).toEqual([
      'Now',
      'Library',
      'Discover',
      'Calendar',
    ]);
  });

  it('marks one canonical or compatible destination current', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: '**', component: Blank }])] });
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(UiSectionNavComponent);
    fixture.componentRef.setInput('label', 'Sections');
    fixture.componentRef.setInput('items', [...financeSections, ...travelSections, ...mediaSections] satisfies UiSectionNavItem[]);

    for (const [url, expected] of [
      ['/finance', '/finance'],
      ['/finance/have?t=assets', '/finance/have'],
      ['/finance/have?t=holdings', '/finance/have?t=holdings'],
      ['/finance/pay?month=2026-10&history=1', '/finance/pay'],
      ['/finance/bills?kind=bill&status=active', '/finance/bills'],
      ['/finance/spending?t=calendar&receipts=1', '/finance/spending?t=calendar'],
      ['/finance/spending?t=activity&receipts=1', '/finance/imports'],
      ['/finance/imports?start=bank', '/finance/imports'],
      ['/travel/trips/9', '/travel'],
      ['/travel/terminal?object=desk', '/travel/terminal'],
      ['/travel/trips/2', '/travel'],
      ['/travel/calendar', '/travel/calendar'],
      ['/media/library?kind=book&q=harbor&offset=24', '/media/library'],
      ['/media/library?kind=album&status=completed', '/media/library'],
      ['/media/item/3', '/media/library'],
      ['/media/search', '/media/discover'],
      ['/media/add', '/media/library'],
    ]) {
      await router.navigateByUrl(url);
      fixture.detectChanges();
      const links = [...fixture.nativeElement.querySelectorAll('a[aria-current="page"]')] as HTMLAnchorElement[];
      expect(links.map(link => link.getAttribute('href'))).withContext(url).toEqual([expected]);
    }
  });
});
