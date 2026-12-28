import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { WorkComponent } from './work.component';

describe('WorkComponent', () => {
  let fixture: ComponentFixture<WorkComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [WorkComponent],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(WorkComponent);
    fixture.detectChanges();
  });

  it('preserves project anchors and published work facts', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('#multi-region')).toBeTruthy();
    expect(root.querySelector('#alerting')).toBeTruthy();
    expect(root.querySelector('#ai-tools')).toBeTruthy();
    expect(root.querySelector('#ai-operations')).toBeTruthy();
    expect(root.querySelector('#exxonmobil')).toBeTruthy();
    expect(root.textContent).toContain('under 10 minutes');
    expect(root.textContent).toContain('Dancing Purdue Pete');
    expect(root.textContent).toContain('Thinkerbot');
    expect(root.textContent).toContain('Constraint');
    expect(root.textContent).toContain('Intervention');
    expect(root.textContent).toContain('Evidence');
    expect(root.textContent).toContain('Remaining tradeoff');
    expect(root.querySelector('.work-board')).toBeTruthy();
    expect(root.querySelector('#projects-title')?.textContent).toContain('Selected projects');
    expect(root.querySelector('.soundings-cut svg')).toBeTruthy();
    expect(root.querySelector('.soundings-cut rect')).toBeTruthy();
    expect(root.querySelector('a[href="/home"], a[routerLink="/home"]')).toBeTruthy();
  });
});
