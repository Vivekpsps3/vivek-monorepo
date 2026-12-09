import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { DayPhotosComponent } from './day-photos.component';
import { PhotoConnectionService, emptyExclusions, type DayRead } from '../platform/photo-connection.service';

const DATE = '2024-03-10';
const ORIGIN = 'https://photos.synthetic.test';

function asset(id: string, clock: string): DayRead['assets'][number] {
  return { id, fileCreatedAt: '2024-03-10T08:30:00.000Z', localOffsetHours: -8, captureClock: clock };
}

function ready(date: string, assets: DayRead['assets'], extras: Partial<DayRead> = {}): DayRead {
  return {
    published: true,
    keepDate: true,
    state: 'ready',
    date,
    assets,
    nextCursor: null,
    total: assets.length,
    empty: assets.length === 0,
    missingCaptureDate: 0,
    excluded: emptyExclusions(),
    message: '',
    ...extras,
  };
}

describe('Pixels day photos', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(connected = true) {
    const changed = new Subject<void>();
    let capability = connected
      ? { ownerId: 1, origin: ORIGIN, version: '3.3.5', immichUserId: 'user-a' }
      : null;
    const photos = {
      changed$: changed,
      capability: () => capability,
      readDay: jasmine.createSpy('readDay').and.resolveTo({ ...ready(DATE, []), state: 'disconnected', message: 'Photos are not connected.' }),
      thumbnail: jasmine.createSpy('thumbnail').and.resolveTo({ state: 'failed' }),
      rememberPhotos: jasmine.createSpy('rememberPhotos'),
      disconnect() {
        capability = null;
        changed.next();
      },
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: PhotoConnectionService, useValue: photos }],
    });
    const fixture = TestBed.createComponent(DayPhotosComponent);
    fixture.componentRef.setInput('date', DATE);
    const render = () => {
      fixture.detectChanges();
      TestBed.flushEffects();
    };
    return { fixture, photos, changed, component: fixture.componentInstance, render };
  }

  it('keeps a disconnected source distinct from an empty day', fakeAsync(() => {
    const { fixture, photos, render } = setup(false);
    render();
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Photos are not connected.');
    expect(text).not.toContain('No photos on this day.');
    expect(photos.readDay).toHaveBeenCalledOnceWith(DATE, null);
    expect(fixture.nativeElement.querySelector('[data-source="photos"]')?.getAttribute('data-source-state')).toBe('absent');
    expect(fixture.nativeElement.querySelector('[data-photo-filter="timeline"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('a')).toBeNull();
    fixture.destroy();
  }));

  it('shows timeline photos without treating a failure as an empty day', fakeAsync(() => {
    const { fixture, photos, component, render } = setup();
    photos.readDay.and.resolveTo(ready(DATE, [asset('asset-a', '00:30'), asset('asset-b', '01:30')], {
      total: 2,
      missingCaptureDate: 1,
      excluded: { locked: 1, trash: 1, hidden: 0, archive: 1, partner: 1 },
      nextCursor: 'page-2',
    }));
    render();
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Photos on 2024-03-10.');
    expect(text).toContain('00:30');
    expect(text).toContain('Locked assets stay excluded.');
    expect(text).toContain('Trash assets stay excluded.');
    expect(text).toContain('Archived assets stay excluded.');
    expect(text).toContain('Partner assets stay excluded.');
    expect(text).toContain('1 asset has no capture time zone and is not on a day.');
    expect(text).not.toContain('No photos on this day.');
    expect(component.openUrl('asset-a')).toBe(`${ORIGIN}/photos/asset-a`);
    expect(component.openUrl('asset-a')).not.toContain('api_key');
    expect(fixture.nativeElement.querySelector('[data-source-state]')?.getAttribute('data-source-state')).toBe('ready');
    photos.readDay.and.resolveTo(ready(DATE, [], {
      state: 'unreachable',
      total: 0,
      empty: false,
      message: 'The photo server did not respond. This is not an empty day.',
    }));
    component.retry();
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('This is not an empty day.');
    expect(fixture.nativeElement.textContent).not.toContain('No photos on this day.');
    fixture.destroy();
  }));

  it('ignores a losing day response after disconnect and keeps the selected day', fakeAsync(() => {
    const { fixture, photos, changed, component, render } = setup();
    let resolve: (page: DayRead) => void = () => undefined;
    photos.readDay.and.returnValue(new Promise<DayRead>(done => { resolve = done; }));
    render();
    flushMicrotasks();
    photos.disconnect();
    resolve(ready(DATE, [asset('asset-a', '00:30')]));
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets()).toEqual([]);
    expect(component.date()).toBe(DATE);
    expect(fixture.nativeElement.textContent).toContain('Photos are not connected.');
    expect(fixture.nativeElement.textContent).not.toContain('00:30');
    expect(changed.observers.length).toBeGreaterThan(0);
    fixture.destroy();
  }));

  it('drops a late page when the selected day changes', fakeAsync(() => {
    const { fixture, photos, component, render } = setup();
    const pending: Record<string, (page: DayRead) => void> = {};
    photos.readDay.and.callFake((date: string) => new Promise<DayRead>(done => { pending[date] = done; }));
    render();
    flushMicrotasks();
    expect(pending[DATE]).toEqual(jasmine.any(Function));
    fixture.componentRef.setInput('date', '2024-03-11');
    fixture.detectChanges();
    TestBed.flushEffects();
    flushMicrotasks();
    pending[DATE]!(ready(DATE, [asset('asset-a', '00:30')]));
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets()).toEqual([]);
    expect(component.date()).toBe('2024-03-11');
    pending['2024-03-11']!(ready('2024-03-11', [asset('asset-c', '02:30')]));
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets().map(item => item.id)).toEqual(['asset-c']);
    expect(fixture.nativeElement.textContent).toContain('Photos on 2024-03-11.');
    expect(fixture.nativeElement.textContent).not.toContain('00:30');
    fixture.destroy();
  }));

  it('displays a policy-compatible thumbnail and clears it when the view is destroyed', fakeAsync(() => {
    const { fixture, photos, component, render } = setup();
    photos.readDay.and.resolveTo(ready(DATE, [asset('asset-a', '00:30')]));
    photos.thumbnail.and.resolveTo({ state: 'ready', src: 'data:image/png;base64,eA==' });
    render();
    flushMicrotasks();
    fixture.detectChanges();
    void component.showThumb('asset-a');
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets()[0]?.thumbUrl).toBe('data:image/png;base64,eA==');
    fixture.destroy();
    expect(component.assets()).toEqual([]);
  }));
});
