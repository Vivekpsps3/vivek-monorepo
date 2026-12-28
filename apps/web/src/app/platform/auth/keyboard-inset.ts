/** Keep the focused field and submit above the software keyboard. */
export function bindKeyboardInset(host: HTMLElement, destroy: () => void): () => void {
  const viewport = window.visualViewport;
  const apply = () => {
    const inset = viewport
      ? Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop))
      : 0;
    host.style.setProperty('--keyboard-inset', `${inset}px`);
    document.documentElement.style.setProperty('--keyboard-inset', `${inset}px`);
    const active = document.activeElement;
    if (active instanceof HTMLElement && host.contains(active)
      && active.matches('input, textarea, select, [contenteditable="true"]')) {
      active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
  if (viewport) {
    viewport.addEventListener('resize', apply);
    viewport.addEventListener('scroll', apply);
  }
  window.addEventListener('resize', apply);
  host.addEventListener('focusin', apply);
  apply();
  return () => {
    viewport?.removeEventListener('resize', apply);
    viewport?.removeEventListener('scroll', apply);
    window.removeEventListener('resize', apply);
    host.removeEventListener('focusin', apply);
    host.style.removeProperty('--keyboard-inset');
    document.documentElement.style.removeProperty('--keyboard-inset');
    destroy();
  };
}
