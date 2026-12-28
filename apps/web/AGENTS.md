# Private shell and projections

Start with [routes](src/app/routes.ts), [platform session](src/app/platform/session.service.ts)
and the affected [Hub](src/app/hub/) or [search](src/app/search/) owner.
Domain applications expose their own public APIs. Shell code composes those APIs;
it must not become a second Finance, Travel or Media store. Private layout starts
Finance trip spend and `FinanceLockService` so Garage and Health lock with the vault.

Read guidance for [Town/Health](src/app/town/AGENTS.md),
[World](src/app/world/AGENTS.md), [Pixels](src/app/pixels/AGENTS.md),
[Garage](src/app/garage/AGENTS.md), or [Settings](src/app/settings/AGENTS.md)
when editing them.

Keep locked, empty, stale, expired and unavailable sources independent. Invalidate
old owner, route and query work before publication. Clear private snapshots on lock.
Dispose listeners when their consumer ends. Search retries Travel/Media while
keeping current local Finance matches.

Hub Up next, agenda, and app cards share Travel, Media, Town, habits, and one
browser-only Finance load. Keep Hub alive across `/hub` and `/hub/agenda`.
Month and source filters live in the URL. Compact Up next keeps its 14-day window
and overdue rules. Reminder PATCH uses every ReminderIn field.

Account forms share `platform/auth/account-error.ts` for safe copy and Retry-After;
keep username validation with `@vivek/auth`. Note and photo links live in platform.

The shell owns global shortcuts. Hub Quick add opens existing editors with
browser-local dates and owner-bound vault return for Health.
Health checks are admin-only, owner-bound and visibility-throttled. Share source
responses and test request counts; reuse must preserve result semantics.

The switcher lists apps before one app’s guarded sections, initially the current app’s.
Phone dock: Hub, Apps, Add, Find, Sections. Cancel and the commit verb replace the
dock while a matching page form is focused; extra save verbs stay on that dock.
Dialogs keep Cancel adjacent. Keep that form mounted. Hub pins store
allowlisted IDs per owner and device. Reset restores the default order.
Canceled navigation preserves browser history. Verify refresh and keyboard focus.
See [FRONTEND](../../docs/FRONTEND.md). Run root Karma and [browser journeys](e2e/).
