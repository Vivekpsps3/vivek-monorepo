import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { localTodayIso } from '@vivek/browser';
import { timeout } from 'rxjs';
import { silentErrorToast } from '@vivek/ui';
import { SessionService } from './session.service';

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const TOWN_DAY_DEADLINE_MS = 8_000;

/** Town's civil day. Falls back to the browser day until `/api/town` answers. */
@Injectable({ providedIn: 'root' })
export class CivilDayService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionService);
  readonly today = signal(localTodayIso());
  private request = 0;

  constructor() {
    this.session.user$.pipe(takeUntilDestroyed()).subscribe(() => this.refresh());
    this.refresh();
  }

  refresh(): void {
    const id = ++this.request;
    this.http.get<{ town?: { today?: string } }>('/api/town', {
      params: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone },
      context: silentErrorToast(),
    }).pipe(timeout(TOWN_DAY_DEADLINE_MS)).subscribe({
      next: data => {
        if (id !== this.request) return;
        const today = data?.town?.today;
        if (typeof today === 'string' && ISO_DAY.test(today)) this.today.set(today);
      },
      error: () => undefined,
    });
  }
}
