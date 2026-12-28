import {
  cutOpenOverlays,
  overlayExitMs,
  overlayTravelPx,
  playTranslateY,
  readTranslateY,
  readVaultOverlayMark,
  registerOverlayCut,
  vaultLockRequiresCut,
} from './overlay-motion';

describe('overlay motion', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-motion');
    localStorage.removeItem('finance-vault-lock');
    localStorage.removeItem('finance-vault-present');
    localStorage.removeItem('finance-dek');
  });

  it('reads a zero exit duration when motion is reduced', () => {
    document.documentElement.setAttribute('data-motion', 'reduce');
    expect(overlayExitMs()).toBe(0);
  });

  it('reads a zero exit duration when the user prefers reduced motion', () => {
    const view = document.defaultView!;
    spyOn(view, 'matchMedia').and.callFake((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener() { /* unused */ },
      removeListener() { /* unused */ },
      addEventListener() { /* unused */ },
      removeEventListener() { /* unused */ },
      dispatchEvent() { return false; },
    }) as MediaQueryList);
    expect(overlayExitMs()).toBe(0);
  });

  it('travels sheets farther than dialogs and keeps labels on the Y axis', () => {
    expect(overlayTravelPx('dialog')).toBe(8);
    expect(overlayTravelPx('sheet')).toBe(24);
    expect(overlayTravelPx('menu')).toBe(-4);
    expect(overlayTravelPx('menu', true)).toBe(4);
  });

  it('interrupts from the current transform instead of restarting at rest', () => {
    const node = document.createElement('div');
    document.body.append(node);
    node.style.transform = 'translateY(5px)';
    expect(readTranslateY(node)).toBeCloseTo(5, 1);
    playTranslateY(node, 8, 0, 'linear');
    expect(node.style.transform).toBe('translateY(8px)');
    node.remove();
  });

  it('cuts registered overlays together and treats a new lock signal as a cut', () => {
    const cuts: string[] = [];
    const release = registerOverlayCut(() => cuts.push('dialog'));
    const opened = readVaultOverlayMark();
    localStorage.setItem('finance-vault-lock', '1');
    expect(vaultLockRequiresCut(opened)).toBeTrue();
    cutOpenOverlays();
    expect(cuts).toEqual(['dialog']);
    release();
    cutOpenOverlays();
    expect(cuts).toEqual(['dialog']);
  });
});
