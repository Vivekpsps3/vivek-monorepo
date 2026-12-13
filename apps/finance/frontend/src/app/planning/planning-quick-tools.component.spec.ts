import { Component } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlanningToolId } from '../models/planning.model';
import { PlanningQuickToolsComponent } from './planning-quick-tools.component';
import { clearPlanningDrafts, readDebtDraft, writeDebtDraft, writeRetirementDraft } from './planning-session';

@Component({
  standalone: true,
  imports: [PlanningQuickToolsComponent],
  template: `
    <section [hidden]="activeTool === 'simulation'">
      <app-planning-quick-tools [activeTool]="activeTool" />
    </section>
  `,
})
class QuickToolsHostComponent {
  activeTool: PlanningToolId = 'savings-goal';
}

describe('PlanningQuickToolsComponent state', () => {
  let fixture: ComponentFixture<QuickToolsHostComponent>;

  afterEach(() => clearPlanningDrafts());

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QuickToolsHostComponent],
      providers: [provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(QuickToolsHostComponent);
    fixture.detectChanges();
  });

  it('keeps calculator drafts while their presentation is hidden for a simulation run', () => {
    const child = () => fixture.debugElement.query(By.directive(PlanningQuickToolsComponent))
      .componentInstance as PlanningQuickToolsComponent;
    const original = child();
    original.goal.name = 'First home';
    original.goal.currentSaved = 18_500;
    fixture.detectChanges();

    fixture.componentInstance.activeTool = 'simulation';
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('section').hidden).toBeTrue();
    expect(child()).toBe(original);

    fixture.componentInstance.activeTool = 'savings-goal';
    fixture.detectChanges();
    expect(child().goal.name).toBe('First home');
    expect(child().goal.currentSaved).toBe(18_500);
  });

  it('replaces the entire payoff with a single prompt when a balance or payment stops working', async () => {
    fixture.componentInstance.activeTool = 'debt-payoff';
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const balance = root.querySelector<HTMLInputElement>('input[name="balance"]')!;
    const updateBalance = (value: string) => {
      balance.value = value;
      balance.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    const results = () => root.querySelector('[aria-label="Debt payoff estimate"]');
    expect(balance.value).toBe('0');
    expect(root.textContent).toContain('Enter a balance above $0');
    expect(root.textContent).not.toContain('500');
    expect(results()).toBeNull();
    updateBalance('400');
    expect(results()?.textContent).toContain('1 month');
    expect(results()?.textContent).not.toContain('1 months');
    updateBalance('100000');
    expect(results()).toBeNull();
    expect(root.textContent).toContain('above the monthly interest');
    updateBalance('1000');
    expect(results()?.textContent).toContain('3 months');
    updateBalance('0');
    expect(results()).toBeNull();
    expect(root.querySelectorAll('[role="status"]').length).toBe(1);
    expect(root.textContent).toContain('Enter a balance above $0');
  });

  it('uses the latest saved balance on reload and clears the estimate when the liability reaches zero', () => {
    writeDebtDraft({ name: 'Card', balance: 400, apr: 0, minimumPayment: 500, extraPayment: 0, liabilityId: 7 });
    const tool = TestBed.createComponent(PlanningQuickToolsComponent);
    const setBalance = (amount: number) => {
      tool.componentRef.setInput('inputs', {
        liability_sources: [{ id: 7, name: 'Card', balance_owed: amount, as_of_date: '2026-10-01' }],
      });
      tool.detectChanges();
    };
    tool.componentRef.setInput('activeTool', 'debt-payoff');
    setBalance(1000);
    expect(tool.nativeElement.textContent).toContain('2 months');
    setBalance(0);
    expect(tool.nativeElement.textContent).toContain('This liability has no balance to pay off.');
    expect(tool.nativeElement.textContent).not.toContain('Payoff timeline');
  });

  it('does not turn a missing saved liability into a manual payoff on reload', () => {
    writeDebtDraft({ name: 'Old card', balance: 400, apr: 0, minimumPayment: 500, extraPayment: 0, liabilityId: 7 });
    const tool = TestBed.createComponent(PlanningQuickToolsComponent);
    tool.componentRef.setInput('activeTool', 'debt-payoff');
    tool.componentRef.setInput('inputs', { liability_sources: [] });
    tool.detectChanges();
    expect(tool.nativeElement.textContent).toContain('no longer available');
    expect(tool.nativeElement.textContent).not.toContain('Payoff timeline');
    expect(readDebtDraft()).toEqual(jasmine.objectContaining({ balance: 0, liabilityId: null }));
  });

  it('restores a retirement draft from this session', () => {
    clearPlanningDrafts();
    writeRetirementDraft({ withdrawalRate: 0.04, extraAnnualExpenses: 2400, includeRecurringExpenses: false });
    fixture = TestBed.createComponent(QuickToolsHostComponent);
    fixture.detectChanges();
    const child = fixture.debugElement.query(By.directive(PlanningQuickToolsComponent))
      .componentInstance as PlanningQuickToolsComponent;
    expect(child.fire.extraAnnualExpenses).toBe(2400);
    expect(child.fire.includeRecurringExpenses).toBeFalse();
  });
});
