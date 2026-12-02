import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ClubService } from '../../services/club.service';
import { CardComponent } from './card.component';

describe('CardComponent club modal carousel', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CardComponent],
      providers: [
        { provide: ClubService, useValue: { getClubs: () => of([]) } },
      ],
    }).compileComponents();
  });

  it('cycles through the currently filtered clubs without closing the modal', () => {
    const fixture = TestBed.createComponent(CardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.clubs = [
      {
        club_name: 'Arsenal FC',
        city_country: 'London, England',
        club_logo: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',
      },
      {
        club_name: 'Liverpool FC',
        city_country: 'Liverpool, England',
        club_logo: 'data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=',
      },
      { club_name: 'Real Madrid', city_country: 'Madrid, Spain', club_logo: 'madrid.png' },
    ];
    component.selectedCountries = ['England'];

    component.openModal(0);
    fixture.detectChanges();
    expect(component.selectedClub.club_name).toBe('Arsenal FC');
    expect(component.modalCarouselPosition).toBe('1 / 2');
    expect(fixture.nativeElement.querySelectorAll('.club-carousel-item').length).toBe(2);
    expect(
      fixture.nativeElement.querySelector('.club-carousel-item.active .club-carousel-expanded-location').textContent
    ).toContain('London, England');
    expect(
      fixture.nativeElement.querySelector('.club-carousel-item.active .club-carousel-expanded-location .fi')
        .classList.contains('fi-gb-eng')
    ).toBeTrue();

    const nextButton: HTMLButtonElement = fixture.nativeElement.querySelector(
      '#clubModal .club-carousel-nav[aria-label="Next club"]'
    );
    nextButton.click();
    fixture.detectChanges();
    expect(component.selectedClub.club_name).toBe('Liverpool FC');
    expect(
      fixture.nativeElement.querySelector(
        '#clubModal .club-carousel-item.active .club-carousel-name'
      ).textContent.trim()
    ).toBe('Liverpool FC');

    nextButton.click();
    fixture.detectChanges();
    expect(component.selectedClub.club_name).toBe('Arsenal FC');
    expect(component.modalCarouselItems.length).toBe(2);
    expect(fixture.nativeElement.querySelector('#clubModal')).not.toBeNull();

    const otherClubButton: HTMLButtonElement = fixture.nativeElement.querySelector(
      '#clubModal .club-carousel-item:not(.active)'
    );
    otherClubButton.click();
    fixture.detectChanges();
    expect(component.selectedClub.club_name).toBe('Liverpool FC');
  });

  it('navigates with the mouse wheel and keeps club actions inside the modal', () => {
    const fixture = TestBed.createComponent(CardComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    component.clubs = [
      { club_name: 'Arsenal FC', city_country: 'London, England', club_logo: 'arsenal.png', wiki_url: '#' },
      { club_name: 'Liverpool FC', city_country: 'Liverpool, England', club_logo: 'liverpool.png', wiki_url: '#' },
    ];

    component.openModal(0);
    fixture.detectChanges();

    const selector: HTMLElement = fixture.nativeElement.querySelector('.club-carousel-track');
    const wheelEvent = new WheelEvent('wheel', { deltaY: 100, cancelable: true });
    selector.dispatchEvent(wheelEvent);
    fixture.detectChanges();

    expect(wheelEvent.defaultPrevented).toBeTrue();
    expect(component.selectedClub.club_name).toBe('Liverpool FC');
    expect(fixture.nativeElement.querySelectorAll('#clubModal .club-action').length).toBe(5);
    expect(fixture.nativeElement.querySelector('#clubModal .logo-dl-btn')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('#clubModal .club-share')).not.toBeNull();
  });
});
