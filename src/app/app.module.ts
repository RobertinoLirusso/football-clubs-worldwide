import { NgModule } from '@angular/core';
import { BrowserModule, provideClientHydration } from '@angular/platform-browser';

import { AppRoutingModule } from './app-routing.module';
import { AppComponent } from './app.component';
import { HomeComponent } from './pages/home/home.component';
import { NotfoundComponent } from './pages/notfound/notfound.component';
import { HttpClientModule, provideHttpClient, withFetch } from '@angular/common/http';
import { CardComponent } from './components/card/card.component';
import { HeaderComponent } from './components/header/header.component';
import { FooterComponent } from './components/footer/footer.component';
import { FormsModule } from '@angular/forms';
import { GuessClubComponent } from './pages/guess-club/guess-club.component';
import { NgxImageZoomModule } from 'ngx-image-zoom';
import { NationalTeamsComponent } from './pages/national-teams/national-teams.component';
import { MapComponent } from './pages/map/map.component';
import { ClubSearchComponent } from './pages/club-search/club-search.component';
import { HangmanComponent } from './pages/hangman/hangman.component';
import { PairsComponent } from './pages/pairs/pairs.component';
import { GuessCountryComponent } from './pages/guess-country/guess-country.component';
import { LogoShuffleComponent } from './pages/logo-shuffle/logo-shuffle.component';
import { WorldCupComponent } from './pages/world-cup/world-cup.component';
import { GoalsForPipe } from './pipes/goals-for.pipe';
import { ChampionsLeagueComponent } from './pages/champions-league/champions-league.component';
import { EuropaLeagueComponent } from './pages/europa-league/europa-league.component';
import { NgTemplateOutlet } from '@angular/common';
import { ClubComparisonComponent } from './components/card/club-comparison.component';

@NgModule({
  declarations: [
    AppComponent,
    HomeComponent,
    NotfoundComponent,
    HeaderComponent,
    FooterComponent,
    GuessClubComponent,
    NationalTeamsComponent,
    MapComponent,
    ClubSearchComponent,
    HangmanComponent,
    PairsComponent,
    GuessCountryComponent,
    LogoShuffleComponent,
    WorldCupComponent,
    GoalsForPipe,
    ChampionsLeagueComponent,
    EuropaLeagueComponent,
  ],
  imports: [
    BrowserModule,
    AppRoutingModule,
    HttpClientModule,
    FormsModule,
    NgxImageZoomModule,
    CardComponent,
    ClubComparisonComponent,
    NgTemplateOutlet
  ],
  providers: [
    provideClientHydration(),
    provideHttpClient(withFetch())
  ],
  bootstrap: [AppComponent]
})
export class AppModule { }
