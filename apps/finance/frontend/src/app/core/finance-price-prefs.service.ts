import { Injectable } from '@angular/core';
import { Subject } from 'rxjs';

type PricePreference = {
  userId: number;
  on: boolean;
  storage: 'saved' | 'unsaved' | 'unreadable';
};

/** Keep the last choice across vault locks, but never across signed-in owners. */
@Injectable({ providedIn: 'root' })
export class FinancePricePrefsService {
  private readonly changes = new Subject<void>();
  readonly changes$ = this.changes.asObservable();
  private last: PricePreference | null = null;

  clearOwner(): void {
    this.last = null;
  }

  private read(userId: number): PricePreference {
    const previous = this.last?.userId === userId ? this.last : null;
    // A stale value on disk must not undo a choice that failed to save.
    if (previous?.storage === 'unsaved') return previous;
    try {
      const on = localStorage.getItem(`finance-auto-price-check:${userId}`) !== 'off';
      this.last = { userId, on, storage: 'saved' };
    } catch {
      // Preserve the default for a fresh account only when we know no other choice.
      this.last = { userId, on: previous?.on ?? true, storage: 'unreadable' };
    }
    return this.last;
  }

  autoCheck(userId: number): boolean {
    return this.read(userId).on;
  }

  setAutoCheck(userId: number, on: boolean): 'saved' | 'unsaved' {
    let storage: 'saved' | 'unsaved' = 'saved';
    try {
      localStorage.setItem(`finance-auto-price-check:${userId}`, on ? 'on' : 'off');
    } catch {
      storage = 'unsaved';
    }
    this.last = { userId, on, storage };
    this.changes.next();
    return storage;
  }

  problem(userId: number): string {
    const { on, storage } = this.read(userId);
    if (storage === 'saved') return '';
    const state = on ? 'on' : 'off';
    return storage === 'unsaved'
      ? `Couldn’t save. Automatic checks are ${state} in this tab until you reload or sign out.`
      : `Couldn’t read your preference. Automatic checks are ${state} in this tab.`;
  }

  retry(userId: number): void {
    if (this.last?.userId === userId && this.last.storage === 'unsaved') {
      this.setAutoCheck(userId, this.last.on);
    } else {
      this.read(userId);
      this.changes.next();
    }
  }

  noticeSeen(userId: number): boolean {
    try {
      return localStorage.getItem(`finance-price-notice-seen:${userId}`) === '1';
    } catch {
      return false;
    }
  }

  markNoticeSeen(userId: number): void {
    try {
      localStorage.setItem(`finance-price-notice-seen:${userId}`, '1');
    } catch {
      // The notice may show again next session; nothing else depends on it.
    }
  }
}

/** Copy for the one-time Home notice and the About price checks disclosure. */
export function automaticPriceNotice(symbols: readonly string[]): string {
  const unique = [...new Set(symbols.map(symbol => symbol.trim().toUpperCase()).filter(symbol => symbol.length > 0))].sort();
  if (unique.length === 0) return 'Prices checked automatically. No ticker symbols were sent.';
  const noun = unique.length === 1 ? 'ticker symbol' : 'ticker symbols';
  return `Prices checked automatically for ${unique.length} ${noun} (${unique.join(', ')}). Only ticker symbols are sent.`;
}
