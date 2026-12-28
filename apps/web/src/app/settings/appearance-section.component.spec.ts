import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { SessionService } from '../platform/session.service';
import { DEFAULT_SCENE_PREFERENCE, scenePreferenceKey, type ScenePreference } from '../platform/scene-appearance';

function preference(patch: Partial<ScenePreference> = {}): ScenePreference {
  return { ...DEFAULT_SCENE_PREFERENCE, ...patch };
}
import { SCENE_SAVE_ERROR, SceneAppearanceService } from '../platform/scene-appearance.service';
import { AppearanceSectionComponent } from './appearance-section.component';

describe('AppearanceSectionComponent seasons', () => {
  let user: BehaviorSubject<{ id: number } | null>;

  function clear(): void {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('town.scene.v1.')) localStorage.removeItem(key);
    }
  }

  beforeEach(() => {
    clear();
    TestBed.resetTestingModule();
    user = new BehaviorSubject<{ id: number } | null>({ id: 4 });
    TestBed.configureTestingModule({
      imports: [AppearanceSectionComponent],
      providers: [
        provideRouter([]),
        { provide: SessionService, useValue: { user$: user } },
      ],
    });
  });

  afterEach(() => clear());

  function render() {
    const fixture = TestBed.createComponent(AppearanceSectionComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    return { fixture, el };
  }

  function control(el: HTMLElement, name: string): HTMLButtonElement {
    const found = [...el.querySelectorAll('button')].find(item => item.textContent?.trim() === name);
    if (!(found instanceof HTMLButtonElement)) throw new Error(`missing ${name}`);
    return found;
  }

  function selectSeason(el: HTMLElement, value: string): void {
    const select = el.querySelector<HTMLSelectElement>('#town-season')!;
    select.value = value;
    select.dispatchEvent(new Event('change'));
  }

  it('previews, discards, saves, and reloads an explicit season without a server write', () => {
    const { fixture, el } = render();
    const service = TestBed.inject(SceneAppearanceService);
    service.at.set(new Date(2026, 10, 30, 12));
    fixture.detectChanges();
    expect(el.querySelector('[data-season-preview]')?.textContent).toContain('Automatic, Autumn');
    expect(el.textContent).toContain('March through May');
    expect(el.textContent).toContain('December through February');
    selectSeason(el, 'winter');
    fixture.detectChanges();
    expect(el.textContent).toContain('Unsaved preview');
    expect(el.querySelector('[data-season-preview]')?.textContent).toContain('Winter');
    expect(localStorage.getItem(scenePreferenceKey(4))).toBeNull();
    const fetchSpy = spyOn(window, 'fetch');
    control(el, 'Discard preview').click();
    expect(document.activeElement).toBe(el.querySelector('#town-season'));
    fixture.detectChanges();
    expect(el.querySelector<HTMLSelectElement>('#town-season')?.value).toBe('automatic');
    expect(el.textContent).not.toContain('Unsaved preview');
    selectSeason(el, 'winter');
    fixture.detectChanges();
    control(el, 'Apply appearance').click();
    expect(document.activeElement?.textContent).toContain('Appearance applied on this device.');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem(scenePreferenceKey(4))!)).toEqual(preference({ season: 'winter' }));
    service.at.set(new Date(2026, 11, 1, 12));
    fixture.detectChanges();
    expect(service.presentation().season).toBe('winter');
    expect(el.querySelector('[data-season-preview]')?.textContent).toContain('Light snow');
    user.next({ id: 9 });
    fixture.detectChanges();
    expect(el.querySelector('[role="status"]')?.hasAttribute('hidden')).toBeTrue();
  });

  it('keeps a failed save in the session and clears it when the owner changes', () => {
    const { fixture, el } = render();
    localStorage.setItem(scenePreferenceKey(9), JSON.stringify({ season: 'spring', sound: true }));
    selectSeason(el, 'summer');
    fixture.detectChanges();
    spyOn(localStorage, 'setItem').and.throwError('blocked');
    control(el, 'Apply appearance').click();
    fixture.detectChanges();
    expect(document.activeElement?.textContent).toContain(SCENE_SAVE_ERROR);
    expect(el.textContent).toContain('Unsaved preview');
    user.next({ id: 9 });
    fixture.detectChanges();
    expect(el.textContent).not.toContain('Unsaved preview');
    expect(el.querySelector<HTMLSelectElement>('#town-season')?.value).toBe('spring');
    expect((el.querySelector('input[name="town-sound"]') as HTMLInputElement).checked).toBeTrue();
    expect(localStorage.getItem(scenePreferenceKey(4))).toBeNull();
  });

  it('offers no editor until someone is signed in, and the targets are 44px', () => {
    user.next(null);
    const { el } = render();
    expect(el.textContent).toContain('Sign in to save Town appearance on this device.');
    expect(el.querySelector('#town-season')).toBeNull();
    expect(control(el, 'Apply appearance').disabled).toBeTrue();
    user.next({ id: 4 });
    const fixture = TestBed.createComponent(AppearanceSectionComponent);
    fixture.detectChanges();
    const signedIn = fixture.nativeElement as HTMLElement;
    const sound = signedIn.querySelector<HTMLInputElement>('input[name="town-sound"]');
    expect(sound?.labels?.item(0)?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(signedIn.querySelector('#town-season')?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(control(signedIn, 'Apply appearance').getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(signedIn.querySelector('a')?.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  });

  it('previews a Town crop, sample field, and sample table', () => {
    const { el } = render();
    expect(el.querySelector('[data-town-crop] svg')).toBeTruthy();
    expect(el.querySelector('#appearance-sample-field')).toBeTruthy();
    expect(el.textContent).toContain('Sample ledger');
    expect(el.textContent).toContain('Harbor fare');
  });
});
