import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastService } from '@vivek/ui';
import { HubHabitsComponent } from './hub-habits.component';

describe('HubHabitsComponent', () => {
  let fixture: ComponentFixture<HubHabitsComponent>;
  let http: HttpTestingController;
  const habit = { id: 4, name: 'Read', slot: 1, checked_today: false };
  const day = '2026-10-29';

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HubHabitsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ToastService, useValue: { error: jasmine.createSpy('error') } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HubHabitsComponent);
    fixture.componentRef.setInput('ownerId', 1);
    fixture.componentRef.setInput('habits', [{ ...habit }]);
    fixture.componentRef.setInput('day', day);
    fixture.componentRef.setInput('state', 'ready');
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function action(label: string): HTMLButtonElement {
    return [...fixture.nativeElement.querySelectorAll('button')].find(node =>
      node.textContent?.includes(label) || node.getAttribute('aria-label')?.includes(label)
    ) as HTMLButtonElement;
  }

  it('previews two open habits on a phone and can reveal the rest', () => {
    spyOn(window, 'matchMedia').and.returnValue({
      matches: true,
      media: '(max-width: 759px)',
      addEventListener() {},
      removeEventListener() {},
    } as unknown as MediaQueryList);
    fixture = TestBed.createComponent(HubHabitsComponent);
    fixture.componentRef.setInput('ownerId', 1);
    fixture.componentRef.setInput('day', day);
    fixture.componentRef.setInput('habits', [
      { id: 1, name: 'Read', slot: 1, checked_today: true },
      { id: 2, name: 'Walk', slot: 2, checked_today: false },
      { id: 3, name: 'Write', slot: 3, checked_today: false },
      { id: 4, name: 'Stretch', slot: 4, checked_today: true },
    ]);
    fixture.componentRef.setInput('state', 'ready');
    fixture.detectChanges();
    expect([...fixture.nativeElement.querySelectorAll('li .name')].map((node: HTMLElement) => node.textContent)).toEqual(['Walk', 'Write']);
    action('Check in').click();
    fixture.detectChanges();
    expect([...fixture.nativeElement.querySelectorAll('li .name')].map((node: HTMLElement) => node.textContent)).toEqual(['Walk', 'Write']);
    http.expectOne(request => request.url.startsWith('/api/town/habits/2/checkins') && request.method === 'POST')
      .flush({ day, checked: true, habit: { id: 2 }, town: { xp: 1, level: 1, level_xp_start: 0, next_level_xp: 10 } });
    fixture.detectChanges();
    const more = [...fixture.nativeElement.querySelectorAll('button')].find((node: HTMLButtonElement) => node.textContent?.includes('Show all 4 habits')) as HTMLButtonElement;
    more.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('li').length).toBe(4);
  });

  it('keeps every habit on a wide screen', () => {
    fixture.componentRef.setInput('habits', [
      { id: 1, name: 'Read', slot: 1, checked_today: false },
      { id: 2, name: 'Walk', slot: 2, checked_today: true },
      { id: 3, name: 'Write', slot: 3, checked_today: false },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('li').length).toBe(3);
    expect(fixture.nativeElement.textContent).not.toContain('Show all');
  });

  it('checks in through Town and offers Undo', () => {
    expect(action('Check in').getAttribute('aria-label')).toBe('Check in Read');
    action('Check in').click();
    fixture.detectChanges();
    const saved = http.expectOne(request => request.url.startsWith('/api/town/habits/4/checkins') && request.method === 'POST');
    expect(saved.request.body).toEqual({ day });
    expect(saved.request.params.get('tz')).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    saved.flush({ day, checked: true, habit: { id: 4 }, town: { xp: 1, level: 1, level_xp_start: 0, next_level_xp: 10 } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Undo');
    expect(action('Undo').getAttribute('aria-label')).toBe('Undo Read');
    action('Undo').click();
    const undone = http.expectOne(request => request.url.startsWith(`/api/town/habits/4/checkins/${day}`) && request.method === 'DELETE');
    expect(undone.request.params.get('tz')).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    undone.flush({ day, checked: false, habit: { id: 4 }, town: { xp: 1, level: 1, level_xp_start: 0, next_level_xp: 10 } });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Check in');
  });

  it('rolls back a failed check-in', () => {
    action('Check in').click();
    http.expectOne(request => request.url.startsWith('/api/town/habits/4/checkins')).flush({}, { status: 503, statusText: 'Offline' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Check in');
    expect(TestBed.inject(ToastService).error).toHaveBeenCalled();
  });
});
