import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  HostListener,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  ConfirmService,
  ThemeService,
  UiBadgeComponent,
  UiButtonComponent,
  UiCardComponent,
  UiConfirmDialogComponent,
  UiDataTableComponent,
  UiDialogComponent,
  UiEmptyStateComponent,
  UiFieldComponent,
  UiFieldControlDirective,
  UiIconComponent,
  UiInputComponent,
  UiMenuComponent,
  UiMenuItemDirective,
  UiPageHeaderComponent,
  UiSectionNavComponent,
  UiSegmentedComponent,
  UiSelectComponent,
  UiSkeletonComponent,
  UiStateComponent,
  beginOverlayPrivacyCut,
  cutOpenOverlays,
  endOverlayPrivacyCut,
  type HubCardState,
  type UiBadgeVariant,
  type UiButtonVariant,
  type UiSectionNavItem,
  type UiSegmentedOption,
  type UiSelectOption,
} from '@vivek/ui';

interface TokenSwatch {
  name: string;
  token: string;
}

interface TypeSample {
  role: string;
  token: string;
  sample: string;
  className: string;
}

interface LedgerRow {
  name: string;
  quantity: string;
  value: string;
  status: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    UiBadgeComponent,
    UiButtonComponent,
    UiCardComponent,
    UiConfirmDialogComponent,
    UiDataTableComponent,
    UiDialogComponent,
    UiEmptyStateComponent,
    UiFieldComponent,
    UiFieldControlDirective,
    UiIconComponent,
    UiInputComponent,
    UiMenuComponent,
    UiMenuItemDirective,
    UiPageHeaderComponent,
    UiSectionNavComponent,
    UiSegmentedComponent,
    UiSelectComponent,
    UiSkeletonComponent,
    UiStateComponent,
  ],
  templateUrl: './gallery.component.html',
  styleUrl: './gallery.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GalleryComponent {
  private readonly document = inject(DOCUMENT);
  private readonly theme = inject(ThemeService);
  private readonly confirm = inject(ConfirmService);
  private readonly destroy = inject(DestroyRef);

  readonly resolvedTheme = signal(this.theme.resolved);
  readonly viewportWidth = signal(this.document.defaultView?.innerWidth ?? 1280);
  readonly reducedMotion = signal(false);
  readonly selectedPreset = signal(true);
  readonly saving = signal(false);
  readonly dialogOpen = signal(false);
  readonly sheetOpen = signal(false);
  readonly motionReplay = signal(0);
  readonly fieldName = signal('Harbor slip');
  readonly fieldAmount = signal('1240.00');
  readonly fieldSecret = signal('synthetic-pass');
  readonly fieldInvalid = signal('');
  readonly civilDayError = signal<string | null>(null);
  readonly civilDay = signal('2026-03-12');
  readonly resolvedCivilDay = computed(() => {
    const value = this.civilDay();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Enter a complete civil day.';
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    });
  });
  readonly selectValue = signal('posted');
  readonly nativeSelect = signal('week');
  readonly includeZero = signal(true);
  readonly comparePrior = signal(false);
  readonly sortKey = signal('name');
  readonly segmentedValue = signal<string | number | null>('index');
  readonly compactSegment = signal<string | number | null>('day');
  readonly menuChoice = signal('No menu action yet');
  readonly confirmResult = signal('No confirmation yet');
  readonly overlayNote = signal('No overlay cut yet.');
  readonly stateKind = signal<HubCardState>('empty');

  readonly buttonVariants: readonly UiButtonVariant[] = [
    'primary',
    'secondary',
    'ghost',
    'danger',
    'danger-ghost',
  ];
  readonly badgeVariants: readonly UiBadgeVariant[] = ['default', 'success', 'warning', 'danger'];
  readonly stateKinds: readonly HubCardState[] = [
    'loading',
    'ready',
    'empty',
    'unavailable',
    'expired',
    'stale',
    'locked',
  ];

  readonly swatches: readonly TokenSwatch[] = [
    { name: 'Ground', token: '--ground' },
    { name: 'Work surface', token: '--work' },
    { name: 'Selection', token: '--selection' },
    { name: 'Ink', token: '--ink' },
    { name: 'Secondary ink', token: '--ink-secondary' },
    { name: 'Fine rule', token: '--rule' },
    { name: 'Control edge', token: '--edge' },
    { name: 'Action', token: '--action' },
    { name: 'Cut mark', token: '--mark' },
    { name: 'Confirmed', token: '--confirmed' },
    { name: 'Caution', token: '--caution' },
    { name: 'Error', token: '--error' },
    { name: 'Hypothesis', token: '--hypothesis' },
  ];

  readonly typeSamples: readonly TypeSample[] = [
    { role: 'Caption', token: '--text-caption', sample: 'Posted 12 Mar · synthetic fixture', className: 'gallery-type--caption' },
    { role: 'Index', token: '--text-index', sample: 'Harbor checking', className: 'gallery-type--index' },
    { role: 'Working text', token: '--text-working', sample: 'Keep the selected row visible when detail opens.', className: 'gallery-type--working' },
    { role: 'Section', token: '--text-section', sample: 'Where the month went', className: 'gallery-type--section' },
    { role: 'Page', token: '--text-page', sample: 'Instrument desk', className: 'gallery-type--page' },
    { role: 'Quantity', token: '--text-quantity', sample: '1,240.00', className: 'gallery-type--quantity' },
    { role: 'Date or title', token: '--text-title', sample: 'Friday 12 March', className: 'gallery-type--title' },
    { role: 'Public name', token: '--text-public', sample: 'Soundings', className: 'gallery-type--public' },
  ];

  readonly selectOptions: UiSelectOption[] = [
    { value: 'posted', label: 'Posted' },
    { value: 'pending', label: 'Pending' },
    { value: 'void', label: 'Void', disabled: true },
  ];

  readonly segmentedOptions: readonly UiSegmentedOption[] = [
    { value: 'index', label: 'Index' },
    { value: 'editor', label: 'Editor' },
    { value: 'scene', label: 'Scene' },
  ];

  readonly compactOptions: readonly UiSegmentedOption[] = [
    { value: 'day', label: 'Day' },
    { value: 'week', label: 'Week' },
    { value: 'month', label: 'Month' },
  ];

  readonly sectionItems: readonly UiSectionNavItem[] = [
    { label: 'Gallery', link: '/', exact: true },
    { label: 'Tokens', link: '/#tokens' },
    { label: 'Controls', link: '/#buttons' },
  ];

  readonly ledger: readonly LedgerRow[] = [
    { name: 'Harbor checking', quantity: '1', value: '1,240.00', status: 'Posted' },
    { name: 'Paper coast savings', quantity: '1', value: '0.00', status: 'Posted' },
    { name: 'North quay travel float with a long synthetic label', quantity: '3', value: '88.50', status: 'Pending' },
  ];

  readonly viewportNote = computed(() => {
    const width = this.viewportWidth();
    if (width <= 390) return 'At or below the 390px phone width.';
    if (width >= 1280) return 'At or above the 1280px desktop width.';
    return 'Between the 390px and 1280px review widths.';
  });

  constructor() {
    this.theme.theme$.pipe(takeUntilDestroyed(this.destroy)).subscribe(theme => {
      this.resolvedTheme.set(theme);
    });
  }

  @HostListener('window:resize')
  onResize(): void {
    this.viewportWidth.set(this.document.defaultView?.innerWidth ?? this.viewportWidth());
  }

  setTheme(theme: 'light' | 'dark'): void {
    this.theme.set(theme);
  }

  toggleReducedMotion(): void {
    const next = !this.reducedMotion();
    this.reducedMotion.set(next);
    if (next) this.document.documentElement.setAttribute('data-motion', 'reduce');
    else this.document.documentElement.removeAttribute('data-motion');
  }

  readonly rangeValue = signal(40);

  simulateSave(): void {
    if (this.saving()) return;
    this.saving.set(true);
    this.document.defaultView?.setTimeout(() => this.saving.set(false), 1200);
  }

  replayMotion(): void {
    this.motionReplay.update(count => count + 1);
  }

  toggleDialogRapid(): void {
    this.dialogOpen.update(open => !open);
    this.document.defaultView?.setTimeout(() => this.dialogOpen.update(open => !open), 40);
    this.document.defaultView?.setTimeout(() => this.dialogOpen.set(false), 80);
    this.overlayNote.set('Rapid toggles should finish closed.');
  }

  cutOverlaysNow(): void {
    beginOverlayPrivacyCut();
    cutOpenOverlays();
    this.dialogOpen.set(false);
    this.sheetOpen.set(false);
    endOverlayPrivacyCut();
    this.overlayNote.set('Lock cut unmounted overlays immediately.');
  }

  async askConfirm(): Promise<void> {
    const confirmed = await this.confirm.ask(
      'Remove synthetic row',
      'This gallery fixture is not a vault record. Cancel leaves the sample table unchanged.',
      'Remove',
      'Cancel',
    );
    this.confirmResult.set(confirmed ? 'Confirmed the synthetic remove.' : 'Cancelled the synthetic remove.');
  }
}
