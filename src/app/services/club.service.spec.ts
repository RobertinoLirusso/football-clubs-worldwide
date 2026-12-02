import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { ClubService } from './club.service';

describe('ClubService', () => {
  let service: ClubService;
  let httpTestingController: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ClubService]
    });

    service = TestBed.inject(ClubService);
    httpTestingController = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTestingController.verify();
  });

  it('shares and caches a successful clubs response', () => {
    const clubs = [{ club_name: 'Example FC' }];
    let firstResult: any[] | undefined;
    let secondResult: any[] | undefined;

    service.getClubs().subscribe(data => firstResult = data);
    service.getClubs().subscribe(data => secondResult = data);

    const request = httpTestingController.expectOne('/assets/json/clubs.json');
    request.flush(clubs);

    service.getClubs().subscribe(data => secondResult = data);

    expect(firstResult).toEqual(clubs);
    expect(secondResult).toEqual(clubs);
    httpTestingController.expectNone('/assets/json/clubs.json');
  });

  it('retries a transient network failure before returning the response', fakeAsync(() => {
    let result: any[] | undefined;
    service.getNationalTeams().subscribe(data => result = data);

    httpTestingController.expectOne('/assets/json/national_teams.json')
      .error(new ProgressEvent('error'));

    tick(1000);
    const retryRequest = httpTestingController.expectOne('/assets/json/national_teams.json');
    const teams = [{ club_name: 'Example Country' }];
    retryRequest.flush(teams);

    expect(result).toEqual(teams);
  }));
});
