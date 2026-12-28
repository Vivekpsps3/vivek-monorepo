export { UiButtonComponent, type UiButtonVariant, type UiButtonSize } from './ui-button/ui-button.component';
export { SESSION_CONTEXT, type SessionPort } from './session-context';
export { UPDATE_NOTICE, type UpdateNotice } from './update-notice';
export { httpErrorInterceptor, silentErrorToast, SILENT_ERROR_TOAST } from './http-error.interceptor';
export { AppDatePipe, AppDateRangePipe } from './app-date.pipe';
export { MoneyPipe } from './money.pipe';
export { ThemeService, type Theme } from './theme.service';
export { UiCardComponent } from './ui-card/ui-card.component';
export { UiInputComponent } from './ui-input/ui-input.component';
export { UiPageHeaderComponent } from './ui-page-header/ui-page-header.component';
export { UiSectionNavComponent } from './ui-section-nav/ui-section-nav.component';
export { currentSectionNavLink, type UiSectionNavItem } from './ui-section-nav/section-navigation';
export { UiStateComponent } from './ui-state/ui-state.component';
export { type HubCardState } from './hub-card-state';
export { UiIconComponent, type UiIconName } from './ui-icon/ui-icon.component';
export { UiEmptyStateComponent } from './ui-empty-state/ui-empty-state.component';
export { UiBadgeComponent, type UiBadgeVariant } from './ui-badge/ui-badge.component';
export { UiSelectComponent, type UiSelectOption } from './ui-select/ui-select.component';
export { UiSkeletonComponent, type UiSkeletonVariant } from './ui-skeleton/ui-skeleton.component';
export { UiDataTableComponent } from './ui-data-table/ui-data-table.component';
export { UiDialogComponent } from './ui-dialog/ui-dialog.component';
export {
  beginOverlayPrivacyCut,
  cutOpenOverlays,
  endOverlayPrivacyCut,
  overlayPrivacyCutActive,
} from './overlay-motion';
export {
  chartColorAt,
  chartSliceBorder,
  chartTextMuted,
  chartAccentColor,
  chartSuccessColor,
  chartDangerColor,
  chartTooltipTheme,
  chartLegendBottom,
  chartCartesianScales,
} from './chart-theme';
export { UiConfirmDialogComponent } from './ui-confirm-dialog/ui-confirm-dialog.component';
export { ConfirmService, type ConfirmState, type ConfirmActionOptions } from './confirm.service';
export { ToastService, type ToastAction, type ToastKind, type ToastPayload } from './toast.service';
export {
  HTTP_ERROR_FALLBACK,
  TOAST_DURATION_MS,
  TOAST_LIMIT,
  failureCopy,
  httpErrorMessage,
  successCopy,
  toastDuration,
  toastLive,
  toastRole,
} from './toast-contract';
export { UiFieldComponent, UiFieldControlDirective } from './ui-field/ui-field.component';
export {
  applyThemePreference,
  bindSystemTheme,
  readThemeChoice,
  readThemePreference,
  resolveThemeChoice,
  setThemePreference,
  systemTheme,
  type ThemeChoice,
  type UiTheme,
} from './theme-preference';

export { authGuard, adminGuard } from './auth.guard';
export { authNavigation, safeNextPathFrom, safeNextPath, authPath, loginHref, afterAuthUrl, continueAfterAuth } from './after-auth';

export { UserMenuContent } from './user-menu-content';
export { UiMenuComponent } from './ui-menu/ui-menu.component';
export { UiMenuItemDirective } from './ui-menu/ui-menu-item.directive';
export { UiSegmentedComponent, type UiSegmentedOption } from './ui-segmented/ui-segmented.component';
export { FinanceTripSpendRegistry, type TripSpendConfirmResult, type TripSpendConfirmer, type TripSpendLookup, type TripSpendPosting, type TripSpendTotal } from './finance-trip-spend';

export {
  CHANNEL_CAP,
  CHANNEL_WEIGHT,
  DAY_LEVEL_THRESHOLDS,
  DOMINANCE_ORDER,
  LIFE_MIN_ROWS,
  LIFE_WEEK_COUNT,
  WEEK_LEVEL_THRESHOLDS,
  activityCounts,
  dayActivities,
  dayLevel,
  dayScore,
  dominantApp,
  lifeAge,
  lifeRowCount,
  lifeRowDayCount,
  lifeRowStart,
  lifeWeekDayCount,
  lifeWeeks,
  scoreParts,
  sundayOnOrBefore,
  sundayWeekDates,
  weekLevel,
  weekScore,
  weekScoreFromDays,
  weeksBySunday,
  type AppAmounts,
  type DatedChannels,
  type DayChannels,
  type LifeWeekSpan,
  type PixelApp,
  type SundayWeekScore,
} from '../pixels/pixels-score';
export { ReturnContext, currentVaultReturn, isGarageVehicleId, isHealthEntryId, isReturnDate, isReturnTarget, returnPath, vaultReturnQuery, vaultSetupHref, vaultUnlockHref } from './return-context';
export { ReturnLinkDirective } from './ui-page-header/return-link.directive';
