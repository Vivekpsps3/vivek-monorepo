import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  InjectionToken,
  Injector,
  NgZone,
  OnInit,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { browserTimeZone } from '@vivek/browser';
import {
  UiButtonComponent,
  UiEmptyStateComponent,
  UiFieldComponent,
  UiFieldControlDirective,
  UiPageHeaderComponent,
  UiStateComponent,
  vaultReturnQuery,
} from '@vivek/ui';
import { bindLockSnapshots, financeVaultExists, financeVaultPresent } from '../../../../finance/frontend/src/public-api';
import { SessionService } from '../platform/session.service';
import {
  defaultCurrency,
  duplicateIdentifierWarning,
  duplicateNameWarning,
  emptyVehicleDraft,
  isCivilDay,
  validateVehicleDraft,
  type GarageDraftErrors,
  type GarageVehicle,
  type GarageVehicleDraft,
} from './garage-book';
import { GARAGE_BOOK_WARN_AT, GARAGE_MAX_BOOKS } from './garage-collections';
import { formatGauge, unitName } from './garage-distance';
import {
  addReading,
  continuityGap,
  continuousDistanceLabel,
  editReading,
  emptyReadingDraft,
  emptyReplacementDraft,
  formatGarageCivil,
  lastReading,
  lastReadingContext,
  orderedReadings,
  recordReplacement,
  removeReading,
  reverseReplacement,
  supplyClosingReading,
  todayInVehicleZone,
  type GarageCorrection,
  type GarageReadingDraft,
  type GarageReadingErrors,
  type GarageReplacementDraft,
} from './garage-readings';
import { newGarageTaskId } from './garage-ids';
import {
  deferTask,
  draftFromTask,
  emptyTaskDraft,
  previewTask,
  resumeDeferredTask,
  scheduleGarage,
  taskFromDraft,
  type GarageScheduleRow,
  type GarageTask,
  type GarageTaskDraft,
  type GarageTaskErrors,
} from './garage-schedule';
import {
  GarageCapacityError,
  GarageConflictError,
  GarageLockedError,
  GarageStoreService,
  GarageUncertainSaveError,
  type GarageEntry,
} from './garage-store.service';
import { garagePath, parseGarageUrl, searchFromQuery, type GarageTab, type GarageUrl } from './garage-url';
import {
  applyVisit,
  emptyVisitDraft,
  likelyDuplicateVisit,
  orderedVisits,
  removeVisit,
  removeVisitItem,
  undoVisit,
  visitRemovalPreview,
  type GarageVisit,
  type GarageVisitDraft,
  type GarageVisitErrors,
} from './garage-visits';

export const GARAGE_VAULT_EXISTS = new InjectionToken<() => Promise<boolean | null>>('GARAGE_VAULT_EXISTS', {
  providedIn: 'root',
  factory: () => {
    const injector = inject(Injector);
    return () => financeVaultExists(injector);
  },
});

export const GARAGE_NOW = new InjectionToken<() => Date>('GARAGE_NOW', {
  providedIn: 'root',
  factory: () => () => new Date(),
});

type ReadingEditor = 'add' | 'edit' | 'replace' | 'close' | null;

interface GarageHistoryRow {
  id: string;
  kind: 'reading' | 'service';
  on: string;
  title: string;
  meta: string;
  category: string;
  hay: string;
  visit?: GarageVisit;
  sequence?: number;
}

type GaragePhase = 'loading' | 'absent' | 'locked' | 'expired' | 'unavailable' | 'empty' | 'incomplete' | 'ready' | 'missing';

const DRAFT_KEYS: readonly (keyof GarageVehicleDraft)[] = [
  'name', 'distanceUnit', 'zone', 'currency', 'year', 'make', 'model', 'trim',
  'powertrain', 'acquiredOn', 'plate', 'vin', 'note',
];

@Component({
  selector: 'app-garage-page',
  standalone: true,
  imports: [
    RouterLink,
    UiButtonComponent,
    UiEmptyStateComponent,
    UiFieldComponent,
    UiFieldControlDirective,
    UiPageHeaderComponent,
    UiStateComponent,
  ],
  templateUrl: './garage-page.component.html',
  styleUrl: './garage-page.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GaragePageComponent implements OnInit {
  private readonly store = inject(GarageStoreService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly vaultExists = inject(GARAGE_VAULT_EXISTS);
  private readonly now = inject(GARAGE_NOW);
  private readonly destroy = inject(DestroyRef);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly injector = inject(Injector);
  private readonly zone = inject(NgZone);
  private generation = 0;
  private read: AbortController | null = null;
  private booksLoaded = false;
  private draftBaseline = emptyVehicleDraft();
  private readingBaseline: GarageReadingDraft | null = null;
  private replacementBaseline: GarageReplacementDraft | null = null;

  protected readonly phase = signal<GaragePhase>('loading');
  protected readonly books = signal<readonly GarageEntry[]>([]);
  protected readonly unreadable = signal(0);
  protected readonly adding = signal(false);
  protected readonly detailsOpen = signal(false);
  protected readonly revealVin = signal(false);
  protected readonly revealPlate = signal(false);
  protected readonly revealSavedVin = signal(false);
  protected readonly revealSavedPlate = signal(false);
  protected readonly draft = signal<GarageVehicleDraft>(emptyVehicleDraft());
  protected readonly errors = signal<GarageDraftErrors>({});
  protected readonly formError = signal('');
  protected readonly warning = signal('');
  protected readonly busy = signal(false);
  protected readonly uncertain = signal(false);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly readingEditor = signal<ReadingEditor>(null);
  protected readonly readingDraft = signal<GarageReadingDraft>({ measuredOn: '', value: '', unit: 'mi' });
  protected readonly replacementDraft = signal<GarageReplacementDraft>(emptyReplacementDraft('mi', 'UTC'));
  protected readonly readingErrors = signal<GarageReadingErrors>({});
  protected readonly readingCorrections = signal<GarageCorrection[]>([]);
  protected readonly readingFormError = signal('');
  protected readonly readingUncertain = signal(false);
  protected readonly editingReadingId = signal<string | null>(null);
  protected readonly closingSegmentId = signal<string | null>(null);
  protected readonly conflictText = signal('');
  protected readonly reminderOpen = signal(false);
  protected readonly reminderDraft = signal<GarageTaskDraft>(emptyTaskDraft('mi'));
  protected readonly reminderErrors = signal<GarageTaskErrors>({});
  protected readonly reminderFormError = signal('');
  protected readonly editingTaskId = signal<string | null>(null);
  protected readonly selectedTab = signal<GarageTab>('overview');
  protected readonly deferTaskId = signal<string | null>(null);
  protected readonly deferOn = signal('');
  protected readonly clockTick = signal(0);
  protected readonly visitOpen = signal(false);
  protected readonly visitDraft = signal<GarageVisitDraft>(emptyVisitDraft('UTC'));
  protected readonly visitErrors = signal<GarageVisitErrors>({});
  protected readonly visitFormError = signal('');
  protected readonly visitDuplicate = signal('');
  private reminderBaseline: GarageTaskDraft | null = null;
  private visitBaseline: GarageVisitDraft | null = null;
  private lastVisitUndo: { clientId: string; visitId: string; revision: number } | null = null;

  protected readonly selected = computed(() => {
    const id = this.selectedId();
    return id ? this.books().find(entry => entry.clientId === id) ?? null : null;
  });
  protected readonly usage = computed(() => this.books().length + this.unreadable());
  protected readonly nearCap = computed(() => this.usage() >= GARAGE_BOOK_WARN_AT);
  protected readonly atCap = computed(() => this.usage() >= GARAGE_MAX_BOOKS);
  protected readonly registerOpen = computed(() => {
    const phase = this.phase();
    return phase === 'empty' || phase === 'ready' || phase === 'incomplete';
  });
  protected readonly headerAdd = computed(() => this.registerOpen() && !this.adding() && this.phase() !== 'empty');
  protected readonly showArchived = signal(false);
  protected readonly historyYear = signal('all');
  protected readonly historyQuery = signal('');
  protected readonly historyKind = signal<'all' | 'reading' | 'service'>('all');
  protected readonly historyCategory = signal('all');
  protected readonly historyPage = signal(0);
  protected readonly historyPageSize = 20;
  protected readonly deletePhrase = signal('');
  protected readonly archivePreview = signal(false);
  protected readonly restorePreview = signal(false);
  protected readonly archiveOn = signal('');
  protected readonly showAllReadings = signal(false);
  protected readonly phone = signal(false);
  protected readonly headerSubtitle = computed(() => {
    switch (this.phase()) {
      case 'empty':
        return 'No vehicles yet';
      case 'ready':
      case 'incomplete': {
        const count = this.books().length;
        if (count === 0) return 'No readable vehicles';
        return count === 1 ? '1 vehicle' : `${count} vehicles`;
      }
      default:
        return 'Private vehicle books';
    }
  });

  ngOnInit(): void {
    const release = bindLockSnapshots(() => this.dropPrivate());
    let seenOwner = this.session.currentUser?.id;
    const owner = this.session.user$.subscribe(user => {
      if (user?.id === seenOwner) return;
      seenOwner = user?.id;
      this.dropPrivate();
      void this.resolve();
    });
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
      if (this.adding() && !this.busy()) this.discardAdd();
      if (this.readingEditor() && !this.busy()) this.discardReadingEditor();
      if (this.reminderOpen() && !this.busy()) this.discardReminder();
      if (this.visitOpen() && !this.busy()) this.discardVisit();
      if (this.canApplyLoadedBooks()) {
        this.applyLoadedUrl(parseGarageUrl(searchFromQuery(this.route.snapshot.queryParamMap)));
        return;
      }
      void this.resolve();
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') this.zone.run(() => this.clockTick.update(value => value + 1));
    };
    document.addEventListener('visibilitychange', onVisible);
    const phoneQuery = window.matchMedia('(max-width: 759px)');
    const syncPhone = () => this.zone.run(() => this.phone.set(phoneQuery.matches));
    syncPhone();
    phoneQuery.addEventListener('change', syncPhone);
    const midnight = this.zone.runOutsideAngular(() =>
      window.setInterval(() => this.zone.run(() => this.clockTick.update(value => value + 1)), 60_000),
    );
    this.destroy.onDestroy(() => {
      release();
      owner.unsubscribe();
      document.removeEventListener('visibilitychange', onVisible);
      phoneQuery.removeEventListener('change', syncPhone);
      window.clearInterval(midnight);
      this.dropPrivate();
    });
  }

  canLeave(): boolean {
    if (this.busy()) return false;
    if (this.adding() && this.draftDirty() && !window.confirm('Discard this vehicle draft?')) return false;
    if (this.readingEditor() && this.readingDirty() && !window.confirm('Discard this reading draft?')) return false;
    if (this.reminderOpen() && this.reminderDirty() && !window.confirm('Discard this reminder draft?')) return false;
    if (this.visitOpen() && this.visitDirty() && !window.confirm('Discard this visit draft?')) return false;
    return true;
  }

  @HostListener('document:keydown.escape', ['$event'])
  protected onReadingEscape(event: Event): void {
    if (!this.readingEditor() || this.busy()) return;
    event.preventDefault();
    this.cancelReadingEditor();
  }

  @HostListener('window:beforeunload', ['$event'])
  protected guardRefresh(event: BeforeUnloadEvent): void {
    if (this.busy()) return;
    if (this.adding() && this.draftDirty()) {
      event.preventDefault();
      event.returnValue = '';
      return;
    }
    if (this.reminderOpen() && this.reminderDirty()) {
      event.preventDefault();
      event.returnValue = '';
      return;
    }
    if (this.visitOpen() && this.visitDirty()) {
      event.preventDefault();
      event.returnValue = '';
      return;
    }
    if (!this.readingEditor() || !this.readingDirty()) return;
    event.preventDefault();
    event.returnValue = '';
  }

  protected returnQuery(): { next?: string } {
    return vaultReturnQuery(this.router.url);
  }

  protected unitLabel(unit: string): string {
    return unitName(unit === 'km' ? 'km' : 'mi');
  }

  protected formatGauge = formatGauge;
  protected formatCivil(day: string): string {
    return formatGarageCivil(day, this.now());
  }
  protected civilHint(day: string): string | undefined {
    return isCivilDay(day) ? this.formatCivil(day) : undefined;
  }
  protected lastReading = lastReading;
  protected lastReadingContext = lastReadingContext;
  protected orderedReadings = orderedReadings;
  protected displayReadings(book: GarageEntry['book']) {
    const rows = [...orderedReadings(book)].reverse();
    if (!this.showAllReadings() && rows.length > 2) return rows.slice(0, 2);
    return rows;
  }
  protected continuityGap = continuityGap;
  protected comparableDistance(book: GarageEntry['book'], reading: NonNullable<ReturnType<typeof lastReading>>): string | null {
    return continuousDistanceLabel(book, reading);
  }

  protected scheduleRows(entry: GarageEntry): GarageScheduleRow[] {
    this.clockTick();
    if (this.isArchived(entry)) return [];
    return scheduleGarage(entry.book, this.vehicleToday(entry), this.now());
  }

  protected restorePreviewRows(entry: GarageEntry): GarageScheduleRow[] {
    this.clockTick();
    const vehicle = { ...entry.book.vehicle };
    delete vehicle.archivedOn;
    return scheduleGarage({ ...entry.book, vehicle }, this.vehicleToday(entry), this.now());
  }

  protected pausedTasks(entry: GarageEntry): GarageTask[] {
    return entry.book.tasks.filter(task => task.status === 'paused');
  }

  protected archivedTasks(entry: GarageEntry): GarageTask[] {
    return entry.book.tasks.filter(task => task.status === 'archived');
  }

  protected reminderPreview(entry: GarageEntry): GarageScheduleRow | null {
    if (!this.reminderOpen()) return null;
    const existing = this.editingTaskId()
      ? entry.book.tasks.find(task => task.id === this.editingTaskId())
      : undefined;
    const built = taskFromDraft(existing?.id ?? 'tsk_previewpreviewpreviewp', this.reminderDraft(), entry.book.vehicle.distanceUnit, existing);
    if ('errors' in built) return null;
    return previewTask(entry.book, built, this.vehicleToday(entry));
  }

  protected patchReminder<K extends keyof GarageTaskDraft>(key: K, value: GarageTaskDraft[K]): void {
    this.reminderDraft.update(draft => ({ ...draft, [key]: value }));
  }

  protected startAddReminder(): void {
    const current = this.selected();
    if (!current || this.busy() || this.readingEditor()) return;
    const draft = emptyTaskDraft(current.book.vehicle.distanceUnit);
    this.reminderBaseline = { ...draft };
    this.reminderDraft.set(draft);
    this.reminderErrors.set({});
    this.reminderFormError.set('');
    this.editingTaskId.set(null);
    this.reminderOpen.set(true);
  }

  protected startEditReminder(taskId: string): void {
    const current = this.selected();
    const task = current?.book.tasks.find(item => item.id === taskId);
    if (!current || !task || this.busy() || this.readingEditor()) return;
    const draft = draftFromTask(task, current.book.vehicle.distanceUnit);
    this.reminderBaseline = { ...draft };
    this.reminderDraft.set(draft);
    this.reminderErrors.set({});
    this.reminderFormError.set('');
    this.editingTaskId.set(taskId);
    this.reminderOpen.set(true);
  }

  protected cancelReminder(): void {
    if (this.reminderDirty() && !window.confirm('Discard this reminder draft?')) return;
    this.discardReminder();
  }

  protected async saveReminder(): Promise<void> {
    const current = this.selected();
    if (!current || this.busy()) return;
    const editingId = this.editingTaskId();
    const existing = editingId ? current.book.tasks.find(task => task.id === editingId) : undefined;
    const built = taskFromDraft(existing?.id ?? newGarageTaskId(), this.reminderDraft(), current.book.vehicle.distanceUnit, existing);
    if ('errors' in built) {
      this.reminderErrors.set(built.errors);
      return;
    }
    this.reminderErrors.set({});
    const clash = current.book.tasks.find(task =>
      task.id !== built.id
      && task.status !== 'archived'
      && task.name.trim().toLowerCase() === built.name.trim().toLowerCase(),
    );
    if (clash) {
      this.reminderErrors.set({ name: 'A reminder with this name is already on this vehicle.' });
      return;
    }
    const tasks = existing
      ? current.book.tasks.map(task => task.id === existing.id ? built : task)
      : [...current.book.tasks, built];
    await this.persistBook(current, { ...current.book, tasks });
    if (!this.reminderFormError()) this.discardReminder();
  }

  protected async setTaskStatus(taskId: string, status: GarageTask['status']): Promise<void> {
    const current = this.selected();
    if (!current || this.busy()) return;
    const task = current.book.tasks.find(item => item.id === taskId);
    if (!task) return;
    if (status === 'active') {
      const clash = current.book.tasks.find(item =>
        item.id !== taskId
        && item.status !== 'archived'
        && item.name.trim().toLowerCase() === task.name.trim().toLowerCase(),
      );
      if (clash) {
        this.reminderFormError.set('A reminder with this name is already on this vehicle.');
        return;
      }
    }
    this.reminderFormError.set('');
    const tasks = current.book.tasks.map(item => item.id === taskId ? { ...item, status } : item);
    await this.persistBook(current, { ...current.book, tasks });
  }

  protected startDefer(taskId: string): void {
    this.deferTaskId.set(taskId);
    this.deferOn.set('');
  }

  protected async saveDefer(): Promise<void> {
    const current = this.selected();
    const taskId = this.deferTaskId();
    if (!current || !taskId || this.busy()) return;
    const tasks: GarageTask[] = [];
    for (const task of current.book.tasks) {
      if (task.id !== taskId) {
        tasks.push(task);
        continue;
      }
      const deferred = deferTask(task, this.deferOn());
      if ('error' in deferred) {
        this.reminderFormError.set(deferred.error);
        return;
      }
      tasks.push(deferred);
    }
    await this.persistBook(current, { ...current.book, tasks });
    if (!this.reminderFormError()) {
      this.deferTaskId.set(null);
      this.deferOn.set('');
    }
  }

  protected async resumeReminder(taskId: string): Promise<void> {
    const current = this.selected();
    if (!current || this.busy()) return;
    const tasks = current.book.tasks.map(task => task.id === taskId ? resumeDeferredTask(task) : task);
    await this.persistBook(current, { ...current.book, tasks });
  }

  protected visitRows(entry: GarageEntry): GarageVisit[] {
    return [...orderedVisits(entry.book)].reverse();
  }

  protected visitPreview(entry: GarageEntry): string[] {
    if (!this.visitOpen()) return [];
    const applied = applyVisit(entry.book, this.visitDraft(), this.now(), {
      visitId: 'vst_previewpreviewpreviewp',
      readingId: 'rdg_previewpreviewpreviewp',
    });
    if (!applied.ok) return [];
    return scheduleGarage(applied.book, this.vehicleToday(entry), this.now())
      .filter(row => this.visitDraft().taskIds.includes(row.taskId))
      .map(row => row.summary);
  }

  protected patchVisit<K extends keyof GarageVisitDraft>(key: K, value: GarageVisitDraft[K]): void {
    this.visitDraft.update(draft => ({ ...draft, [key]: value }));
    this.visitDuplicate.set('');
  }

  protected toggleVisitTask(taskId: string, checked: boolean): void {
    this.visitDraft.update(draft => ({
      ...draft,
      taskIds: checked ? [...draft.taskIds, taskId] : draft.taskIds.filter(id => id !== taskId),
    }));
    this.visitDuplicate.set('');
  }

  protected startVisit(): void {
    const current = this.selected();
    if (!current || this.busy() || this.readingEditor() || this.reminderOpen()) return;
    const draft = emptyVisitDraft(current.book.vehicle.zone, this.now());
    this.visitBaseline = { ...draft, taskIds: [] };
    this.visitDraft.set(draft);
    this.visitErrors.set({});
    this.visitFormError.set('');
    this.visitDuplicate.set('');
    this.visitOpen.set(true);
  }

  protected cancelVisit(): void {
    if (this.visitDirty() && !window.confirm('Discard this visit draft?')) return;
    this.discardVisit();
  }

  protected async saveVisit(force = false): Promise<void> {
    const current = this.selected();
    if (!current || this.busy()) return;
    const duplicate = likelyDuplicateVisit(current.book, this.visitDraft());
    if (duplicate && !force) {
      this.visitDuplicate.set(`A visit on ${this.formatCivil(duplicate.performedOn)} already includes similar work. Save anyway or review history.`);
      return;
    }
    const applied = applyVisit(current.book, this.visitDraft(), this.now());
    if (!applied.ok) {
      this.visitErrors.set(applied.errors);
      return;
    }
    this.visitErrors.set({});
    await this.persistBook(current, applied.book);
    if (!this.visitFormError() && !this.readingFormError()) {
      const saved = this.books().find(entry => entry.clientId === current.clientId);
      if (saved) this.lastVisitUndo = { clientId: saved.clientId, visitId: applied.visit.id, revision: saved.revision };
      this.discardVisit();
    }
  }

  protected async undoLastVisit(): Promise<void> {
    const current = this.selected();
    const undo = this.lastVisitUndo;
    if (!current || !undo || undo.clientId !== current.clientId || this.busy()) return;
    if (current.revision !== undo.revision) {
      this.visitFormError.set('This vehicle book changed after the visit. Undo is no longer available.');
      this.lastVisitUndo = null;
      return;
    }
    const next = undoVisit(current.book, undo.visitId);
    if (!next) {
      this.visitFormError.set('That visit can no longer be undone.');
      return;
    }
    await this.persistBook(current, next);
    if (!this.visitFormError()) this.lastVisitUndo = null;
  }

  protected canUndoVisit(entry: GarageEntry): boolean {
    return this.lastVisitUndo?.clientId === entry.clientId && this.lastVisitUndo.revision === entry.revision;
  }

  protected vehicleToday(entry: GarageEntry): string {
    this.clockTick();
    return todayInVehicleZone(entry.book.vehicle.zone, this.now());
  }

  protected vehicleMeta(entry: GarageEntry): string {
    const vehicle = entry.book.vehicle;
    const bits = [this.unitLabel(vehicle.distanceUnit), vehicle.currency, vehicle.zone];
    if (vehicle.year) bits.unshift(String(vehicle.year));
    if (vehicle.make) bits.push(vehicle.make);
    if (vehicle.model) bits.push(vehicle.model);
    const next = this.scheduleRows(entry)[0];
    if (next) bits.push(next.name);
    if (vehicle.archivedOn) bits.push(`Archived ${this.formatCivil(vehicle.archivedOn)}`);
    return bits.join(' · ');
  }

  protected activeBooks(): readonly GarageEntry[] {
    return this.books().filter(entry => !entry.book.vehicle.archivedOn);
  }

  protected archivedBooks(): readonly GarageEntry[] {
    return this.books().filter(entry => !!entry.book.vehicle.archivedOn);
  }

  protected listedBooks(): readonly GarageEntry[] {
    return this.showArchived() ? this.archivedBooks() : this.activeBooks();
  }

  protected fleetGroups(): ReadonlyArray<{ band: string; entries: GarageEntry[] }> {
    const groups = new Map<string, GarageEntry[]>();
    for (const entry of this.activeBooks()) {
      const band = this.scheduleRows(entry)[0]?.band ?? 'later';
      const list = groups.get(band) ?? [];
      list.push(entry);
      groups.set(band, list);
    }
    return ['past', 'due', 'upcoming', 'unknown', 'later']
      .filter(band => groups.has(band))
      .map(band => ({ band, entries: groups.get(band)! }));
  }

  protected upcomingTasks(entry: GarageEntry): GarageScheduleRow[] {
    const seen = new Set<string>();
    const rows: GarageScheduleRow[] = [];
    for (const row of this.scheduleRows(entry)) {
      if (row.band !== 'due' && row.band !== 'upcoming') continue;
      const key = row.name.trim().toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      rows.push(row);
      if (rows.length === 3) break;
    }
    return rows;
  }

  protected latestVisit(entry: GarageEntry): GarageVisit | null {
    return this.visitRows(entry)[0] ?? null;
  }

  protected filteredVisits(entry: GarageEntry): GarageVisit[] {
    return this.filteredHistory(entry)
      .filter(row => row.kind === 'service' && row.visit)
      .map(row => row.visit!);
  }

  protected filteredHistory(entry: GarageEntry): GarageHistoryRow[] {
    const year = this.historyYear();
    const query = this.historyQuery().trim().toLowerCase();
    const kind = this.historyKind();
    const category = this.historyCategory();
    return this.historyRows(entry).filter(row => {
      if (year !== 'all' && !row.on.startsWith(year)) return false;
      if (kind !== 'all' && row.kind !== kind) return false;
      if (category !== 'all' && row.category !== category) return false;
      if (!query) return true;
      return row.hay.includes(query);
    });
  }

  protected pagedHistory(entry: GarageEntry): GarageHistoryRow[] {
    const start = this.historyPage() * this.historyPageSize;
    return this.filteredHistory(entry).slice(start, start + this.historyPageSize);
  }

  protected historyPageCount(entry: GarageEntry): number {
    return Math.max(1, Math.ceil(this.filteredHistory(entry).length / this.historyPageSize));
  }

  protected historyYears(entry: GarageEntry): string[] {
    return [...new Set(this.historyRows(entry).map(row => row.on.slice(0, 4)))];
  }

  protected historyCategories(entry: GarageEntry): string[] {
    return [...new Set(this.historyRows(entry).map(row => row.category))];
  }

  protected clearHistoryFilters(): void {
    this.historyYear.set('all');
    this.historyQuery.set('');
    this.historyKind.set('all');
    this.historyCategory.set('all');
    this.historyPage.set(0);
  }

  protected setHistoryKind(value: string): void {
    this.historyKind.set(value === 'reading' || value === 'service' ? value : 'all');
    this.historyPage.set(0);
  }

  protected historyFiltersActive(): boolean {
    return this.historyYear() !== 'all' || !!this.historyQuery() || this.historyKind() !== 'all' || this.historyCategory() !== 'all';
  }

  protected historyRowsEmpty(entry: GarageEntry): boolean {
    return !this.visitRows(entry).length && !orderedReadings(entry.book).length;
  }

  protected async removeHistoryVisit(visitId: string): Promise<void> {
    const current = this.selected();
    if (!current || this.busy() || this.isArchived(current)) return;
    const preview = visitRemovalPreview(current.book, visitId);
    if (!preview.length) return;
    if (!window.confirm(`Remove this visit? ${preview.join(' ')}`)) return;
    const next = removeVisit(current.book, visitId);
    if (!next) {
      this.visitFormError.set('That visit can no longer be removed.');
      return;
    }
    await this.persistBook(current, next);
    if (this.lastVisitUndo?.visitId === visitId) this.lastVisitUndo = null;
  }

  protected async removeHistoryVisitItem(visitId: string, itemIndex: number): Promise<void> {
    const current = this.selected();
    if (!current || this.busy() || this.isArchived(current)) return;
    const visit = orderedVisits(current.book).find(item => item.id === visitId);
    const label = visit?.items[itemIndex]?.label;
    if (!label) return;
    if (!window.confirm(`Remove ${label} from this visit?`)) return;
    const next = removeVisitItem(current.book, visitId, itemIndex);
    if (!next) {
      this.visitFormError.set('That work item can no longer be removed.');
      return;
    }
    await this.persistBook(current, next);
  }

  private historyRows(entry: GarageEntry): GarageHistoryRow[] {
    const visits = this.visitRows(entry).map(visit => ({
      id: visit.id,
      kind: 'service' as const,
      on: visit.performedOn,
      title: this.formatCivil(visit.performedOn),
      meta: visit.items.map(item => item.label).join(', '),
      category: visit.items[0]?.label ?? 'Service',
      hay: [visit.performedOn, visit.shop ?? '', visit.note ?? '', visit.invoice ?? '', ...visit.items.map(item => item.label)].join(' ').toLowerCase(),
      visit,
    }));
    const readings = [...orderedReadings(entry.book)].reverse().map(reading => ({
      id: reading.id,
      kind: 'reading' as const,
      on: reading.measuredOn,
      title: this.formatCivil(reading.measuredOn),
      meta: this.formatGauge(reading),
      category: 'Reading',
      hay: `${reading.measuredOn} ${this.formatGauge(reading)} reading`.toLowerCase(),
      sequence: reading.sequence,
    }));
    return [...visits, ...readings].sort((left, right) => {
      if (left.on !== right.on) return left.on < right.on ? 1 : -1;
      if (left.kind !== right.kind) return left.kind === 'service' ? -1 : 1;
      if (left.kind === 'reading' && right.kind === 'reading') return (right.sequence ?? 0) - (left.sequence ?? 0);
      return left.id.localeCompare(right.id);
    });
  }

  protected isArchived(entry: GarageEntry): boolean {
    return !!entry.book.vehicle.archivedOn;
  }

  protected pendingArchiveTasks(entry: GarageEntry): GarageTask[] {
    return entry.book.tasks.filter(task => task.status === 'active' || task.status === 'paused');
  }

  protected async archiveVehicle(): Promise<void> {
    const current = this.selected();
    if (!current || this.busy() || this.isArchived(current)) return;
    if (!this.archivePreview()) {
      this.archiveOn.set(this.vehicleToday(current));
      this.archivePreview.set(true);
      return;
    }
    const archivedOn = this.archiveOn().trim();
    if (!isCivilDay(archivedOn)) {
      this.readingFormError.set('Enter a real archive date.');
      return;
    }
    await this.persistBook(current, {
      ...current.book,
      vehicle: { ...current.book.vehicle, archivedOn },
    });
    if (!this.readingFormError()) this.archivePreview.set(false);
  }

  protected async restoreVehicle(): Promise<void> {
    const current = this.selected();
    if (!current || this.busy() || !this.isArchived(current)) return;
    if (!this.restorePreview()) {
      this.restorePreview.set(true);
      return;
    }
    const vehicle = { ...current.book.vehicle };
    delete vehicle.archivedOn;
    await this.persistBook(current, { ...current.book, vehicle });
    if (!this.readingFormError()) {
      this.restorePreview.set(false);
      if (!this.archivedBooks().length) this.showArchived.set(false);
    }
  }

  protected async deleteVehicle(): Promise<void> {
    const current = this.selected();
    if (!current || this.busy() || !this.isArchived(current)) return;
    if (this.deletePhrase().trim() !== current.book.vehicle.name) {
      this.readingFormError.set('Type the vehicle name to remove it permanently.');
      return;
    }
    this.busy.set(true);
    const generation = this.generation;
    try {
      await this.store.deleteBook(current.clientId, current.revision);
      if (generation !== this.generation) return;
      this.books.set([...this.store.booksSnapshot]);
      this.selectedId.set(null);
      this.deletePhrase.set('');
      await this.router.navigateByUrl('/garage');
    } catch (error) {
      if (generation !== this.generation) return;
      this.readingFormError.set(error instanceof Error ? error.message : 'Could not remove this vehicle.');
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  protected deleteImpact(entry: GarageEntry): string {
    const readings = entry.book.readings.length;
    const visits = entry.book.visits.length;
    const reminders = entry.book.tasks.length;
    const readingWord = readings === 1 ? 'reading' : 'readings';
    const visitWord = visits === 1 ? 'visit' : 'visits';
    const reminderWord = reminders === 1 ? 'reminder' : 'reminders';
    return `${readings} ${readingWord}, ${visits} ${visitWord}, and ${reminders} ${reminderWord} will be removed.`;
  }

  protected optionalFacts(vehicle: GarageVehicle): ReadonlyArray<{ label: string; value: string }> {
    const facts: Array<{ label: string; value: string }> = [];
    if (vehicle.year) facts.push({ label: 'Year', value: String(vehicle.year) });
    if (vehicle.make) facts.push({ label: 'Make', value: vehicle.make });
    if (vehicle.model) facts.push({ label: 'Model', value: vehicle.model });
    if (vehicle.trim) facts.push({ label: 'Trim', value: vehicle.trim });
    if (vehicle.powertrain) facts.push({ label: 'Powertrain', value: vehicle.powertrain });
    if (vehicle.acquiredOn) facts.push({ label: 'Acquired', value: this.formatCivil(vehicle.acquiredOn) });
    if (vehicle.note) facts.push({ label: 'Note', value: vehicle.note });
    return facts;
  }

  protected startAdd(): void {
    if (this.atCap() || this.busy()) return;
    const next = emptyVehicleDraft({ zone: browserTimeZone(), currency: defaultCurrency() });
    this.draftBaseline = next;
    this.draft.set(next);
    this.errors.set({});
    this.formError.set('');
    this.warning.set('');
    this.uncertain.set(false);
    this.detailsOpen.set(false);
    this.revealVin.set(false);
    this.revealPlate.set(false);
    this.adding.set(true);
    afterNextRender(() => (this.host.nativeElement.querySelector('#garage-name') as HTMLElement | null)?.focus(), { injector: this.injector });
  }

  protected cancelAdd(): void {
    if (this.draftDirty() && !window.confirm('Discard this vehicle draft?')) return;
    this.discardAdd();
    queueMicrotask(() => (this.host.nativeElement.querySelector('[data-garage-add] button, [data-garage-add]') as HTMLElement | null)?.focus());
  }

  protected patch<K extends keyof GarageVehicleDraft>(key: K, value: string): void {
    this.draft.update(current => ({ ...current, [key]: value }));
  }

  protected async save(): Promise<void> {
    if (this.busy()) return;
    const draft = this.draft();
    const errors = validateVehicleDraft(draft);
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      if (errors.year || errors.acquiredOn) this.detailsOpen.set(true);
      afterNextRender(() => {
        (this.host.nativeElement.querySelector('[data-field-invalid="true"]') as HTMLElement | null)?.focus();
      }, { injector: this.injector });
      return;
    }
    const books = this.books().map(entry => entry.book);
    this.warning.set([duplicateNameWarning(draft.name, books), duplicateIdentifierWarning(draft, books)].filter(Boolean).join(' '));
    this.busy.set(true);
    this.formError.set('');
    const generation = this.generation;
    try {
      const saved = this.uncertain()
        ? await this.store.retryCreate(draft)
        : await this.store.createVehicle(draft);
      if (generation !== this.generation) return;
      this.books.set([...this.store.booksSnapshot]);
      this.unreadable.set(this.store.unreadableCount);
      this.booksLoaded = true;
      this.adding.set(false);
      this.uncertain.set(false);
      this.resetDraft();
      this.busy.set(false);
      const path = garagePath(saved.clientId);
      if (this.router.url !== path) await this.router.navigateByUrl(path);
      if (generation !== this.generation) return;
      this.applyLoadedUrl(parseGarageUrl(searchFromQuery(this.route.snapshot.queryParamMap)));
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof GarageLockedError) {
        this.dropPrivate();
        this.phase.set('locked');
        return;
      }
      if (error instanceof GarageUncertainSaveError) {
        this.uncertain.set(true);
        this.formError.set(error.message);
        return;
      }
      if (error instanceof GarageCapacityError) {
        this.formError.set(error.message);
        return;
      }
      this.formError.set('Could not save this vehicle. The draft is still here.');
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  protected retry(): void {
    this.booksLoaded = false;
    void this.resolve();
  }

  protected startAddReading(): void {
    const current = this.selected();
    if (!current || this.busy()) return;
    const draft = emptyReadingDraft(current.book.vehicle.distanceUnit, current.book.vehicle.zone, this.now());
    this.readingBaseline = { ...draft };
    this.readingDraft.set(draft);
    this.editingReadingId.set(null);
    this.openReadingEditor('add');
  }

  protected startEditReading(readingId: string): void {
    const current = this.selected();
    const reading = current?.book.readings.find(item => item.id === readingId);
    if (!current || !reading || this.busy()) return;
    const draft = { measuredOn: reading.measuredOn, value: reading.value, unit: reading.unit };
    this.readingBaseline = { ...draft };
    this.readingDraft.set(draft);
    this.editingReadingId.set(readingId);
    this.openReadingEditor('edit');
  }

  protected startReplacement(): void {
    const current = this.selected();
    if (!current || this.busy() || !current.book.readings.length) return;
    const draft = emptyReplacementDraft(current.book.vehicle.distanceUnit, current.book.vehicle.zone, this.now());
    this.replacementBaseline = { ...draft };
    this.replacementDraft.set(draft);
    this.openReadingEditor('replace');
  }

  protected startClosing(segmentId: string): void {
    const current = this.selected();
    if (!current || this.busy() || this.isArchived(current)) return;
    const draft = emptyReadingDraft(current.book.vehicle.distanceUnit, current.book.vehicle.zone, this.now());
    this.readingBaseline = { ...draft };
    this.readingDraft.set(draft);
    this.closingSegmentId.set(segmentId);
    this.openReadingEditor('close');
  }

  protected cancelReadingEditor(): void {
    if (this.readingDirty() && !window.confirm('Discard this reading draft?')) return;
    this.discardReadingEditor();
  }

  protected patchReading<K extends keyof GarageReadingDraft>(key: K, value: string): void {
    this.readingDraft.update(current => ({ ...current, [key]: value }));
  }

  protected patchReplacement<K extends keyof GarageReplacementDraft>(key: K, value: string): void {
    this.replacementDraft.update(current => ({ ...current, [key]: value }));
  }

  protected applyCorrection(correction: GarageCorrection): void {
    if (correction.kind === 'date') {
      (this.host.nativeElement.querySelector('#garage-reading-date, #garage-replace-date') as HTMLElement | null)?.focus();
      return;
    }
    if (correction.kind === 'prior' && correction.readingId) {
      this.startEditReading(correction.readingId);
      return;
    }
    if (correction.kind === 'replace') this.startReplacement();
  }

  protected async saveReading(): Promise<void> {
    const current = this.selected();
    if (!current || this.busy()) return;
    const editor = this.readingEditor();
    const now = this.now();
    const result = editor === 'replace'
      ? recordReplacement(current.book, this.replacementDraft(), now)
      : editor === 'edit' && this.editingReadingId()
        ? editReading(current.book, this.editingReadingId()!, this.readingDraft(), now)
        : editor === 'close' && this.closingSegmentId()
          ? supplyClosingReading(current.book, this.closingSegmentId()!, this.readingDraft(), now)
          : addReading(current.book, this.readingDraft(), now);
    if (!result.ok) {
      this.readingErrors.set(result.errors);
      this.readingCorrections.set(result.corrections ?? []);
      afterNextRender(() => this.revealReadingControl('[data-field-invalid="true"]'), { injector: this.injector });
      return;
    }
    await this.persistBook(current, result.book);
  }

  protected async deleteReading(readingId: string): Promise<void> {
    const current = this.selected();
    if (!current || this.busy()) return;
    if (!window.confirm('Remove this reading?')) return;
    const result = removeReading(current.book, readingId);
    if (!result.ok) {
      this.readingFormError.set(result.errors.form ?? 'Could not remove this reading.');
      return;
    }
    await this.persistBook(current, result.book);
  }

  protected async undoReplacement(): Promise<void> {
    const current = this.selected();
    if (!current || this.busy() || this.isArchived(current)) return;
    if (!window.confirm('Reverse this meter replacement?')) return;
    const result = reverseReplacement(current.book);
    if (!result.ok) {
      this.readingFormError.set(result.errors.form ?? 'Could not reverse this replacement.');
      return;
    }
    await this.persistBook(current, result.book);
  }

  private async persistBook(current: GarageEntry, book: GarageEntry['book']): Promise<void> {
    this.busy.set(true);
    this.readingFormError.set('');
    this.reminderFormError.set('');
    this.visitFormError.set('');
    this.conflictText.set('');
    const generation = this.generation;
    try {
      const saved = this.readingUncertain()
        ? await this.store.retrySave()
        : await this.store.saveBook(current.clientId, book, current.revision);
      if (generation !== this.generation) return;
      this.books.set([...this.store.booksSnapshot]);
      this.unreadable.set(this.store.unreadableCount);
      this.discardReadingEditor();
      this.busy.set(false);
      this.selectedId.set(saved.clientId);
    } catch (error) {
      if (generation !== this.generation) return;
      if (error instanceof GarageLockedError) {
        this.dropPrivate();
        this.phase.set('locked');
        return;
      }
      if (error instanceof GarageUncertainSaveError) {
        this.readingUncertain.set(true);
        this.readingFormError.set(error.message);
        this.reminderFormError.set(error.message);
        this.visitFormError.set(error.message);
        return;
      }
      if (error instanceof GarageConflictError) {
        this.books.set([...this.store.booksSnapshot]);
        const winner = lastReading(error.winner.book);
        this.conflictText.set(winner
          ? `Saved version ends at ${formatGauge(winner)} on ${this.formatCivil(winner.measuredOn)}. Reapply only after reviewing that change.`
          : 'This vehicle book changed in another editor. Review the saved version before reapplying.');
        this.readingFormError.set(error.message);
        this.reminderFormError.set(error.message);
        this.visitFormError.set(error.message);
        return;
      }
      if (error instanceof GarageCapacityError) {
        this.readingFormError.set(error.message);
        this.reminderFormError.set(error.message);
        this.visitFormError.set(error.message);
        return;
      }
      this.readingFormError.set('Could not save this reading. The draft is still here.');
      this.reminderFormError.set('Could not save this reminder. The draft is still here.');
      this.visitFormError.set('Could not save this visit. The draft is still here.');
    } finally {
      if (generation === this.generation) this.busy.set(false);
    }
  }

  private openReadingEditor(editor: ReadingEditor): void {
    this.readingEditor.set(editor);
    this.readingErrors.set({});
    this.readingCorrections.set([]);
    this.readingFormError.set('');
    this.readingUncertain.set(false);
    this.conflictText.set('');
    afterNextRender(() => this.revealReadingControl('#garage-reading-value, #garage-replace-opening'), { injector: this.injector });
  }

  private revealReadingControl(selector: string): void {
    const field = this.host.nativeElement.querySelector(selector) as HTMLElement | null;
    if (!field) return;
    field.focus({ preventScroll: true });
    if (window.matchMedia('(min-width: 760px)').matches) {
      const intro = this.host.nativeElement.querySelector('.garage-form--reading .garage-form__intro') as HTMLElement | null;
      intro?.scrollIntoView({ block: 'start', inline: 'nearest' });
      return;
    }
    const dockTop = document.querySelector('.phone-dock')?.getBoundingClientRect().top ?? window.innerHeight;
    const headerBottom = document.querySelector('.suite-header')?.getBoundingClientRect().bottom ?? 0;
    field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const corrections = this.host.nativeElement.querySelector('.garage-form--reading .garage-corrections') as HTMLElement | null;
    const lastCorrection = corrections
      ? ([...corrections.querySelectorAll(':scope > ui-button, :scope > button')].at(-1) as HTMLElement | undefined) ?? null
      : null;
    if (lastCorrection && lastCorrection.getBoundingClientRect().bottom > dockTop - 8) {
      lastCorrection.scrollIntoView({ block: 'end', inline: 'nearest' });
    } else {
      const fieldBox = field.getBoundingClientRect();
      if (fieldBox.top < headerBottom + 4 || fieldBox.bottom > dockTop - 4) {
        field.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    }
    if (field.getBoundingClientRect().top < headerBottom + 4) {
      field.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }

  private readingDirty(): boolean {
    if (this.readingEditor() === 'replace') {
      const draft = this.replacementDraft();
      const baseline = this.replacementBaseline;
      return !!baseline && (Object.keys(draft) as Array<keyof GarageReplacementDraft>).some(key => draft[key] !== baseline[key]);
    }
    const draft = this.readingDraft();
    const baseline = this.readingBaseline;
    return !!baseline && (draft.measuredOn !== baseline.measuredOn || draft.value !== baseline.value || draft.unit !== baseline.unit);
  }

  private discardReadingEditor(): void {
    this.readingEditor.set(null);
    this.readingBaseline = null;
    this.replacementBaseline = null;
    this.editingReadingId.set(null);
    this.closingSegmentId.set(null);
    this.readingDraft.set({ measuredOn: '', value: '', unit: 'mi' });
    this.replacementDraft.set(emptyReplacementDraft('mi', 'UTC'));
    this.readingErrors.set({});
    this.readingCorrections.set([]);
    this.readingFormError.set('');
    this.readingUncertain.set(false);
    this.conflictText.set('');
    this.store.clearDrafts();
  }

  private draftDirty(): boolean {
    const draft = this.draft();
    return DRAFT_KEYS.some(key => draft[key] !== this.draftBaseline[key]);
  }

  private discardAdd(): void {
    this.adding.set(false);
    this.resetDraft();
    this.store.clearDrafts();
  }

  private resetDraft(): void {
    this.draftBaseline = emptyVehicleDraft();
    this.draft.set(emptyVehicleDraft());
    this.errors.set({});
    this.formError.set('');
    this.warning.set('');
    this.uncertain.set(false);
    this.detailsOpen.set(false);
    this.revealVin.set(false);
    this.revealPlate.set(false);
  }

  private dropPrivate(): void {
    this.generation += 1;
    this.read?.abort();
    this.read = null;
    this.booksLoaded = false;
    this.books.set([]);
    this.unreadable.set(0);
    this.selectedId.set(null);
    this.adding.set(false);
    this.resetDraft();
    this.discardReadingEditor();
    this.discardReminder();
    this.discardVisit();
    this.lastVisitUndo = null;
    this.busy.set(false);
    this.revealSavedVin.set(false);
    this.revealSavedPlate.set(false);
    this.showAllReadings.set(false);
    this.archivePreview.set(false);
    this.restorePreview.set(false);
    this.store.invalidate();
    if (!this.session.currentUser) this.phase.set('expired');
    else if (!financeVaultPresent()) this.phase.set('locked');
  }

  private canApplyLoadedBooks(): boolean {
    if (!this.booksLoaded || !this.session.currentUser || !financeVaultPresent()) return false;
    const phase = this.phase();
    return phase === 'empty' || phase === 'ready' || phase === 'incomplete' || phase === 'missing';
  }

  private applyLoadedUrl(parsed: GarageUrl): void {
    this.revealSavedVin.set(false);
    this.revealSavedPlate.set(false);
    const books = this.books();
    const unreadable = this.unreadable();
    if (parsed.unavailable) {
      this.selectedId.set(null);
      this.phase.set('missing');
      return;
    }
    if (parsed.vehicleId) {
      const found = books.some(entry => entry.clientId === parsed.vehicleId);
      if (this.selectedId() !== parsed.vehicleId) this.showAllReadings.set(false);
      this.selectedId.set(found ? parsed.vehicleId : null);
      this.selectedTab.set(parsed.tab === 'schedule' || parsed.tab === 'history' ? parsed.tab : 'overview');
      this.phase.set(found ? (unreadable ? 'incomplete' : 'ready') : 'missing');
      return;
    }
    if (books.length === 0 && unreadable === 0) {
      this.selectedId.set(null);
      this.phase.set('empty');
      return;
    }
    const active = books.filter(entry => !entry.book.vehicle.archivedOn);
    this.selectedId.set(active.length === 1 ? active[0].clientId : null);
    this.selectedTab.set(parsed.tab === 'schedule' || parsed.tab === 'history' ? parsed.tab : 'overview');
    this.phase.set(unreadable ? 'incomplete' : 'ready');
  }

  private async resolve(): Promise<void> {
    const generation = this.generation;
    const parsed = parseGarageUrl(searchFromQuery(this.route.snapshot.queryParamMap));
    await this.resolveGate(generation, parsed);
  }

  private async resolveGate(generation: number, parsed = parseGarageUrl(new URLSearchParams())): Promise<void> {
    this.read?.abort();
    const controller = new AbortController();
    this.read = controller;
    this.booksLoaded = false;
    this.phase.set('loading');
    this.books.set([]);
    this.unreadable.set(0);
    this.revealSavedVin.set(false);
    this.revealSavedPlate.set(false);
    if (!this.session.currentUser) {
      this.phase.set('expired');
      return;
    }
    if (financeVaultPresent()) {
      let result;
      try {
        result = await this.store.load({ signal: controller.signal });
      } catch {
        if (generation === this.generation && !controller.signal.aborted) this.phase.set('unavailable');
        return;
      }
      if (generation !== this.generation || controller.signal.aborted) return;
      if (result.state === 'ready') {
        this.books.set(result.books);
        this.unreadable.set(result.unreadable);
        this.booksLoaded = true;
        this.applyLoadedUrl(parsed);
        return;
      }
      if (result.state === 'expired') {
        this.phase.set('expired');
        return;
      }
      if (result.state === 'unavailable') {
        this.phase.set('unavailable');
        return;
      }
    }
    const exists = await this.vaultExists();
    if (generation !== this.generation || controller.signal.aborted) return;
    if (exists === true) {
      this.phase.set('locked');
      return;
    }
    this.phase.set(exists === false ? 'absent' : 'unavailable');
  }

  private reminderDirty(): boolean {
    const baseline = this.reminderBaseline;
    if (!baseline) return false;
    return JSON.stringify(this.reminderDraft()) !== JSON.stringify(baseline);
  }

  private discardReminder(): void {
    this.reminderOpen.set(false);
    this.editingTaskId.set(null);
    this.reminderBaseline = null;
    this.reminderDraft.set(emptyTaskDraft('mi'));
    this.reminderErrors.set({});
    this.reminderFormError.set('');
  }

  private visitDirty(): boolean {
    const baseline = this.visitBaseline;
    if (!baseline) return false;
    return JSON.stringify(this.visitDraft()) !== JSON.stringify(baseline);
  }

  private discardVisit(): void {
    this.visitOpen.set(false);
    this.visitBaseline = null;
    this.visitDraft.set(emptyVisitDraft('UTC'));
    this.visitErrors.set({});
    this.visitFormError.set('');
    this.visitDuplicate.set('');
  }
}
