import { inject } from '@angular/core';
import { RedirectCommand, Router, type CanActivateFn } from '@angular/router';
import { ReturnContext, returnPath } from '@vivek/ui';
import { legacyWorldDestination } from './date-visit';

/** Send every legacy World URL to its owner before a page loads. */
export const legacyWorldGuard: CanActivateFn = route => {
  const params = new URLSearchParams();
  for (const key of route.queryParamMap.keys) {
    for (const value of route.queryParamMap.getAll(key)) params.append(key, value);
  }
  const router = inject(Router);
  const destination = legacyWorldDestination(params, router.url);
  const returns = inject(ReturnContext);
  const previous = returnPath(router.url.split('#')[0] ?? '');
  const next = new URL(destination, 'http://localhost').searchParams.get('next');
  const state = previous && next === previous ? returns.link(destination) : {};
  // Keep the caller's replaceUrl. An in-app visit pushes Pixels and leaves the
  // room in history. A browser load of the legacy URL replaces that entry.
  return new RedirectCommand(router.parseUrl(destination), { state });
};
