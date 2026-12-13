import { FinancePricePrefsService } from './finance-price-prefs.service';

describe('FinancePricePrefsService', () => {
  let service: FinancePricePrefsService;
  const key = 'finance-auto-price-check:7';

  beforeEach(() => {
    localStorage.clear();
    service = new FinancePricePrefsService();
  });
  afterEach(() => localStorage.clear());

  it('preserves a known opt-out if storage reads fail and retries without writing', () => {
    localStorage.setItem(key, 'off');
    expect(service.autoCheck(7)).toBeFalse();
    const read = spyOn(Storage.prototype, 'getItem').and.throwError('blocked');
    const write = spyOn(Storage.prototype, 'setItem');
    expect(service.autoCheck(7)).toBeFalse();
    expect(service.problem(7)).toContain('Couldn’t read');
    read.and.callThrough();
    service.retry(7);
    expect(service.problem(7)).toBe('');
    expect(service.autoCheck(7)).toBeFalse();
    expect(write).not.toHaveBeenCalled();
  });

  it('honors a failed write over a stale value and saves only the choice on retry', () => {
    localStorage.setItem(key, 'on');
    const write = spyOn(Storage.prototype, 'setItem').and.throwError('quota');
    expect(service.setAutoCheck(7, false)).toBe('unsaved');
    expect(localStorage.getItem(key)).toBe('on');
    expect(service.autoCheck(7)).toBeFalse();
    expect(service.problem(7)).toContain('off in this tab');
    write.and.callThrough();
    service.retry(7);
    expect(service.problem(7)).toBe('');
    expect(localStorage.getItem(key)).toBe('off');
    expect(localStorage.length).toBe(1);
    expect(service.noticeSeen(7)).toBeFalse();
  });

  it('uses the latest choice for this owner when both reads and writes throw', () => {
    spyOn(Storage.prototype, 'getItem').and.throwError('blocked');
    spyOn(Storage.prototype, 'setItem').and.throwError('blocked');
    expect(service.autoCheck(7)).toBeTrue();
    expect(service.noticeSeen(7)).toBeFalse();
    expect(service.setAutoCheck(7, false)).toBe('unsaved');
    expect(() => service.markNoticeSeen(7)).not.toThrow();
    expect(service.autoCheck(7)).toBeFalse();
    expect(service.setAutoCheck(7, true)).toBe('unsaved');
    expect(service.problem(7)).toContain('on in this tab');
    expect(service.autoCheck(7)).toBeTrue();
  });
});
