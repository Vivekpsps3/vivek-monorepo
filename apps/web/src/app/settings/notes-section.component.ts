import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injectable, Injector, OnInit, ViewChild, afterNextRender, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ConfirmService, UiButtonComponent, UiCardComponent, UiInputComponent } from '@vivek/ui';
import { bindLockSnapshots, financeVaultExists, openFinanceVault } from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import { NoteConnectionService, type NoteIdentity, type NoteRead, type ProbeOutcome } from '../platform/note-connection.service';

@Injectable({ providedIn: 'root' })
export class NoteVaultGate {
  private readonly injector = inject(Injector);

  exists(): Promise<boolean | null> {
    return financeVaultExists(this.injector);
  }

  open() {
    return openFinanceVault(this.injector);
  }
}

@Component({
  selector: 'app-notes-section',
  standalone: true,
  imports: [FormsModule, UiButtonComponent, UiCardComponent, UiInputComponent],
  templateUrl: './notes-section.component.html',
  styleUrl: './notes-section.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotesSectionComponent implements OnInit {
  private readonly connection = inject(NoteConnectionService);
  private readonly gate = inject(NoteVaultGate);
  private readonly session = inject(SessionService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private generation = 0;
  private ownerId: number | null = null;
  private stopVault?: () => void;
  private vault?: Awaited<ReturnType<NoteVaultGate['open']>>;
  readonly returnParams = { next: '/settings/notes' };
  readonly phase = signal<'checking' | 'locked' | 'absent' | 'ready' | 'unknown'>('checking');
  readonly status = signal('Checking Finance vault.');
  readonly statusError = signal(false);
  readonly busy = signal(false);
  readonly showRetry = signal(false);
  readonly path = signal('');
  readonly daily = signal('');
  readonly day = signal('');
  readonly notes = signal<NoteIdentity[]>([]);
  @ViewChild('pathField') private pathField?: UiInputComponent;
  @ViewChild('statusText') private statusText?: ElementRef<HTMLElement>;

  ngOnInit(): void {
    const release = bindLockSnapshots(() => {
      this.generation += 1;
      this.phase.set('locked');
      this.status.set('Finance is locked.');
      this.statusError.set(false);
      this.clearPrivate();
    });
    this.destroy.onDestroy(release);
    this.destroy.onDestroy(() => {
      this.generation += 1;
      this.clearPrivate();
    });
    this.connection.invalidated$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      this.generation += 1;
      this.clearPrivate();
      if (this.phase() === 'locked') this.status.set('Finance is locked.');
      else if (this.phase() === 'ready') this.status.set('Not connected.');
    });
    this.session.user$.pipe(takeUntilDestroyed(this.destroy)).subscribe(user => {
      const id = user?.id ?? null;
      if (id === this.ownerId && this.phase() !== 'checking') return;
      this.ownerId = id;
      void this.refresh();
    });
    this.session.cleared$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      this.generation += 1;
      this.phase.set('locked');
      this.status.set('Finance is locked.');
      this.clearPrivate();
    });
  }

  async connect(): Promise<void> {
    if (this.phase() !== 'ready' || this.busy()) return;
    const generation = this.generation;
    const directory = this.path().trim();
    const folder = this.daily().trim();
    this.daily.set(folder);
    this.busy.set(true);
    this.statusError.set(false);
    try {
      if (!directory) {
        this.fail('Enter a vault directory.');
        return;
      }
      const outcome = await this.connection.probe(directory, folder);
      if (!this.current(generation) || !outcome.published) return;
      if (outcome.state !== 'connected') {
        this.applyProbe(outcome);
        return;
      }
      if (this.path().trim() !== outcome.path) this.notes.set([]);
      this.path.set(outcome.path);
      const page = await this.connection.read();
      if (!this.current(generation) || !page.published) return;
      this.applyRead(page);
    } finally {
      if (this.current(generation)) this.busy.set(false);
    }
  }

  async openDate(): Promise<void> {
    if (this.phase() !== 'ready' || this.busy()) return;
    const generation = this.generation;
    const day = this.day().trim();
    this.day.set(day);
    this.busy.set(true);
    this.statusError.set(false);
    try {
      if (!day) {
        this.fail('Enter a date.');
        return;
      }
      const page = await this.connection.openDay(day);
      if (!this.current(generation) || !page.published) return;
      this.applyDay(page);
    } finally {
      if (this.current(generation)) this.busy.set(false);
    }
  }

  sourceLabel(source: NoteIdentity['dates'][number]['source']): string {
    return source === 'daily-filename' ? 'Daily note' : 'Date property';
  }

  async disconnect(): Promise<void> {
    if (this.phase() !== 'ready') return;
    const generation = this.generation;
    const accepted = await this.confirm.ask(
      'Disconnect notes?',
      'Saved notes stop being shown. This does not change files in the vault directory.',
      'Disconnect',
    );
    if (!accepted || !this.current(generation)) return;
    const result = await this.connection.disconnect();
    if (this.destroy.destroyed || this.phase() !== 'ready') return;
    this.showRetry.set(false);
    this.busy.set(false);
    if (!result.removed) {
      this.status.set('The saved directory remains until disconnect finishes.');
      this.statusError.set(true);
      this.focusStatus();
    }
    this.focusPath();
  }

  async refresh(): Promise<void> {
    this.generation += 1;
    const generation = this.generation;
    this.clearPrivate();
    this.phase.set('checking');
    this.status.set('Checking Finance vault.');
    const exists = await this.gate.exists();
    if (!this.live(generation)) return;
    if (exists === null) {
      this.phase.set('unknown');
      this.status.set('Finance vault status is unavailable.');
      this.statusError.set(true);
      return;
    }
    if (!exists) {
      this.phase.set('absent');
      this.status.set('Create a Finance vault before connecting notes.');
      this.statusError.set(false);
      return;
    }
    const vault = await this.gate.open();
    await vault.whenReady();
    if (!this.live(generation)) return;
    this.vault = vault;
    this.stopVault?.();
    const watched = vault.unlocked$.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.applyVault());
    this.stopVault = () => watched.unsubscribe();
  }

  private applyVault(): void {
    const vault = this.vault;
    if (!vault || this.destroy.destroyed) return;
    if (!vault.isUnlocked) {
      this.generation += 1;
      this.phase.set('locked');
      this.status.set('Finance is locked.');
      this.statusError.set(false);
      this.clearPrivate();
      return;
    }
    if (this.phase() === 'ready') return;
    this.phase.set('ready');
    void this.loadSaved(this.generation);
  }

  private async loadSaved(generation: number): Promise<void> {
    const [saved, daily, capability] = await Promise.all([
      this.connection.savedPath(),
      this.connection.savedDaily(),
      Promise.resolve(this.connection.capability()),
    ]);
    if (!this.live(generation) || this.phase() !== 'ready') return;
    if (capability && this.connection.notes().length) {
      this.path.set(capability.path);
      this.daily.set(capability.daily);
      this.notes.set([...this.connection.notes()]);
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(this.connection.summary());
      return;
    }
    if (capability || saved) {
      this.path.set(capability?.path ?? saved ?? '');
      this.daily.set(capability?.daily ?? daily);
      this.notes.set([]);
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set('Directory saved. Notes are not loaded.');
      return;
    }
    this.status.set('Not connected.');
    this.statusError.set(false);
  }

  private applyProbe(outcome: ProbeOutcome): void {
    this.showRetry.set(true);
    this.statusError.set(true);
    this.status.set(outcome.message);
    this.focusStatus();
  }

  private applyDay(page: NoteRead): void {
    if (page.state === 'missing-note') {
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(page.message);
      this.focusStatus();
      return;
    }
    if (page.state === 'ready') {
      this.notes.set(page.notes);
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(page.message);
      return;
    }
    this.showRetry.set(true);
    this.statusError.set(true);
    this.status.set(page.message);
    this.focusStatus();
  }

  private applyRead(page: NoteRead): void {
    if (page.state === 'ready') {
      this.notes.set(page.notes);
      this.showRetry.set(false);
      this.statusError.set(false);
      this.status.set(page.message);
      return;
    }
    this.showRetry.set(true);
    this.statusError.set(true);
    this.status.set(page.message);
    this.focusStatus();
  }

  private fail(message: string): void {
    this.showRetry.set(true);
    this.statusError.set(true);
    this.status.set(message);
    this.focusStatus();
  }

  private clearPrivate(): void {
    this.path.set('');
    this.daily.set('');
    this.day.set('');
    this.notes.set([]);
    this.showRetry.set(false);
    this.busy.set(false);
  }

  private current(generation: number): boolean {
    return this.live(generation) && this.phase() === 'ready';
  }

  private live(generation: number): boolean {
    return !this.destroy.destroyed && generation === this.generation;
  }

  private focusStatus(): void {
    const generation = this.generation;
    afterNextRender(() => {
      if (this.live(generation)) this.statusText?.nativeElement.focus();
    }, { injector: this.injector });
  }

  private focusPath(): void {
    const generation = this.generation;
    afterNextRender(() => {
      if (this.live(generation)) this.pathField?.focus();
    }, { injector: this.injector });
  }
}
