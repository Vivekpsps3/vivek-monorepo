import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { HomeComponent } from './home.component';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [provideRouter([])],
    })
    .compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('opens with the public name, contact, Signal House, and selected work', () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('Vivek Panchagnula');
    expect(root.querySelector('.home-intro__title')).toBeTruthy();
    expect(root.querySelector('.home-intro__summary')?.textContent).toBe('Software, infrastructure, and AI.');
    expect(root.querySelector('.soundings-cut svg')).toBeTruthy();
    expect(root.querySelector('.soundings-cut rect')).toBeTruthy();
    expect(root.querySelector('[aria-label="Contact and site links"]')).toBeTruthy();
    const copy = root.querySelector('.home-opening__copy');
    const house = root.querySelector('app-signal-house');
    expect(copy && house && (copy.compareDocumentPosition(house) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy();
    expect(root.textContent).toContain('The Signal House');
    expect(root.textContent).toContain('Fictional cutaway');
    expect(root.querySelector('#home-work-title')?.textContent).toContain('Selected work');
    expect(root.textContent).toContain('Multi-region operations infrastructure');
  });
});
