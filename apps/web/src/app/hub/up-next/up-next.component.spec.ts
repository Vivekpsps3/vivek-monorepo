import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController,provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture,TestBed,fakeAsync,tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ToastService } from '@vivek/ui';
import type { TravelEvent } from '../hub-decode';
import { UpNextComponent } from './up-next.component';

function reminderEvent(): TravelEvent {
  return { id: 7, kind: 'reminder', date: '2026-12-24', time: '09:00', tz: null, title: 'Check in', overdue: true,
    trip_id: 12, trip_title: 'Kyoto', href: '/travel/trips/12',
    reminder: { id: 7, title: 'Check in', due_at: '2026-12-24T09:00', done: false, kind: 'flight', notes: 'Keep this note' } };
}

describe('Up next reminder actions and source states', () => {
  let fixture: ComponentFixture<UpNextComponent>;
  let http: HttpTestingController;
  let event: TravelEvent;
  let undo: (() => void) | undefined;
  let toast: { success: jasmine.Spy; error: jasmine.Spy };
  const payload = { title: 'Check in', due_at: '2026-12-24T09:00', done: true, kind: 'flight', notes: 'Keep this note' };

  beforeEach(() => {
    undo = undefined;
    toast = { success: jasmine.createSpy('success').and.callFake((_message: string, action: () => void) => { undo = action; }), error: jasmine.createSpy('error') };
    TestBed.configureTestingModule({ imports: [UpNextComponent], providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: ToastService, useValue: toast }] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UpNextComponent);
    event = reminderEvent();
    for (const [key, value] of Object.entries({ ownerId: 1, today: new Date(2026, 11, 25),
      travel: { next_trip: null, up_next: [event] }, travelState: 'ready', mediaState: 'empty', financeState: 'locked' })) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); http.verify(); });
  function done(): HTMLButtonElement { return fixture.nativeElement.querySelector('.done-check'); }

  it('sends one complete replacement, retains the done row, and Undo restores every field', () => {
    done().click(); done().click();
    fixture.detectChanges();
    expect(done().disabled).toBeTrue();
    const request = http.expectOne('/travel/api/reminders/7');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual(payload);
    request.flush({}); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('li.done')).not.toBeNull();
    expect(toast.success).toHaveBeenCalledWith('Reminder marked done.', jasmine.any(Function));
    undo!();
    const restored = http.expectOne('/travel/api/reminders/7');
    expect(restored.request.body).toEqual({ ...payload, done: false });
    restored.flush({}); fixture.detectChanges();
    expect(done().disabled).toBeFalse();
    expect(fixture.nativeElement.querySelector('li.done')).toBeNull();
  });

  it('rolls back a failed Done, allows retry, and rolls back a failed Undo', () => {
    done().click();
    http.expectOne('/travel/api/reminders/7').flush({}, { status: 503, statusText: 'Offline' });
    fixture.detectChanges();
    expect(done().disabled).toBeFalse();
    expect(event.reminder?.done).toBeFalse();
    expect(toast.error).toHaveBeenCalledWith('Couldn\'t mark "Check in" done. Try again.');
    done().click(); http.expectOne('/travel/api/reminders/7').flush({});
    undo!(); http.expectOne('/travel/api/reminders/7').flush({}, { status: 503, statusText: 'Offline' });
    fixture.detectChanges();
    expect(event.reminder?.done).toBeTrue();
    expect(toast.error).toHaveBeenCalledWith('Couldn\'t undo "Check in". Try again.');
  });

  it('ends a hung reminder write at eight seconds and restores the draft', fakeAsync(() => {
    done().click();
    const request = http.expectOne('/travel/api/reminders/7');
    tick(8_000); fixture.detectChanges();
    expect(request.cancelled).toBeTrue();
    expect(event.reminder?.done).toBeFalse();
    expect(done().disabled).toBeFalse();
  }));

  for (const change of ['owner', 'reload', 'dispose'] as const) {
    it(`cancels a pending write on ${change} and cannot publish its success`, () => {
      done().click();
      const request = http.expectOne('/travel/api/reminders/7');
      if (change === 'owner') fixture.componentRef.setInput('ownerId', 2);
      if (change === 'reload') fixture.componentRef.setInput('travelPending', true);
      if (change === 'dispose') fixture.destroy(); else fixture.detectChanges();
      expect(request.cancelled).toBeTrue();
      expect(event.reminder?.done).toBeFalse();
      expect(toast.success).not.toHaveBeenCalled();
    });
  }

  it('invalidates a previous successful Undo after the source reloads', () => {
    done().click(); http.expectOne('/travel/api/reminders/7').flush({});
    fixture.componentRef.setInput('travel', { next_trip: null, up_next: [] }); fixture.detectChanges();
    undo!(); http.expectNone('/travel/api/reminders/7');
  });

  it('keeps usable rows and source recovery with filters, stale data and expiration', () => {
    fixture.componentRef.setInput('mediaState', 'unavailable'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Check in');
    expect(fixture.nativeElement.textContent).toContain("Couldn't load Media dates.");
    const retry = spyOn(fixture.componentInstance.retryMedia, 'emit');
    (fixture.nativeElement.querySelector('.source-state button') as HTMLButtonElement).click();
    expect(retry).toHaveBeenCalled();
    fixture.componentInstance.toggleSource('travel'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('Check in');
    expect(fixture.nativeElement.textContent).toContain('Media dates');
    fixture.componentInstance.toggleSource('travel');
    fixture.componentRef.setInput('travelState', 'stale');
    fixture.componentRef.setInput('travelUpdatedAt', Date.now()); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Updated just now');
    expect(done().disabled).toBeTrue();
    fixture.componentRef.setInput('mediaState', 'expired'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Your session ended. Sign in again to see what's up next.");
    expect(fixture.nativeElement.querySelector('li')).toBeNull();
  });

  it('exposes only a Finance integer and clears it on lock', () => {
    fixture.componentRef.setInput('financeState', 'ready'); fixture.componentRef.setInput('billsDue', 2); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('2 bills due this week');
    expect(fixture.nativeElement.querySelector('.finance-row a').getAttribute('href')).toBe('/finance/bills');
    fixture.componentRef.setInput('financeState', 'locked'); fixture.componentRef.setInput('billsDue', null); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain('2 bills');
    expect(fixture.nativeElement.textContent).toContain('Bills hidden: Finance is locked');
  });
  it('shows the ruled 14-day list and keeps an owning-app link for the source calendar', () => {
    fixture.componentRef.setInput('travel', { next_trip: null, up_next: Array.from({ length: 7 }, (_, index) => ({
      ...event, id: index + 1, kind: 'trip_start', reminder: null, overdue: false, time: null,
      date: index === 0 ? '2026-12-25' : index === 1 ? '2026-12-26' : '2027-01-03', title: `Trip ${index + 1}`,
    })) });
    fixture.detectChanges();
    const links = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.event-title'));
    expect(links.map(link => link.textContent?.trim())).toEqual(['Trip 1', 'Trip 2', 'Trip 3', 'Trip 4', 'Trip 5', 'Trip 6', 'Trip 7']);
    expect(fixture.nativeElement.textContent).toContain('Tomorrow');
    expect(fixture.nativeElement.querySelector('.more a').getAttribute('href')).toBe('/travel/calendar');
    expect(fixture.nativeElement.textContent).toContain('Trip 4');
    expect(fixture.nativeElement.textContent).toContain('Trip 7');
  });

  it('scopes the empty window to successful reads and keeps one planning action', () => {
    fixture.componentRef.setInput('travel', { next_trip: null, up_next: [] });
    fixture.componentRef.setInput('financeState', 'empty'); fixture.componentRef.setInput('billsDue', 0);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No Travel or Media events in the next 14 days.');
    expect(fixture.nativeElement.querySelectorAll('a').length).toBe(2);
    expect(fixture.nativeElement.querySelector('ui-button a').getAttribute('href')).toBe('/travel/trips/new');
    fixture.componentRef.setInput('mediaState', 'unavailable'); fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No Travel events in the next 14 days.');
    expect(fixture.nativeElement.textContent).toContain("Couldn't load Media dates.");
  });

  it('keeps slow and failed sources independent of empty and disabled filters', () => {
    fixture.componentRef.setInput('travel', null);
    fixture.componentRef.setInput('travelState', 'loading');
    fixture.componentRef.setInput('financeState', 'unavailable');
    fixture.detectChanges();
    const result = fixture.nativeElement.querySelector('.result');
    expect(result.textContent).toContain('No Media events in the next 14 days.');
    expect(fixture.nativeElement.textContent).toContain("Couldn't load bill count.");
    expect(fixture.nativeElement.textContent).not.toContain('Plan a trip');
    fixture.componentInstance.toggleSource('media');
    fixture.detectChanges();
    expect(result.textContent).toContain('Checking dates');
    fixture.componentRef.setInput('travelState', 'unavailable');
    fixture.detectChanges();
    expect(result.textContent.trim()).toBe('');
    expect(fixture.nativeElement.textContent).toContain("Couldn't load Travel dates.");
    fixture.componentInstance.toggleSource('travel');
    fixture.detectChanges();
    expect(result.textContent).toContain('Select Travel or Media');
    expect(fixture.nativeElement.textContent).not.toContain("Couldn't load Travel dates.");
  });

  it('labels release and due dates even after watching or completion', () => {
    event.reminder!.done = true;
    fixture.componentRef.setInput('expanded', true);
    fixture.componentRef.setInput('windowStart', '2026-12-01');
    fixture.componentRef.setInput('windowEnd', '2026-12-31');
    fixture.componentRef.setInput('mediaState', 'ready');
    fixture.componentRef.setInput('media', { calendars: [{ days: [{ date: event.date, events: [
      { type: 'episode', title: 'Pilot', watched: true, entry_id: 1, release_status: 'scheduled' },
    ] }] }] });
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('2 events in December 2026.');
    expect(el.textContent).toContain('Release · Watched');
    expect(el.textContent).toContain('Due · Completed');
    expect(el.querySelector('time')?.dateTime).toBe(event.date);
    expect(el.querySelector('time')?.textContent).toContain('December 24, 2026');
    fixture.componentInstance.toggleSource('media');
    fixture.detectChanges();
    expect(el.querySelector('details')?.textContent).not.toContain('Media');
    expect(el.querySelector('details')?.textContent).toContain('Travel');
    expect(el.textContent).toContain('1 Travel event in December 2026.');
    fixture.componentInstance.toggleSource('media');
    fixture.componentRef.setInput('media', null);
    fixture.componentRef.setInput('mediaState', 'unavailable');
    fixture.detectChanges();
    expect(el.textContent).toContain('1 Travel event in December 2026.');
    expect(el.textContent).toContain("Couldn't load Media dates.");
  });

  it('opens the agenda on the selected date, including an empty day', () => {
    fixture.componentRef.setInput('expanded', true);
    fixture.componentRef.setInput('windowStart', '2026-12-01');
    fixture.componentRef.setInput('windowEnd', '2026-12-31');
    fixture.componentRef.setInput('agendaDate', '2026-12-24');
    fixture.componentRef.setInput('focusAgendaDate', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('#agenda-2026-12-24')).not.toBeNull();
    fixture.componentRef.setInput('agendaDate', '2026-12-26');
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Nothing on this date.');
    expect(fixture.nativeElement.querySelector('#agenda-2026-12-26')).not.toBeNull();
  });
});
