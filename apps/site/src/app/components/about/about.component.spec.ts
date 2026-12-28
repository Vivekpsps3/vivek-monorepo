import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AboutComponent } from './about.component';

describe('AboutComponent', () => {
  let component: AboutComponent;
  let fixture: ComponentFixture<AboutComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AboutComponent]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AboutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('keeps the published chronology, education, and contact', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('SpaceX');
    expect(text).toContain('ExxonMobil');
    expect(text).toContain('Purdue University');
    expect(text).toContain('Tesla');
    expect(text).toContain('M.S. Electrical and Computer Engineering');
    expect(text).toContain('Interests');
    expect(fixture.nativeElement.querySelector('a[href="mailto:vivek.panchagnula@gmail.com"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('#about-contact-title')?.textContent).toContain('Contact');
    expect(fixture.nativeElement.querySelector('.page-intro__title--name')?.textContent).toContain('Vivek Panchagnula');
    expect(fixture.nativeElement.querySelector('.soundings-cut svg')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.soundings-cut rect')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[aria-label="Contact and site links"]')).toBeTruthy();
  });
});
