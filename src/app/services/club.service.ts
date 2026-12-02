import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, retry, shareReplay, throwError, timer } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ClubService {

  private readonly clubsUrl = '/assets/json/clubs.json';
  private readonly nationalTeamsUrl = '/assets/json/national_teams.json';
  private clubs$?: Observable<any[]>;
  private nationalTeams$?: Observable<any[]>;

  constructor(private http: HttpClient) { }

  getClubs(): Observable<any[]> {
    if (!this.clubs$) {
      this.clubs$ = this.loadJson(this.clubsUrl);
    }
    return this.clubs$;
  }

  getNationalTeams(): Observable<any[]> {
    if (!this.nationalTeams$) {
      this.nationalTeams$ = this.loadJson(this.nationalTeamsUrl);
    }
    return this.nationalTeams$;
  }

  private loadJson(url: string): Observable<any[]> {
    return this.http.get<any[]>(url).pipe(
      retry({
        count: 2,
        delay: (error: HttpErrorResponse, retryCount) =>
          error.status === 0 || error.status >= 500
            ? timer(retryCount * 1000)
            : throwError(() => error)
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );
  }
}