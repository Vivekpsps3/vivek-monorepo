import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ToastService, UiButtonComponent, UiStateComponent, silentErrorToast } from '@vivek/ui';
import { Subject, finalize, takeUntil, timeout } from 'rxjs';
import type { HubCardState } from './hub-load';
import type { HubHabit } from './hub-decode';

@Component({
  selector: 'app-hub-habits',
  standalone: true,
  imports: [RouterLink, UiButtonComponent, UiStateComponent],
  template: `
    <section class="habits" aria-labelledby="habits-heading" [attr.aria-busy]="state() === 'loading' || pending()">
      <div class="head">
        <h2 id="habits-heading">Today’s habits</h2>
        <a routerLink="/town">Open Town</a>
      </div>
      <ui-state
        [state]="state() === 'empty' ? 'ready' : state()"
        thing="today’s habits"
        [pending]="pending()"
        [updatedAt]="updatedAt()"
        (retry)="retry.emit()">
        @if (state() === 'empty') {
          <p class="note">No habits yet.</p>
          <a class="start" routerLink="/town">Choose a habit</a>
        }
        @if (habits(); as rows) {
          @if (rows.length) {
            <ul>
              @for (habit of visibleHabits(); track habit.id) {
                <li>
                  <span class="name">{{ habit.name }}</span>
                  @if (habit.checked_today) {
                    <ui-button variant="secondary" size="sm" [busy]="busy(habit.id)" [disabled]="busy(habit.id) || !canWrite()"
                      [ariaLabel]="'Undo ' + habit.name" (clicked)="undo(habit)">Undo</ui-button>
                  } @else {
                    <ui-button size="sm" [busy]="busy(habit.id)" [disabled]="busy(habit.id) || !canWrite()"
                      [ariaLabel]="'Check in ' + habit.name" (clicked)="check(habit)">Check in</ui-button>
                  }
                </li>
              }
            </ul>
            @if (hiddenCount() > 0) {
              <button type="button" class="more" (click)="showAll.set(true)">Show all {{ rows.length }} habits</button>
            }
          }
        }
      </ui-state>
      <p class="visually-hidden" aria-live="polite">{{ live }}</p>
    </section>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .habits { min-width: 0; }
    .head { display: flex; align-items: baseline; justify-content: space-between; gap: var(--space-3); margin-bottom: var(--space-2); }
    h2 { margin: 0; font-size: var(--text-section); font-weight: 600; overflow-wrap: normal; word-break: keep-all; }
    a { color: var(--action); min-height: 44px; display: inline-flex; align-items: center; white-space: nowrap; }
    ul { list-style: none; margin: 0; padding: 0; }
    li { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); min-height: 48px; border-top: 1px solid var(--rule); }
    @media (prefers-reduced-motion: reduce) {
      :host, :host * { animation: none; transition: none; }
    }
    :host-context(html[data-motion='reduce']),
    :host-context(html[data-motion='reduce']) * { animation: none; transition: none; }
    .name { min-width: 0; overflow-wrap: normal; word-break: keep-all; hyphens: manual; }
    @media (max-width: 759px) {
      .name { flex: 1 1 auto; }
    }
    .more {
      display: inline-flex;
      align-items: center;
      min-height: 44px;
      margin-top: 0;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--action);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    @media (max-width: 759px) {
      .head { margin-bottom: 0; flex-wrap: nowrap; align-items: center; }
      h2 { flex: 1 1 auto; white-space: nowrap; }
      li { min-height: 44px; }
      li ui-button { flex: none; }
      li ::ng-deep button { white-space: nowrap; }
      ul { max-height: none; overflow: visible; }
    }
    @media (min-width: 1100px) and (max-height: 860px) {
      li { min-height: 44px; }
      .head { margin-bottom: 0; }
      h2 { line-height: 1.15; }
    }
    .more:focus-visible {
      outline: var(--focus-ring-width) solid var(--focus-ring);
      outline-offset: var(--focus-ring-offset);
    }
    .note { margin: 0 0 var(--space-2); color: var(--ink-secondary); }
    .start { font-weight: 600; }
    .visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0); }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HubHabitsComponent {
  readonly ownerId = input<number | null>(null);
  readonly habits = input<HubHabit[] | null>(null);
  readonly day = input<string | null>(null);
  readonly state = input<HubCardState>('loading');
  readonly pending = input(false);
  readonly updatedAt = input<number | null>(null);
  readonly retry = output<void>();
  readonly changed = output<void>();
  readonly showAll = signal(false);
  /** Phone preview keeps the two chosen rows so a check-in cannot slide a different habit under the same tap. */
  private readonly previewIds = signal<readonly number[]>([]);

  private readonly http = inject(HttpClient);
  private readonly toast = inject(ToastService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly destroy = inject(DestroyRef);
  private readonly writes = new Subject<void>();
  private epoch = 0;
  private readonly inflight = new Set<number>();
  private readonly compact = signal(false);
  live = '';
  readonly visibleHabits = computed(() => {
    const rows = this.habits() ?? [];
    if (!this.compact() || this.showAll() || rows.length <= 2) return rows;
    const byId = new Map(rows.map(habit => [habit.id, habit]));
    const kept = this.previewIds().map(id => byId.get(id)).filter((habit): habit is HubHabit => habit != null);
    if (kept.length >= 2) return kept.slice(0, 2);
    const chosen = [...kept];
    for (const habit of [...rows.filter(row => !row.checked_today), ...rows.filter(row => row.checked_today)]) {
      if (chosen.length >= 2) break;
      if (!chosen.some(row => row.id === habit.id)) chosen.push(habit);
    }
    return chosen;
  });
  readonly hiddenCount = computed(() => {
    const rows = this.habits() ?? [];
    return Math.max(0, rows.length - this.visibleHabits().length);
  });

  constructor() {
    effect(() => {
      this.ownerId();
      this.reset();
    });
    effect(() => {
      const rows = this.habits() ?? [];
      if (!this.compact() || this.showAll() || rows.length <= 2) {
        if (this.previewIds().length) this.previewIds.set([]);
        return;
      }
      const present = this.previewIds().filter(id => rows.some(habit => habit.id === id));
      if (present.length >= 2) {
        if (present.length !== this.previewIds().length) this.previewIds.set(present);
        return;
      }
      const next = [...present];
      for (const habit of [...rows.filter(row => !row.checked_today), ...rows.filter(row => row.checked_today)]) {
        if (next.length >= 2) break;
        if (!next.includes(habit.id)) next.push(habit.id);
      }
      this.previewIds.set(next);
    });
    const media = typeof matchMedia === 'function' ? matchMedia('(max-width: 759px)') : null;
    const sync = () => this.compact.set(!!media?.matches);
    sync();
    media?.addEventListener('change', sync);
    this.destroy.onDestroy(() => {
      media?.removeEventListener('change', sync);
      this.reset();
    });
  }

  canWrite(): boolean {
    return this.ownerId() != null && !!this.day() && (this.state() === 'ready' || this.state() === 'empty') && !this.pending();
  }

  busy(id: number): boolean {
    return this.inflight.has(id);
  }

  check(habit: HubHabit): void {
    this.write(habit, true);
  }

  undo(habit: HubHabit): void {
    this.write(habit, false);
  }

  private write(habit: HubHabit, checked: boolean): void {
    if (!this.canWrite() || this.inflight.has(habit.id) || habit.checked_today === checked) return;
    const owner = this.ownerId();
    const day = this.day();
    if (!day) return;
    const epoch = this.epoch;
    const before = habit.checked_today;
    habit.checked_today = checked;
    this.inflight.add(habit.id);
    this.cdr.markForCheck();
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const options = { params: { tz }, context: silentErrorToast() };
    const request = checked
      ? this.http.post<{ checked: boolean }>(`/api/town/habits/${habit.id}/checkins`, { day }, options)
      : this.http.delete<{ checked: boolean }>(`/api/town/habits/${habit.id}/checkins/${encodeURIComponent(day)}`, options);
    request.pipe(
      timeout(8_000),
      takeUntil(this.writes),
      takeUntilDestroyed(this.destroy),
      finalize(() => { this.inflight.delete(habit.id); this.cdr.markForCheck(); }),
    ).subscribe({
      next: result => {
        if (epoch !== this.epoch || owner !== this.ownerId()) return;
        habit.checked_today = result.checked;
        this.live = checked ? `${habit.name} checked.` : `${habit.name} undone.`;
        this.changed.emit();
      },
      error: () => {
        if (epoch !== this.epoch) return;
        habit.checked_today = before;
        this.toast.error(`Couldn't ${checked ? 'check in' : 'undo'} ${habit.name}. Try again.`);
      },
    });
  }

  private reset(): void {
    this.epoch += 1;
    this.writes.next();
    this.inflight.clear();
    this.showAll.set(false);
    this.previewIds.set([]);
  }
}
