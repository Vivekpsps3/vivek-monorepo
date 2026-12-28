import { bindEditingChrome, editingDockControls, editorFromFocus, readEditingChrome } from './editing-chrome';

describe('Editing chrome', () => {
  let scope: HTMLElement;

  beforeEach(() => {
    scope = document.createElement('div');
    scope.innerHTML = `
      <form>
        <input aria-label="Vehicle name" value="Kept draft">
        <div class="actions">
          <button type="button">Cancel</button>
          <button type="submit">Save vehicle</button>
        </div>
      </form>`;
    document.body.append(scope);
  });

  afterEach(() => scope.remove());

  it('reads Cancel and the submit verb from the focused form', () => {
    const input = scope.querySelector('input')!;
    input.focus();
    const root = editorFromFocus(scope, input);
    expect(root).toBe(scope.querySelector('form'));
    const chrome = readEditingChrome(root!);
    expect(chrome?.cancelLabel).toBe('Cancel');
    expect(chrome?.commitLabel).toBe('Save vehicle');
    expect(input.value).toBe('Kept draft');
  });

  it('prefers the submit verb when a form also has Save draft', () => {
    scope.innerHTML = `
      <form>
        <input aria-label="Destination">
        <button type="submit">Save trip</button>
        <button type="button">Save draft</button>
        <a href="/travel">Cancel</a>
      </form>`;
    const chrome = readEditingChrome(scope.querySelector('form')!);
    expect(chrome?.commitLabel).toBe('Save trip');
    expect(chrome?.cancelLabel).toBe('Cancel');
    expect(chrome?.extras.map(extra => extra.label)).toEqual(['Save draft']);
  });

  it('leaves Add set on the form when the dock owns Save draft and Cancel', () => {
    scope.innerHTML = `
      <form>
        <input aria-label="Reps">
        <button type="button">Add set</button>
        <button type="button">Add exercise</button>
        <button type="submit">Save draft</button>
        <button type="button">Cancel</button>
      </form>`;
    const labels = editingDockControls(scope.querySelector('form')!).map(node => (node.textContent || '').trim());
    expect(labels).toEqual(['Save draft', 'Cancel']);
  });

  it('lists Save draft with the other dock-owned form actions', () => {
    scope.innerHTML = `
      <form>
        <input aria-label="Destination">
        <button type="submit">Save trip</button>
        <button type="button">Save draft</button>
        <a href="/travel">Cancel</a>
      </form>`;
    const labels = editingDockControls(scope.querySelector('form')!).map(node => (node.textContent || '').trim());
    expect(labels).toEqual(['Save trip', 'Save draft', 'Cancel']);
  });

  it('publishes chrome after focus and keeps the typed draft', () => {
    const seen: Array<string | null> = [];
    const stop = bindEditingChrome(scope, chrome => seen.push(chrome?.commitLabel ?? null));
    const input = scope.querySelector('input')!;
    input.focus();
    input.value = 'Still here';
    expect(seen.at(-1)).toBe('Save vehicle');
    expect(input.value).toBe('Still here');
    stop();
  });

  it('still publishes after the original workspace node listener would have been lost', () => {
    const seen: Array<string | null> = [];
    const stop = bindEditingChrome(scope, chrome => seen.push(chrome?.commitLabel ?? null));
    const replacement = scope.cloneNode(true) as HTMLElement;
    scope.replaceWith(replacement);
    const input = replacement.querySelector('input')!;
    input.focus();
    expect(seen.at(-1)).not.toBe('Save vehicle');
    stop();
    const rebound: Array<string | null> = [];
    const stopRebound = bindEditingChrome(replacement, chrome => rebound.push(chrome?.commitLabel ?? null));
    input.focus();
    expect(rebound.at(-1)).toBe('Save vehicle');
    stopRebound();
    replacement.remove();
  });

  it('reads Cancel and Save from ui-button hosts that render inner buttons', () => {
    scope.innerHTML = `
      <form>
        <input id="garage-reading-value" aria-label="Odometer">
        <div class="garage-actions garage-actions--commit">
          <ui-button variant="secondary" type="button">
            <button class="ui-btn ui-btn--secondary" type="button">Cancel</button>
          </ui-button>
          <ui-button variant="primary" type="submit">
            <button class="ui-btn ui-btn--primary" type="submit">Save reading</button>
          </ui-button>
        </div>
      </form>`;
    const input = scope.querySelector('input')!;
    input.focus();
    const root = editorFromFocus(scope, input);
    expect(root).toBe(scope.querySelector('form'));
    const chrome = readEditingChrome(root!);
    expect(chrome?.cancelLabel).toBe('Cancel');
    expect(chrome?.commitLabel).toBe('Save reading');
    expect(chrome?.commit.tagName).toBe('BUTTON');
    expect(chrome?.cancel.tagName).toBe('BUTTON');
  });

  it('publishes ui-button chrome when actions mount after the field is already focused', async () => {
    scope.innerHTML = `<form><input aria-label="Odometer"></form>`;
    const seen: Array<string | null> = [];
    const stop = bindEditingChrome(scope, chrome => seen.push(chrome?.commitLabel ?? null));
    const input = scope.querySelector('input')!;
    input.focus();
    expect(seen.at(-1)).toBeNull();
    const actions = document.createElement('div');
    actions.className = 'garage-actions garage-actions--commit';
    actions.innerHTML = `
      <ui-button type="button"><button type="button">Cancel</button></ui-button>
      <ui-button type="submit"><button type="submit">Save reading</button></ui-button>`;
    scope.querySelector('form')!.append(actions);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(seen.at(-1)).toBe('Save reading');
    expect(input.isConnected).toBeTrue();
    stop();
  });

  it('leaves dialog Cancel and Save on the dialog', () => {
    scope.innerHTML = `
      <div role="dialog">
        <form>
          <input aria-label="Asset name">
          <button type="button">Cancel</button>
          <button type="submit">Save asset</button>
        </form>
      </div>`;
    const input = scope.querySelector('input')!;
    input.focus();
    expect(editorFromFocus(scope, input)).toBeNull();
  });

  it('keeps ui-button chrome after the dock conceals the form actions', () => {
    scope.innerHTML = `
      <form>
        <input aria-label="Odometer">
        <ui-button type="button"><button type="button">Cancel</button></ui-button>
        <ui-button type="submit"><button type="submit">Save reading</button></ui-button>
      </form>`;
    const seen: Array<string | null> = [];
    let concealed = false;
    const stop = bindEditingChrome(scope, chrome => {
      seen.push(chrome?.commitLabel ?? null);
      if (!chrome || concealed) return;
      concealed = true;
      chrome.cancel.setAttribute('aria-hidden', 'true');
      chrome.commit.setAttribute('aria-hidden', 'true');
      chrome.cancel.tabIndex = -1;
      chrome.commit.tabIndex = -1;
    });
    scope.querySelector('input')!.focus();
    expect(seen.at(-1)).toBe('Save reading');
    expect(readEditingChrome(scope.querySelector('form')!)?.commitLabel).toBe('Save reading');
    stop();
  });
});
