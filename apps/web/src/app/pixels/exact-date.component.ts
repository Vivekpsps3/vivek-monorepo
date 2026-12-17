import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { isIsoDate, yearOf } from './pixels-dates';

@Component({
  selector: 'app-exact-date',
  standalone: true,
  templateUrl: './exact-date.component.html',
  styleUrl: './exact-date.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExactDateComponent {
  readonly value = input('');
  readonly description = input<string | null>(null);
  readonly chosen = output<string>();
  private readonly field = viewChild.required<ElementRef<HTMLInputElement>>('exactDate');

  focus(): void {
    this.field().nativeElement.focus({ preventScroll: true });
  }

  protected submit(event: SubmitEvent, date: string): void {
    event.preventDefault();
    if (isIsoDate(date) && yearOf(date) > 0) this.chosen.emit(date);
  }
}
