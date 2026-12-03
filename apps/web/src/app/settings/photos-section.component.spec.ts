import { provideRouter } from '@angular/router';
import { TestBed, fakeAsync, flushMicrotasks } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';
import { ConfirmService } from '@vivek/ui';
import { SessionService } from '../platform/session.service';
import { PhotoConnectionService } from '../platform/photo-connection.service';
import { PhotoVaultGate, PhotosSectionComponent } from './photos-section.component';

const ORIGIN = 'https://photos.synthetic.test';
const KEY = 'synthetic-photo-key-photo02';

describe('Photos settings section', () => {
  afterEach(() => TestBed.resetTestingModule());

  function setup(exists: boolean | null, unlocked = true) {
    const users = new BehaviorSubject<{ id: number } | null>({ id: 7 });
    const cleared = new Subject<void>();
    const invalidated = new Subject<void>();
    const changed = new Subject<void>();
    const unlocked$ = new BehaviorSubject(unlocked);
    const session = { user$: users, cleared$: cleared, get currentUser() { return users.value; } };
    const photos = {
      invalidated$: invalidated,
      changed$: changed,
      capability: () => null as { origin: string; version: string } | null,
      savedOrigin: () => Promise.resolve(null as string | null),
      readSavedKey: () => Promise.resolve(null as { origin: string; apiKey: string } | null),
      probe: jasmine.createSpy('probe'),
      disconnect: jasmine.createSpy('disconnect').and.callFake(async () => {
        invalidated.next();
        return { removed: true };
      }),
    };
    const gate = {
      exists: () => Promise.resolve(exists),
      open: () => Promise.resolve({
        get isUnlocked() { return unlocked$.value; },
        whenReady: () => Promise.resolve(),
        unlocked$,
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: session },
        { provide: PhotoConnectionService, useValue: photos },
        { provide: PhotoVaultGate, useValue: gate },
        { provide: ConfirmService, useValue: { ask: () => Promise.resolve(true) } },
      ],
    });
    const fixture = TestBed.createComponent(PhotosSectionComponent);
    fixture.detectChanges();
    return { fixture, photos, invalidated, unlocked$ };
  }

  it('shows a locked vault without a key field', fakeAsync(() => {
    const { fixture } = setup(true, false);
    flushMicrotasks();
    fixture.detectChanges();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Finance is locked.');
    expect(text).toContain('Unlock Finance');
    expect(fixture.nativeElement.querySelector('#photo-api-key')).toBeNull();
    const link = fixture.nativeElement.querySelector('a[href*="/finance/vault/unlock"]') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toContain('next');
    fixture.destroy();
  }));

  it('offers vault setup when Finance has no vault', fakeAsync(() => {
    const { fixture } = setup(false);
    flushMicrotasks();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Create a Finance vault');
    expect(fixture.nativeElement.querySelector('#photo-api-key')).toBeNull();
    fixture.destroy();
  }));

  it('keeps a failed draft, focuses the status, and clears the key after disconnect', fakeAsync(() => {
    const { fixture, photos } = setup(true, true);
    flushMicrotasks();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component.status()).toBe('Not connected.');
    expect(fixture.nativeElement.querySelector('#photo-api-key')).not.toBeNull();
    component.origin.set(ORIGIN);
    component.apiKey.set(KEY);
    photos.probe.and.resolveTo({
      published: true,
      keepDraft: true,
      state: 'invalid',
      origin: ORIGIN,
      version: null,
      message: 'Could not test the photo server. The saved draft is still here.',
    });
    void component.testConnection();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.origin()).toBe(ORIGIN);
    expect(component.apiKey()).toBe(KEY);
    expect(component.showRetry()).toBeTrue();
    expect(component.status()).not.toContain(KEY);
    expect(document.activeElement).toBe(fixture.nativeElement.querySelector('#photo-status'));
    void component.disconnect();
    flushMicrotasks();
    fixture.detectChanges();
    expect(component.apiKey()).toBe('');
    expect(component.origin()).toBe('');
    expect(component.status()).toBe('Not connected.');
    expect(document.activeElement?.id).toBe('photo-origin');
    fixture.destroy();
  }));
});
