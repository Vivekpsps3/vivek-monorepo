import { TestBed } from '@angular/core/testing';
import { UiSkeletonComponent } from './ui-skeleton.component';

describe('UiSkeletonComponent', () => {
  afterEach(() => document.documentElement.removeAttribute('data-theme'));

  it('uses static skeleton tones in both themes without a repeating shimmer', () => {
    TestBed.configureTestingModule({ imports: [UiSkeletonComponent] });
    const fixture = TestBed.createComponent(UiSkeletonComponent);
    fixture.detectChanges();
    const block = fixture.nativeElement.querySelector('.ui-skeleton__block') as HTMLElement | null;
    expect(block).not.toBeNull();

    document.documentElement.dataset['theme'] = 'light';
    const light = getComputedStyle(block!);
    expect(light.backgroundImage).toBe('none');
    expect(light.animationName === 'none' || light.animationName === '').toBeTrue();
    expect(light.backgroundColor).toBe('rgb(231, 236, 235)');

    document.documentElement.dataset['theme'] = 'dark';
    const dark = getComputedStyle(block!);
    expect(dark.backgroundImage).toBe('none');
    expect(dark.backgroundColor).toBe('rgb(36, 56, 68)');
  });
});
