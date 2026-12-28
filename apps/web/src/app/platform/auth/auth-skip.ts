/** Path-qualified skip href so `<base href="/">` cannot send `#id` to public home. */
export function authSkipHref(routerUrl: string, landmarkId: string): string {
  const path = routerUrl.split('#')[0] || '/';
  return `${path}#${landmarkId}`;
}

export function skipToAuthLandmark(event: MouseEvent, landmarkId: string): void {
  if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const target = document.getElementById(landmarkId);
  if (!(target instanceof HTMLElement)) return;
  if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
}
