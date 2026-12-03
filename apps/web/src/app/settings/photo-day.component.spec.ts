import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { PhotoDayComponent } from './photo-day.component';
import { PhotoConnectionService, emptyExclusions, type DayRead } from '../platform/photo-connection.service';

const DATE = '2024-03-10';

function asset(id: string, clock: string): DayRead['assets'][number] {
  return { id, fileCreatedAt: '2024-03-10T08:30:00.000Z', localOffsetHours: -8, captureClock: clock };
}

function ready(assets: DayRead['assets'], extras: Partial<DayRead> = {}): DayRead {
  return {
    published: true,
    keepDate: true,
    state: 'ready',
    date: DATE,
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

describe('Photo day view', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(connected = true) {
    const changed = new Subject<void>();
    let capability = connected
      ? { ownerId: 1, origin: 'https://photos.synthetic.test', version: '3.3.5', immichUserId: 'user-a' }
      : null;
    const photos = {
      changed$: changed,
      capability: () => capability,
      readDay: jasmine.createSpy('readDay'),
      thumbnail: jasmine.createSpy('thumbnail').and.resolveTo({ state: 'failed' }),
      rememberPhotos: jasmine.createSpy('rememberPhotos'),
      disconnect() {
        capability = null;
        changed.next();
      },
    };
    TestBed.configureTestingModule({
      providers: [{ provide: PhotoConnectionService, useValue: photos }],
    });
    const fixture = TestBed.createComponent(PhotoDayComponent);
    fixture.detectChanges();
    return { fixture, photos, changed, component: fixture.componentInstance };
  }

  it('keeps a disconnected day distinct from an empty day', fakeAsync(() => {
    const { fixture, photos, component } = setup(false);
    component.day.set(DATE);
    void component.showDay();
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Photos are not connected.');
    expect(text).not.toContain('No photos on this day.');
    expect(component.day()).toBe(DATE);
    expect(photos.readDay).not.toHaveBeenCalled();
    fixture.destroy();
  }));

  it('shows exclusions, a missing capture zone, and a failed thumb without calling the day empty', fakeAsync(() => {
    const { fixture, photos, component } = setup();
    photos.readDay.and.resolveTo(ready([asset('asset-a', '00:30'), asset('asset-b', '01:30')], {
      total: 2,
      empty: false,
      missingCaptureDate: 1,
      excluded: { locked: 1, trash: 2, hidden: 0, archive: 0, partner: 0 },
      nextCursor: 'page-2',
    }));
    component.day.set(DATE);
    void component.showDay();
    flushMicrotasks();
    fixture.detectChanges();
    void component.showThumb('asset-a');
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Photos on 2024-03-10.');
    expect(text).toContain('00:30');
    expect(text).toContain('Locked assets stay excluded.');
    expect(text).toContain('Trash assets stay excluded.');
    expect(text).toContain('1 asset has no capture time zone and is not on a day.');
    expect(text).toContain('Thumbnail failed.');
    expect(text).not.toContain('No photos on this day.');
    expect(component.assets().map(item => item.id)).toEqual(['asset-a', 'asset-b']);
    expect(photos.rememberPhotos).toHaveBeenCalledWith(['asset-a', 'asset-b']);
    fixture.destroy();
  }));

  it('pages without duplicating ids and keeps shown photos when the next page fails', fakeAsync(() => {
    const { fixture, photos, component } = setup();
    photos.readDay.and.returnValues(
      Promise.resolve(ready([asset('asset-a', '00:30')], { total: 2, nextCursor: 'page-2' })),
      Promise.resolve(ready([asset('asset-a', '00:30'), asset('asset-c', '02:30')], { total: 2 })),
    );
    component.day.set(DATE);
    void component.showDay();
    flushMicrotasks();
    fixture.detectChanges();
    void component.showMore();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets().map(item => item.id)).toEqual(['asset-a', 'asset-c']);
    photos.readDay.and.resolveTo({
      published: true,
      keepDate: true,
      state: 'unreachable',
      date: DATE,
      assets: [],
      nextCursor: null,
      total: 0,
      empty: false,
      missingCaptureDate: 0,
      excluded: emptyExclusions(),
      message: 'The photo server did not respond. This is not an empty day.',
    });
    component.nextCursor.set('page-3');
    void component.showMore();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets().map(item => item.id)).toEqual(['asset-a', 'asset-c']);
    expect(component.day()).toBe(DATE);
    expect(fixture.nativeElement.textContent).toContain('Photos already shown stay here.');
    expect(fixture.nativeElement.textContent).not.toContain('No photos on this day.');
    fixture.destroy();
  }));

  it('ignores a losing day response and keeps an empty day separate from exclusions', fakeAsync(() => {
    const { fixture, photos, component, changed } = setup();
    let resolve: (page: DayRead) => void = () => undefined;
    photos.readDay.and.returnValue(new Promise<DayRead>(done => { resolve = done; }));
    component.day.set(DATE);
    void component.showDay();
    flushMicrotasks();
    changed.next();
    resolve(ready([asset('asset-a', '00:30')]));
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.assets()).toEqual([]);
    expect(component.day()).toBe(DATE);
    expect(fixture.nativeElement.textContent).toContain('Choose a day to read its photos.');
    photos.readDay.and.resolveTo(ready([], {
      empty: true,
      total: 0,
      excluded: { locked: 1, trash: 0, hidden: 0, archive: 0, partner: 0 },
    }));
    component.day.set(DATE);
    void component.showDay();
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('No photos on this day.');
    expect(text).toContain('Locked assets stay excluded.');
    expect(text).not.toContain('Photos are not connected.');
    fixture.destroy();
  }));

  it('stops later thumbnails when the key is rejected', fakeAsync(() => {
    const { fixture, photos, component } = setup();
    photos.readDay.and.resolveTo(ready([asset('asset-a', '00:30'), asset('asset-b', '01:30')]));
    photos.thumbnail.and.resolveTo({ state: 'rejected' });
    component.day.set(DATE);
    void component.showDay();
    flushMicrotasks();
    fixture.detectChanges();
    void component.showThumb('asset-a');
    flushMicrotasks();
    fixture.detectChanges();
    photos.thumbnail.calls.reset();
    void component.showThumb('asset-b');
    flushMicrotasks();
    expect(photos.thumbnail).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('rejected the key');
    expect(fixture.nativeElement.textContent).not.toContain('No photos on this day.');
    expect(component.day()).toBe(DATE);
    fixture.destroy();
  }));
});
