import { TestBed } from '@angular/core/testing';
import { YearGridComponent } from './year-grid.component';

describe('Year grid', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [YearGridComponent] });
  });

  function render(inputs: Record<string, unknown> = {}) {
    const fixture = TestBed.createComponent(YearGridComponent);
    fixture.componentRef.setInput('year', 2026);
    fixture.componentRef.setInput('today', '2026-08-15');
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
    return { fixture, el: fixture.nativeElement as HTMLElement };
  }

  function press(el: HTMLElement, date: string, key: string): void {
    const cell = el.querySelector<HTMLElement>(`[data-date="${date}"]`);
    expect(cell).not.toBeNull();
    cell!.focus();
    cell!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  it('keeps the phone year overview, then opens the selected month', () => {
    const { el } = render({ phone: true, today: '2026-12-25' });
    expect(el.querySelector('[role="grid"]')).not.toBeNull();
    expect(el.querySelectorAll('[data-date]').length).toBe(365);
    const select = el.querySelector('select')!;
    expect(select.value).toBe('12');
    expect(select.selectedOptions[0]?.textContent).toContain('December');
    expect(el.querySelector('.month-days')).not.toBeNull();
    expect(el.querySelectorAll('.month-weekdays span').length).toBe(7);
    expect(getComputedStyle(el.querySelector('.month-days')!).gridTemplateColumns.split(' ').length).toBe(7);
    const days = [...el.querySelectorAll<HTMLButtonElement>('[data-month-date]')];
    expect(days.length).toBe(31);
    expect(days[0]?.getAttribute('data-month-date')).toBe('2026-12-01');
    expect(days.at(-1)?.getAttribute('data-month-date')).toBe('2026-12-31');
    for (const day of days) {
      const box = day.getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(44);
      expect(box.height).toBeGreaterThanOrEqual(44);
    }
    expect(el.querySelector('[data-month-date="2026-12-25"] .soundings-cut')).not.toBeNull();
    expect(el.querySelectorAll('.soundings-cut').length).toBe(1);
    expect(el.querySelector('[aria-pressed="true"]')).toBeNull();
  });

  it('opens the selected day’s month on phone and keeps one cut on that date', () => {
    const { el, fixture } = render({ year: 2026, phone: true, today: '2026-12-25', selected: '2026-08-15' });
    const select = el.querySelector('select')!;
    select.value = '8';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(select.value).toBe('8');
    expect(el.querySelectorAll('[data-month-date]').length).toBe(31);
    expect(el.querySelector('[aria-pressed="true"]')?.getAttribute('data-month-date')).toBe('2026-08-15');
    expect(el.querySelector('[data-month-date="2026-08-15"] .soundings-cut')).not.toBeNull();
    expect(el.querySelector('[data-month-date="2026-12-25"] .soundings-cut')).toBeNull();
    expect(el.querySelectorAll('.soundings-cut').length).toBe(1);
    expect(el.querySelector('[aria-selected="true"]')?.getAttribute('data-date')).toBe('2026-08-15');
  });

  it('uses the same dates and one selection for a month and the overview', () => {
    const { el, fixture } = render({ year: 2024, phone: true, selected: '2024-02-28' });
    const opener = el.querySelector('select')!;
    opener.value = '2';
    opener.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-month-date]').length).toBe(29);
    const select = el.querySelector('select')!;
    expect(select.value).toBe('2');
    expect(select.selectedOptions[0]?.textContent).toContain('February');
    select.value = '2';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(el.querySelectorAll('[data-month-date]').length).toBe(29);
    expect(el.querySelectorAll('.month-weekdays span').length).toBe(7);
    expect(getComputedStyle(el.querySelector('.month-days')!).gridTemplateColumns.split(' ').length).toBe(7);
    expect(el.querySelector('[aria-pressed="true"]')?.getAttribute('data-month-date')).toBe('2024-02-28');
    expect(el.querySelector('[aria-selected="true"]')?.getAttribute('data-date')).toBe('2024-02-28');
    expect(el.querySelector('[data-month-date="2024-02-28"] .soundings-cut')).not.toBeNull();
    const picked = jasmine.createSpy('picked');
    fixture.componentInstance.picked.subscribe(picked);
    el.querySelector<HTMLButtonElement>('[data-month-date="2024-02-29"]')!.click();
    fixture.detectChanges();
    expect(picked).toHaveBeenCalledOnceWith('2024-02-29');
    expect(el.querySelectorAll('[data-month-date]').length).toBe(29);
    expect(select.value).toBe('2');
  });

  it('includes leap day 2024-02-29 and omits 2100-02-29', () => {
    const leap = render({ year: 2024, today: '2024-01-31' });
    expect(leap.el.querySelectorAll('[role="gridcell"]').length).toBe(366);
    expect(leap.el.querySelector('[data-date="2024-02-29"]')?.tagName).toBe('BUTTON');
    press(leap.el, '2024-01-31', 'ArrowDown');
    leap.fixture.detectChanges();
    expect(document.activeElement).toBe(leap.el.querySelector('[data-date="2024-02-29"]'));

    const common = render({ year: 2100, today: '2100-01-31' });
    expect(common.el.querySelector('[data-date="2100-02-29"]')).toBeNull();
    const missing = common.el.querySelector('[data-month="2"][data-day="29"]');
    expect(missing?.tagName).toBe('DIV');
    expect(missing?.classList.contains('none')).toBeTrue();
    expect(common.el.querySelectorAll('button.none').length).toBe(0);
    press(common.el, '2100-01-31', 'ArrowDown');
    common.fixture.detectChanges();
    expect(document.activeElement).toBe(common.el.querySelector('[data-date="2100-02-28"]'));
  });

  it('keeps December 31 and cuts impossible month ends', () => {
    const { el } = render({ year: 2026, today: '2026-08-15' });
    expect(el.querySelector('[data-date="2026-12-31"]')?.tagName).toBe('BUTTON');
    expect(el.querySelector('[data-month="2"][data-day="30"]')?.classList.contains('none')).toBeTrue();
    expect(el.querySelector('[data-month="4"][data-day="31"]')?.classList.contains('none')).toBeTrue();
    expect(el.querySelector('[data-month="12"][data-day="31"]')?.classList.contains('none')).toBeFalse();
    expect(el.querySelector('[role="grid"]')?.getAttribute('aria-rowcount')).toBe('12');
    expect(el.querySelector('[role="grid"]')?.getAttribute('aria-colcount')).toBe('31');
  });

});
