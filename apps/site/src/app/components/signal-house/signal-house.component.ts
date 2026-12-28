import { Component, HostListener } from '@angular/core';
import { UiButtonComponent } from '@vivek/ui';
import { frameAt, SIGNAL_FRAMES, type SignalFrame } from './signal-house.model';

@Component({
  selector: 'app-signal-house',
  standalone: true,
  imports: [UiButtonComponent],
  templateUrl: './signal-house.component.html',
  styleUrls: ['./signal-house.component.css'],
  host: {
    tabindex: '0',
    role: 'group',
    'aria-labelledby': 'signal-house-title',
    'aria-describedby': 'signal-house-help',
  },
})
export class SignalHouseComponent {
  readonly lastStep = SIGNAL_FRAMES.length - 1;
  step = 0;

  get frame(): SignalFrame {
    return frameAt(this.step);
  }

  get events(): readonly SignalFrame[] {
    return SIGNAL_FRAMES.slice(0, this.step + 1);
  }

  get canSend(): boolean {
    return this.step === 0 || this.step === 2 || this.step === 3 || this.step === 5;
  }

  get canInterrupt(): boolean {
    return this.step >= 2 && this.step < 5;
  }

  get canSwitch(): boolean {
    return this.step === 6 || this.step === 7;
  }

  get dispatchLabel(): string {
    const numbered = this.frame.slots.filter((slot): slot is string => slot !== null);
    return numbered.at(-1) ?? '—';
  }

  get wheelLabel(): string {
    return this.frame.wheel.toString().padStart(2, '0');
  }

  get westSemaphore(): string {
    return semaphoreLabel(this.frame.westArm, this.frame.interrupted === 'west');
  }

  get eastSemaphore(): string {
    return semaphoreLabel(this.frame.eastArm, this.frame.interrupted === 'east');
  }

  next(): void {
    this.step = Math.min(this.lastStep, this.step + 1);
  }

  previous(): void {
    this.step = Math.max(0, this.step - 1);
  }

  reset(): void {
    this.step = 0;
  }

  sendDispatch(): void {
    if (this.step === 0) this.step = 1;
    else if (this.step === 2) this.step = 3;
    else if (this.step === 3) this.step = 4;
    else if (this.step === 5) this.step = 6;
  }

  interruptStation(): void {
    if (this.canInterrupt) this.step = 5;
  }

  switchBanks(): void {
    if (this.step === 6) this.step = 7;
    else if (this.step === 7) this.step = 8;
  }

  @HostListener('keydown', ['$event'])
  onKey(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.next();
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      this.previous();
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.reset();
    } else if (event.key === 'End') {
      event.preventDefault();
      this.step = this.lastStep;
    }
  }
}

function semaphoreLabel(arm: number, interrupted: boolean): string {
  if (interrupted) return 'Held';
  if (arm <= -18) return 'Answering';
  return 'Ready';
}
