import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';
import { provideRouter } from '@angular/router';

describe('AppComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('should create the shell', () => {
    const fixture = TestBed.createComponent(AppComponent);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('anchors toasts below the masthead and keeps polite and assertive live regions', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const host = fixture.nativeElement.querySelector('.toast-host') as HTMLElement;
    expect(host).not.toBeNull();
    expect(host.querySelector('[role="status"][aria-live="polite"]')).not.toBeNull();
    expect(host.querySelector('[role="alert"][aria-live="assertive"]')).not.toBeNull();
    expect(host.querySelector('.toast-dismiss')).toBeNull();
    const style = getComputedStyle(host);
    expect(style.position).toBe('fixed');
    expect(parseFloat(style.top)).toBeGreaterThanOrEqual(56);
    expect(style.bottom === 'auto' || parseFloat(style.bottom) > 24).toBeTrue();
  });
});