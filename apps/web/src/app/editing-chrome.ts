/** Phone editing chrome: find Cancel and the commit verb on the active form. */

export interface EditingExtra {
  control: HTMLElement;
  label: string;
  disabled: boolean;
}

export interface EditingChrome {
  root: HTMLElement;
  cancel: HTMLElement;
  commit: HTMLElement;
  extras: EditingExtra[];
  cancelLabel: string;
  commitLabel: string;
  commitDisabled: boolean;
}

const FIELD =
  'input:not([type="hidden"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="checkbox"]):not([type="radio"]), textarea, select, [contenteditable="true"]';

/** Native controls plus ui-button hosts, which render an inner button or link. */
const ACTION = 'button, a[href], [role="button"], ui-button';

export function controlLabel(el: HTMLElement): string {
  const control = actionControl(el);
  return (control.getAttribute('aria-label') || control.textContent || el.getAttribute('aria-label') || el.textContent || '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isCancelControl(el: HTMLElement): boolean {
  const control = actionControl(el);
  if (el.hasAttribute('data-edit-cancel') || control.hasAttribute('data-edit-cancel')) return true;
  const label = controlLabel(control).toLowerCase();
  return label === 'cancel' || label.startsWith('cancel ');
}

export function isCommitControl(el: HTMLElement): boolean {
  const control = actionControl(el);
  if (el.hasAttribute('data-edit-commit') || control.hasAttribute('data-edit-commit')) return true;
  if (control instanceof HTMLButtonElement && control.type === 'submit') return true;
  if (control.getAttribute('type') === 'submit' || el.getAttribute('type') === 'submit') return true;
  const label = controlLabel(control).toLowerCase();
  // In-form actions such as Add set stay on the form. The dock owns Cancel and the save verb.
  return /^(save|update|create|record|log|apply|confirm|submit)\b/.test(label);
}

function actionControl(el: HTMLElement): HTMLElement {
  if (el.tagName === 'UI-BUTTON') {
    return el.querySelector<HTMLElement>('button, a[href]') ?? el;
  }
  return el;
}

function markedEditControl(el: HTMLElement): boolean {
  const control = actionControl(el);
  return el.hasAttribute('data-edit-cancel') || el.hasAttribute('data-edit-commit')
    || control.hasAttribute('data-edit-cancel') || control.hasAttribute('data-edit-commit');
}

function concealedByShell(control: HTMLElement): boolean {
  // Dock ownership sets aria-hidden on the action itself. That is not absence.
  if (control.closest('[hidden]')) return true;
  return !!control.parentElement?.closest('[aria-hidden="true"], [hidden]');
}

function visible(el: HTMLElement): boolean {
  const control = actionControl(el);
  if (!control.isConnected) return false;
  // Dock-owned form actions stay discoverable after the shell hides them from tab order.
  if (!markedEditControl(el) && concealedByShell(control)) return false;
  const style = getComputedStyle(control);
  if (style.display === 'none' || style.visibility === 'hidden') return false;
  if (control !== el) {
    const hostStyle = getComputedStyle(el);
    if (hostStyle.display === 'none' || hostStyle.visibility === 'hidden') return false;
  }
  return true;
}

function actionsIn(root: HTMLElement): HTMLElement[] {
  const seen = new Set<HTMLElement>();
  const actions: HTMLElement[] = [];
  for (const node of root.querySelectorAll<HTMLElement>(ACTION)) {
    const control = actionControl(node);
    if (seen.has(control) || !visible(node)) continue;
    seen.add(control);
    actions.push(control);
  }
  return actions;
}

function editorRoot(from: HTMLElement, scope: HTMLElement): HTMLElement | null {
  const marked = from.closest<HTMLElement>('[data-editing], form');
  if (marked && scope.contains(marked)) return marked;
  let node: HTMLElement | null = from;
  while (node && node !== scope) {
    const buttons = actionsIn(node);
    if (buttons.some(isCancelControl) && buttons.some(isCommitControl)) return node;
    node = node.parentElement;
  }
  return null;
}

function pickCommit(buttons: HTMLElement[]): HTMLElement | null {
  const commits = buttons.filter(isCommitControl);
  return commits.find(el => el instanceof HTMLButtonElement && el.type === 'submit')
    ?? commits.find(el => el.getAttribute('type') === 'submit')
    ?? commits.find(el => el.classList.contains('btn-primary') || el.className.includes('primary'))
    ?? commits[0]
    ?? null;
}

function controlDisabled(control: HTMLElement): boolean {
  return (control instanceof HTMLButtonElement && control.disabled)
    || control.getAttribute('aria-disabled') === 'true'
    || control.getAttribute('disabled') !== null
    || control.getAttribute('aria-busy') === 'true';
}

export function readEditingChrome(root: HTMLElement): EditingChrome | null {
  if (!root.isConnected || !visible(root)) return null;
  const buttons = actionsIn(root);
  const cancel = buttons.find(isCancelControl) ?? null;
  const commit = pickCommit(buttons);
  if (!cancel || !commit) return null;
  return {
    root,
    cancel,
    commit,
    extras: buttons.filter(isCommitControl).filter(control => control !== commit).map(control => ({
      control,
      label: controlLabel(control) || 'Save',
      disabled: controlDisabled(control),
    })),
    cancelLabel: controlLabel(cancel) || 'Cancel',
    commitLabel: controlLabel(commit) || 'Save',
    commitDisabled: controlDisabled(commit),
  };
}

/** Every Cancel and commit control the phone dock replaces, including Save draft. */
export function editingDockControls(root: HTMLElement): HTMLElement[] {
  return actionsIn(root).filter(control => isCancelControl(control) || isCommitControl(control));
}

export function editorFromFocus(scope: HTMLElement, active: Element | null): HTMLElement | null {
  if (!(active instanceof HTMLElement) || !scope.contains(active)) return null;
  if (!active.matches(FIELD) && !active.closest(FIELD)) return null;
  // Dialogs keep Cancel adjacent. The phone dock owns page forms only.
  if (active.closest('[role="dialog"], ui-dialog')) return null;
  return editorRoot(active, scope);
}

export function bindEditingChrome(
  scope: HTMLElement,
  onChange: (chrome: EditingChrome | null) => void,
): () => void {
  let root: HTMLElement | null = null;
  const publish = () => onChange(root ? readEditingChrome(root) : null);
  const consider = (node: Element | null) => {
    const next = editorFromFocus(scope, node);
    if (next) root = next;
    else if (root && (!root.isConnected || !scope.contains(root))) root = null;
    publish();
  };
  const syncFocused = () => consider(document.activeElement);
  const onFocusIn = (event: FocusEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target && target !== scope && !scope.contains(target)) return;
    consider(target);
  };
  const observer = new MutationObserver(() => {
    if (root && (!root.isConnected || !scope.contains(root))) root = null;
    // Forms often focus a field in the same turn they mount ui-button actions.
    syncFocused();
  });
  // Capture on the document so a replaced workspace node cannot drop the listener.
  document.addEventListener('focusin', onFocusIn, true);
  observer.observe(scope, { childList: true, subtree: true, characterData: true, attributes: true });
  syncFocused();
  return () => {
    document.removeEventListener('focusin', onFocusIn, true);
    observer.disconnect();
    root = null;
  };
}

export function activateEditingControl(control: HTMLElement): void {
  const target = actionControl(control);
  if (target instanceof HTMLButtonElement && target.disabled) return;
  if (target.getAttribute('aria-disabled') === 'true' || target.getAttribute('aria-busy') === 'true') return;
  target.click();
}
