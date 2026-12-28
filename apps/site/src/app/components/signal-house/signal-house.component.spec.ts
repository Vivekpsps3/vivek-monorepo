import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SignalHouseComponent } from './signal-house.component';
import { frameAt } from './signal-house.model';

describe('SignalHouseComponent', () => {
  let component: SignalHouseComponent;
  let fixture: ComponentFixture<SignalHouseComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SignalHouseComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SignalHouseComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('starts on the idle fictional frame', () => {
    expect(component.frame.step).toBe(0);
    expect(component.frame.event).toContain('fictional');
    expect(fixture.nativeElement.textContent).toContain('The Signal House');
  });

  it('steps through dispatch, duplicate suppression, interrupt, and surviving receipt', () => {
    component.sendDispatch();
    expect(component.frame.slots[0]).toBe('01');
    component.next();
    expect(component.frame.receipt).toBe('01');
    component.sendDispatch();
    expect(component.frame.slots[1]).toBe('02');
    component.sendDispatch();
    expect(component.frame.duplicateSuppressed).toBeTrue();
    component.interruptStation();
    expect(component.frame.interrupted).toBe('east');
    component.sendDispatch();
    expect(component.frame.slots[2]).toBe('03');
    component.switchBanks();
    expect(component.frame.activeBank).toBe('east');
    component.switchBanks();
    expect(component.frame.receipt).toBe('03');
    expect(component.frame.activeBank).toBe('west');
  });

  it('moves with previous, reset, and keyboard steps', () => {
    component.next();
    component.next();
    expect(component.step).toBe(2);
    component.previous();
    expect(component.step).toBe(1);
    component.reset();
    expect(component.step).toBe(0);
    component.onKey(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(component.step).toBe(1);
    component.onKey(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(component.step).toBe(0);
    component.onKey(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(component.step).toBe(0);
    component.onKey(new KeyboardEvent('keydown', { key: 'End' }));
    expect(component.step).toBe(component.lastStep);
  });

  it('keeps a synchronized event list as the demonstration advances', () => {
    component.next();
    component.next();
    fixture.detectChanges();
    const events = fixture.nativeElement.querySelectorAll('.signal-house__events li');
    expect(events.length).toBe(3);
    expect(events[2].getAttribute('aria-current')).toBe('step');
    expect(fixture.nativeElement.textContent).toContain('Wheel');
    expect(fixture.nativeElement.textContent).toContain('Surviving queue');
    expect(fixture.nativeElement.querySelectorAll('.signal-house__status').length).toBe(1);
    expect(fixture.nativeElement.querySelector('.signal-house__actions')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.signal-house__stepper')).toBeTruthy();
  });

  it('clamps frames outside the script', () => {
    expect(frameAt(-4).step).toBe(0);
    expect(frameAt(99).step).toBe(component.lastStep);
  });

  it('keeps a shoreline elevation and two readable station rooms for the phone composition', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.signal-house__elevation')).toBeTruthy();
    expect(root.querySelectorAll('.signal-house__station').length).toBe(2);
    expect(root.querySelector('.signal-house__art--cutaway svg')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(root.querySelector('.signal-house__art--cutaway svg')?.getAttribute('viewBox')).toBe('0 112 720 228');
    expect(root.querySelector('.signal-house__elevation')?.getAttribute('viewBox')).toBe('0 0 360 88');
    expect(root.querySelector('.signal-house__elevation')?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    expect(root.querySelector('.signal-house__elevation .sh-window-light')).toBeTruthy();
    expect(root.querySelector('.signal-house__elevation .sh-stone')).toBeTruthy();
    expect(root.querySelector('.signal-house__art--cutaway .sh-window-light')).toBeTruthy();
    expect(root.querySelector('.signal-house__art--cutaway .sh-stone')).toBeTruthy();
    expect(root.querySelectorAll('.signal-house__art--cutaway .sh-mark').length).toBeGreaterThan(0);
    expect(root.querySelectorAll('.signal-house__art--cutaway .sh-arm-flag').length).toBe(2);
    expect(root.querySelector('.signal-house__actions ui-button')).toBeTruthy();
    expect(root.querySelectorAll('.signal-house__elevation .sh-phone-arm').length).toBe(2);
    expect(root.querySelectorAll('.signal-house__elevation .sh-wood').length).toBe(0);
    expect(root.textContent).toContain('West bank');
    expect(root.textContent).toContain('East bank');
    expect(root.querySelector('.signal-house__slots')?.textContent).toContain('·');
  });
});
