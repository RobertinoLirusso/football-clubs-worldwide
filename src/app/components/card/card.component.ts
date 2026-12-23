import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, HostListener, ViewChild, ElementRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgxImageZoomModule } from 'ngx-image-zoom';
import { ClubService } from '../../services/club.service';
import { ComparisonService } from '../../services/comparison.service';
import { countryFlagCode } from '../../utils/country-flags';
import { ClubColorAnalysisService } from './club-color-analysis.service';
import { ClubLogoProcessingService } from './club-logo-processing.service';
import { ClubCarouselComponent } from './club-carousel.component';
import { ClubWallpaperComponent } from './club-wallpaper.component';
import { ClubRouletteComponent } from './club-roulette.component';
import { ClubComparisonComponent } from './club-comparison.component';
import {
  ComparableEntity,
  comparisonEntityKey,
  normalizeClubToComparable,
  normalizeNationalTeamToComparable,
} from './club-comparison.utils';

@Component({
  selector: 'app-card',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    NgxImageZoomModule,
    ClubCarouselComponent,
    ClubComparisonComponent,
    ClubWallpaperComponent,
    ClubRouletteComponent,
  ],
  templateUrl: './card.component.html',
  styleUrls: ['./card.component.css'],
})
export class CardComponent implements OnInit, OnDestroy {
  clubs: any[] = [];
  nationalTeams: any[] = [];
  comparisonCatalog: ComparableEntity[] = [];
  comparisonFavoriteKeys = new Set<string>();
  nationalTeamFavorites = new Set<string>();
  selectedClub: any = null;
  isClubComparisonOpen = false;
  comparisonInitialEditSlot: 0 | 1 | null = null;
  zoomedClub: any = null;
  showBackToTop: boolean = false;
  isFadingOut: boolean = false;
  isSuggestModalOpen: boolean = false;
  isRouletteOpen: boolean = false;

  hoveredClub: string | null = null;
  
  animatedClubsCount: number = 0;
  modalTab: 'countries' | 'cities' = 'countries';

  suggestions: any[] = [];
  suggestionsOpen = false;
  activeSuggestion = -1;
  private _exactClub: string | null = null;

  isDownloadingLogo = false;
logoDownloadMsg = '';
private logoMsgTimer: any;
private counterTimer: any;
private backToTopTimer: any;

  isCountryModalOpen: boolean = false;
  featuredCities = [
    { city: 'London', country: 'England' },
    { city: 'Paris', country: 'France' },
    { city: 'Buenos Aires', country: 'Argentina' },
    { city: 'Berlin', country: 'Germany' },
    { city: 'Madrid', country: 'Spain' },
    { city: 'Prague', country: 'Czech Republic' },
    { city: 'Istanbul', country: 'Turkey' },
    { city: 'Cairo', country: 'Egypt' },
    { city: 'Montevideo', country: 'Uruguay' },
    { city: 'New York', country: 'United States' },
    { city: 'Moscow', country: 'Russia' },
  ];
  countrySearch: string = '';
  countries: string[] = [];
  selectedImage: any = null;
  matches: any[] = [];
  loadingMatches = true;
  isMatchesModalOpen: boolean = false;

  loadedLogos = new Set<string>();
  failedLogos = new Set<string>();
  private modalClubPool: any[] = [];
  private clubNavigationAudioContext: AudioContext | null = null;

  // Añadir estas propiedades
filterResultCount: number | null = null;
visibleCities: { city: string; country: string }[] = [];
visibleCountries: string[] = [];

colorGroups = [
  { value: 'red',     label: 'Red',      hex: '#d62839' },
  { value: 'orange',  label: 'Orange',   hex: '#f28c28' },
  { value: 'yellow',  label: 'Yellow',   hex: '#f5d90a' },
  { value: 'green',   label: 'Green',    hex: '#2e9e4f' },
  { value: 'skyblue', label: 'Sky blue', hex: '#62b6e8' },
  { value: 'blue',    label: 'Blue',     hex: '#1f5fbf' },
  { value: 'purple',  label: 'Purple',   hex: '#7b3fa0' },
  { value: 'white',   label: 'White',    hex: '#ffffff' },
  { value: 'black',   label: 'Black',    hex: '#111111' },
];

clubColors: Record<string, string[]> = {};
colorMenuOpen = false;
isAnalyzingColors = false;
private failedColors = new Set<string>();
private _selectedColor = '';
private colorAnalysisId = 0;


get selectedColor(): string { return this._selectedColor; }
set selectedColor(v: string) {
  this._selectedColor = v;
  this.resetPaging();
  if (v) {
    this.analyzeColors();
  } else {
    this.cancelColorAnalysis();
  }
}

private cancelColorAnalysis(): void {
  this.colorAnalysisId++;
  this.isAnalyzingColors = false; // apaga el spinner al instante
}



private _showDefunctOnly = false;

get showDefunctOnly(): boolean { return this._showDefunctOnly; }
set showDefunctOnly(v: boolean) { this._showDefunctOnly = v; this.resetPaging(); }

  // ============================================================
  // VISTA: SCROLL (Load More) / PÁGINAS
  // ============================================================

  viewMode: 'scroll' | 'pages' = 'scroll';
  visibleClubs: number = 100;

  pageSize = 24;
  currentPage = 0;
  slideDir: 'next' | 'prev' | '' = '';
  private touchStartX = 0;
  private touchStartY = 0;
  private slideTimer: any;

  @ViewChild('gridTop') gridTop!: ElementRef<HTMLElement>;

  @HostListener('document:keydown.escape')
  onEscape(): void {
  if (this.isWallpaperModalOpen) { this.closeWallpaperModal(); return; }
  if (this.isRouletteOpen) { this.closeRoulette(); return; }
  if (this.selectedImage) { this.closeImageModal(); return; }
  if (this.isClubComparisonOpen) { this.isClubComparisonOpen = false; return; }
  if (this.selectedClub) { this.closeModal(); return; }
  if (this.isCountryModalOpen) this.closeCountryModal();
  if (this.colorMenuOpen) { this.closeColorMenu(); return; }
}

  // Filtros con setter: cualquier cambio vuelve a la primera página / primeros 100
  private _searchTerm = '';
  private _sortOption = 'default';
  private _selectedCountries: string[] = [];
  private _selectedCity: { city: string; country: string } | null = null;

  get searchTerm(): string { return this._searchTerm; }

  set searchTerm(v: string) {
  this._searchTerm = v;
  this._exactClub = null;
  this.resetPaging();
}

  get sortOption(): string { return this._sortOption; }
  set sortOption(v: string) { this._sortOption = v; this.resetPaging(); }

get selectedCountries(): string[] { return this._selectedCountries; }
set selectedCountries(v: string[]) { this._selectedCountries = v; this.resetPaging(); }

  get selectedCity(): { city: string; country: string } | null { return this._selectedCity; }
  set selectedCity(v: { city: string; country: string } | null) { this._selectedCity = v; this.resetPaging(); }

  // Drag & Drop
  draggedIndex: number | null = null;
  dragOverIndex: number | null = null;

  isWallpaperModalOpen: boolean = false;
  favorites = new Set<string>();
  private _showFavoritesOnly = false;

  highlightedClubs: string[] = [
    'Real Madrid',
    'Inter Milan',
    'Barcelona',
    'Chelsea',
    'Paris Saint-Germain',
    'Liverpool',
    'Tottenham Hotspur',
    'Manchester City',
    'Arsenal',
    'AC Milan',
    'Atlético Madrid',
    'Borussia Dortmund',
    'Bayern Munich',
    'Manchester United',
    'Juventus',
  ];

  private readonly worldChampions: Record<string, number[]> = {
    'uruguay': [1930, 1950],
    'italy': [1934, 1938, 1982, 2006],
    'germany': [1954, 1974, 1990, 2014],
    'west germany': [1954, 1974, 1990],
    'brasil': [1958, 1962, 1970, 1994, 2002],
    'england': [1966],
    'argentina': [1978, 1986, 2022],
    'france': [1998, 2018],
    'spain': [2010, 2026],
  };

  constructor(
    private clubService: ClubService,
    private comparisonService: ComparisonService,
    private colorAnalysisService: ClubColorAnalysisService,
    private logoProcessingService: ClubLogoProcessingService
  ) {}

  get comparisonClubs(): ComparableEntity[] {
    return this.comparisonService.items;
  }

  ngOnInit(): void {
    this.loadFavorites();
    this.getClubs();
    this.loadNationalTeamsCatalog();
    this.loadColorCache();
  }

  ngOnDestroy(): void {
    this.closeClubNavigationAudio();
    clearInterval(this.counterTimer);
    clearTimeout(this.slideTimer);
    clearTimeout(this.backToTopTimer);
    clearTimeout(this.logoMsgTimer);
  }

  @HostListener('window:scroll', [])
  onWindowScroll(): void {
    const shouldShow = window.scrollY > 500;

    if (shouldShow && !this.showBackToTop) {
      this.isFadingOut = false;
      this.showBackToTop = true;
    } else if (!shouldShow && this.showBackToTop) {
      this.isFadingOut = true;
      clearTimeout(this.backToTopTimer);
      this.backToTopTimer = setTimeout(() => {
        this.showBackToTop = false;
        this.isFadingOut = false;
      }, 400);
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(e: KeyboardEvent): void {
    const tag = (e.target as HTMLElement)?.tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) return;
    if (
      this.selectedClub &&
      !this.isClubComparisonOpen &&
      !this.isWallpaperModalOpen &&
      !this.isRouletteOpen &&
      ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(e.key)
    ) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
      this.navigateClubModal(step);
      return;
    }
    if (
      this.viewMode !== 'pages' ||
      this.selectedClub || this.selectedImage || this.isCountryModalOpen || this.isWallpaperModalOpen || this.isRouletteOpen
    ) return;

    if (e.key === 'ArrowRight') this.goToPage(this.currentPage + 1);
    if (e.key === 'ArrowLeft') this.goToPage(this.currentPage - 1);
  }

  @ViewChild('carouselTrack') carouselTrack!: ElementRef<HTMLDivElement>;

  slideCarousel(direction: number): void {
    const el = this.carouselTrack.nativeElement;
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' });
  }

  getClubs(): void {
    this.clubService.getClubs().subscribe(data => {
      this.clubs = this.shuffleArray(data);
      this.extractCountries();
      this.rebuildComparisonCatalog();
      this.animateCounter();
      if (this.selectedColor) this.analyzeColors();
    });
  }

  private loadNationalTeamsCatalog(): void {
    this.clubService.getNationalTeams?.()?.subscribe({
      next: data => {
        this.nationalTeams = Array.isArray(data) ? data : [];
        this.rebuildComparisonCatalog();
      },
      error: () => {
        this.nationalTeams = [];
      },
    });
  }

  private rebuildComparisonCatalog(): void {
    const clubEntities = this.clubs.map(club =>
      normalizeClubToComparable(club, {
        isLegend: this.isLegend(club),
        isDefunct: this.isDefunct(club),
      })
    );
    const nationEntities = this.nationalTeams.map(team => {
      const cleanName = this.displayName(team).toLowerCase();
      return normalizeNationalTeamToComparable(team, {
        championYears: this.worldChampions[cleanName] ?? [],
        isDefunct: this.isDefunct(team),
      });
    });
    this.comparisonCatalog = [...clubEntities, ...nationEntities];
  }

  shuffleArray(array: any[]): any[] {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
  }

  trackByClub(index: number, club: any): string {
    return club.club_name;
  }

  animateCounter(): void {
    const duration = 1500;
    const frameRate = 30;
    const totalFrames = Math.round((duration / 1000) * frameRate);
    let frame = 0;
    const total = this.clubs.length;

    clearInterval(this.counterTimer);
    this.counterTimer = setInterval(() => {
      frame++;
      this.animatedClubsCount = Math.min(
        Math.round((frame / totalFrames) * total),
        total
      );
      if (frame >= totalFrames) {
        clearInterval(this.counterTimer);
        this.counterTimer = null;
      }
    }, 1000 / frameRate);
  }

  openModal(index: number): void {
    this.modalClubPool = this.allFilteredClubs;
    this.selectedClub = this.modalClubPool[index] ?? null;
    this.isClubComparisonOpen = false;
    this.comparisonInitialEditSlot = null;
  }

  closeModal(): void {
    this.logoDownloadMsg = '';
    this.selectedClub = null;
    this.modalClubPool = [];
    this.isClubComparisonOpen = false;
    this.comparisonInitialEditSlot = null;
    this.closeClubNavigationAudio();
  }

  get modalCarouselItems(): any[] {
    const clubs = this.modalClubPool;
    if (!clubs.length) return [];

    const selectedIndex = clubs.findIndex(club => club.club_name === this.selectedClub?.club_name);
    const centerIndex = selectedIndex >= 0 ? selectedIndex : 0;
    const visibleCount = Math.min(5, clubs.length);
    const firstOffset = -Math.floor((visibleCount - 1) / 2);

    return Array.from({ length: visibleCount }, (_, index) => {
      const wrappedIndex = (centerIndex + firstOffset + index + clubs.length) % clubs.length;
      return clubs[wrappedIndex];
    });
  }

  get modalCarouselPosition(): string {
    if (!this.modalClubPool.length) return '0 / 0';
    const index = this.modalClubPool.findIndex(
      club => club.club_name === this.selectedClub?.club_name
    );
    return `${Math.max(index, 0) + 1} / ${this.modalClubPool.length}`;
  }

  get canNavigateClubModal(): boolean {
    return this.modalClubPool.length > 1;
  }

  selectModalClub(club: any): void {
    if (!this.modalClubPool.some(item => item.club_name === club.club_name)) return;
    if (this.selectedClub?.club_name === club.club_name) return;
    this.selectedClub = club;
    this.logoDownloadMsg = '';
    this.playClubNavigationSound();
  }

  private toComparableClub(club: any): ComparableEntity {
    return normalizeClubToComparable(club, {
      isLegend: this.isLegend(club),
      isDefunct: this.isDefunct(club),
    });
  }

  isClubInComparison(club: any): boolean {
    if (!club) return false;
    return this.comparisonService.isSelected({ kind: 'club', club_name: club.club_name });
  }

  toggleClubComparison(club: any): void {
    if (!club || !this.modalClubPool.some(item => item.club_name === club.club_name)) return;

    this.comparisonService.toggle(this.toComparableClub(club));
    if (this.comparisonService.items.length < 2) {
      this.isClubComparisonOpen = false;
      this.comparisonInitialEditSlot = null;
    }
  }

  openClubComparison(): void {
    if (this.comparisonService.items.length !== 2) return;
    if (!this.comparisonCatalog.length && this.clubs.length) {
      this.rebuildComparisonCatalog();
    }
    this.comparisonInitialEditSlot = null;
    this.isClubComparisonOpen = true;
  }

  openQuickCompare(club: any): void {
    if (!club) return;
    if (!this.comparisonCatalog.length && (this.clubs.length || this.nationalTeams.length)) {
      this.rebuildComparisonCatalog();
    }
    const entity = this.toComparableClub(club);
    if (!this.comparisonService.isSelected(entity)) {
      if (this.comparisonService.items.length < 2) {
        this.comparisonService.toggle(entity);
      } else {
        this.comparisonService.replaceAt(1, entity);
      }
    }

    if (this.comparisonService.items.length < 2) {
      const entityKey = comparisonEntityKey(entity);
      const opponent =
        this.comparisonCatalog.find(item => item.kind === 'national-team' && comparisonEntityKey(item) !== entityKey) ||
        this.comparisonCatalog.find(item => comparisonEntityKey(item) !== entityKey);
      if (opponent) {
        this.comparisonService.addOrReplaceSecond(opponent);
      }
    }

    if (this.comparisonService.items.length === 2) {
      this.comparisonInitialEditSlot = 1;
      this.isClubComparisonOpen = true;
    }
  }

  closeClubComparison(): void {
    this.isClubComparisonOpen = false;
    this.comparisonInitialEditSlot = null;
  }

  removeClubFromComparison(item: ComparableEntity): void {
    this.comparisonService.remove(item);
    this.isClubComparisonOpen = false;
    this.comparisonInitialEditSlot = null;
  }

  swapComparisonItems(): void {
    this.comparisonService.swap();
  }

  replaceComparisonItem(event: { index: 0 | 1; item: ComparableEntity }): void {
    this.comparisonService.replaceAt(event.index, event.item);
    this.comparisonInitialEditSlot = null;
  }

  toggleComparisonFavorite(item: ComparableEntity): void {
    if (item.kind === 'national-team') {
      const next = new Set(this.nationalTeamFavorites);
      if (next.has(item.club_name)) next.delete(item.club_name);
      else next.add(item.club_name);
      this.nationalTeamFavorites = next;
      try {
        localStorage.setItem('favoriteTeams', JSON.stringify([...next]));
      } catch {}
      this.syncComparisonFavoriteKeys();
      return;
    }
    this.toggleFavorite({ club_name: item.club_name });
  }

  openWallpaperFromComparison(item: ComparableEntity): void {
    if (item.kind !== 'club') return;
    const match = this.clubs.find(c => c.club_name === item.club_name) ?? item;
    this.selectedClub = match;
    this.isWallpaperModalOpen = true;
  }

  navigateClubModal(direction: -1 | 1): void {
    if (!this.selectedClub || !this.canNavigateClubModal) return;

    const currentIndex = this.modalClubPool.findIndex(
      club => club.club_name === this.selectedClub.club_name
    );
    const startIndex = currentIndex >= 0 ? currentIndex : 0;
    const nextIndex =
      (startIndex + direction + this.modalClubPool.length) % this.modalClubPool.length;
    this.selectModalClub(this.modalClubPool[nextIndex]);
  }

  private playClubNavigationSound(): void {
    const context = this.getClubNavigationAudioContext();
    if (!context) return;

    try {
      const impact = context.createOscillator();
      const impactGain = context.createGain();
      const cue = context.createOscillator();
      const cueGain = context.createGain();
      const shimmer = context.createOscillator();
      const shimmerGain = context.createGain();
      const now = context.currentTime;

      impact.type = 'sine';
      impact.frequency.setValueAtTime(142, now);
      impact.frequency.exponentialRampToValueAtTime(86, now + 0.05);
      impactGain.gain.setValueAtTime(0.028, now);
      impactGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

      cue.type = 'sine';
      cue.frequency.setValueAtTime(540, now + 0.008);
      cue.frequency.exponentialRampToValueAtTime(760, now + 0.075);
      cueGain.gain.setValueAtTime(0.0001, now + 0.008);
      cueGain.gain.exponentialRampToValueAtTime(0.018, now + 0.018);
      cueGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);

      shimmer.type = 'sine';
      shimmer.frequency.setValueAtTime(1120, now + 0.006);
      shimmer.frequency.exponentialRampToValueAtTime(1480, now + 0.07);
      shimmerGain.gain.setValueAtTime(0.0001, now + 0.006);
      shimmerGain.gain.exponentialRampToValueAtTime(0.004, now + 0.016);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);

      impact.connect(impactGain);
      impactGain.connect(context.destination);
      cue.connect(cueGain);
      cueGain.connect(context.destination);
      shimmer.connect(shimmerGain);
      shimmerGain.connect(context.destination);
      impact.start(now);
      impact.stop(now + 0.065);
      cue.start(now + 0.008);
      cue.stop(now + 0.1);
      shimmer.start(now + 0.006);
      shimmer.stop(now + 0.09);
    } catch (error) {
      console.warn('Could not play club navigation sound.', error);
    }
  }

  private getClubNavigationAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    const AudioContextConstructor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return null;

    try {
      this.clubNavigationAudioContext ??= new AudioContextConstructor();
      const hasUserActivation =
        typeof navigator.userActivation === 'undefined' || navigator.userActivation.hasBeenActive;
      if (this.clubNavigationAudioContext.state === 'suspended' && hasUserActivation) {
        void this.clubNavigationAudioContext.resume().catch(error => {
          if (
            typeof error === 'object' &&
            error !== null &&
            'name' in error &&
            error.name === 'NotAllowedError'
          ) return;
          console.warn('Could not resume club navigation sound.', error);
        });
      }
      return this.clubNavigationAudioContext;
    } catch (error) {
      console.warn('Could not initialize club navigation sound.', error);
      return null;
    }
  }

  private closeClubNavigationAudio(): void {
    const context = this.clubNavigationAudioContext;
    if (!context) return;

    this.clubNavigationAudioContext = null;
    void context.close().catch(error => {
      console.warn('Could not close club navigation sound.', error);
    });
  }

  openWallpaperModal(): void {
    this.isWallpaperModalOpen = true;
  }

  closeWallpaperModal(): void {
    this.isWallpaperModalOpen = false;
  }

  openRoulette(): void {
    if (!this.clubs.length) return;
    this.closeSuggestions();
    this.isRouletteOpen = true;
  }

  closeRoulette(): void {
    this.isRouletteOpen = false;
  }

  onRouletteOpenClub(club: any): void {
    this.isRouletteOpen = false;
    this.logoDownloadMsg = '';
    this.modalClubPool = this.allFilteredClubs;
    if (!this.modalClubPool.some(item => item.club_name === club.club_name)) {
      this.modalClubPool = [club, ...this.modalClubPool];
    }
    this.selectedClub = club;
  }

  onRouletteFilterClub(club: any): void {
    this.isRouletteOpen = false;
    this.selectSuggestion(club);
  }

  extractCountries(): void {
    const countrySet = new Set<string>();
    this.clubs.forEach(club => {
      const parts = club.city_country.split(',');
      if (parts.length > 1) {
        countrySet.add(parts[1].trim());
      }
    });
    this.countries = Array.from(countrySet).sort();
  }

openCountryModal(): void {
  this.countrySearch = '';
  this.updateGeoLists();
  this.updateFilterResultCount();
  this.isCountryModalOpen = true;
}

  closeCountryModal(): void {
    this.isCountryModalOpen = false;
  }

isCountrySelected(country: string): boolean {
  return this._selectedCountries.includes(country);
}

toggleCountry(country: string): void {
  this.selectedCity = null;
  this.selectedCountries = this.isCountrySelected(country)
    ? this._selectedCountries.filter(c => c !== country)
    : [...this._selectedCountries, country];
  this.updateFilterResultCount();
}

removeCountry(country: string): void {
  this.selectedCountries = this._selectedCountries.filter(c => c !== country);
}

selectCity(city: { city: string; country: string }): void {
  this.selectedCity = this.selectedCity?.city === city.city &&
    this.selectedCity?.country === city.country ? null : city;
  this.selectedCountries = [];
  this.updateFilterResultCount();
  this.isCountryModalOpen = false;
}

  isCitySelected(city: { city: string; country: string }): boolean {
    return this.selectedCity?.city === city.city &&
      this.selectedCity?.country === city.country;
  }

clearCountryFilterModal(): void {
  this.countrySearch = '';
  this.updateGeoLists();
}

clearCountryFilter(): void {
  this.selectedCountries = [];
  this.selectedCity = null;
  this.isCountryModalOpen = false;
}

  filteredCountries(): string[] {
    if (!this.countrySearch) return this.countries;
    return this.countries.filter(c =>
      c.toLowerCase().includes(this.countrySearch.toLowerCase())
    );
  }

  // Todos los resultados filtrados (sin recortar)
// Todos los resultados filtrados (sin recortar)
get allFilteredClubs(): any[] {
  let filtered = this.clubs;

  if (this.showFavoritesOnly) {
    filtered = filtered.filter(club => this.favorites.has(club.club_name));
  }

  if (this.showDefunctOnly) {
  filtered = filtered.filter(club => this.isDefunct(club));
}

if (this.selectedCountries.length) {
  const wanted = new Set(this.selectedCountries.map(c => c.toLowerCase()));
  filtered = filtered.filter(club => {
    const parts = club.city_country.split(',');
    const country = parts.length > 1 ? parts[1].trim().toLowerCase() : '';
    return wanted.has(country);
  });
}

  if (this.selectedCity) {
    filtered = filtered.filter(club => {
      const [city, country] = club.city_country.split(',').map((part: string) => part.trim().toLowerCase());
      return city === this.selectedCity!.city.toLowerCase() &&
        country === this.selectedCity!.country.toLowerCase();
    });
  }

  if (this._exactClub) {
    filtered = filtered.filter(club => club.club_name === this._exactClub);
  } else if (this.searchTerm) {
    const searchTermLower = this.searchTerm.toLowerCase();
    filtered = filtered.filter(club => {
      const parts = club.city_country.split(',');
      const city = parts[0].trim().toLowerCase();
      return (
        club.club_name.toLowerCase().includes(searchTermLower) ||
        city.includes(searchTermLower)
      );
    });
} else if (!this.selectedCountries.length && !this.selectedCity) {
    const highlighted = filtered.filter(club =>
      this.highlightedClubs.includes(club.club_name)
    );
    const rest = filtered.filter(club =>
      !this.highlightedClubs.includes(club.club_name)
    );
    filtered = [...highlighted, ...rest];
  }

  if (this.sortOption === 'az') {
    filtered = [...filtered].sort((a, b) =>
      a.club_name.localeCompare(b.club_name)
    );
  } else if (this.sortOption === 'za') {
    filtered = [...filtered].sort((a, b) =>
      b.club_name.localeCompare(a.club_name)
    );
  } else if (this.sortOption === 'default') {
    const highlighted = filtered.filter(club =>
      this.highlightedClubs.includes(club.club_name)
    );
    const rest = filtered.filter(club =>
      !this.highlightedClubs.includes(club.club_name)
    );
    filtered = [...highlighted, ...rest];
  }

if (this.selectedColor) {
  filtered = filtered.filter(club =>
    this.clubColors[club.club_name]?.includes(this.selectedColor)
  );
}

  return filtered;
}

  // ============================================================
  // PAGINACIÓN / SCROLL
  // ============================================================

  private resetPaging(): void {
    this.currentPage = 0;
    this.visibleClubs = 100;
  }

  setViewMode(mode: 'scroll' | 'pages'): void {
    if (this.viewMode === mode) return;
    this.viewMode = mode;
    this.resetPaging();
  }

  loadMore(): void {
    this.visibleClubs += 100;
  }

  get showFavoritesOnly(): boolean { return this._showFavoritesOnly; }
  set showFavoritesOnly(v: boolean) { this._showFavoritesOnly = v; this.resetPaging(); }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.allFilteredClubs.length / this.pageSize));
  }

  // En modo scroll es 0, así los índices del template coinciden con allFilteredClubs
  get pageStart(): number {
    return this.viewMode === 'pages' ? this.currentPage * this.pageSize : 0;
  }

  get displayedClubs(): any[] {
    const all = this.allFilteredClubs;
    return this.viewMode === 'pages'
      ? all.slice(this.pageStart, this.pageStart + this.pageSize)
      : all.slice(0, this.visibleClubs);
  }

  get hasMore(): boolean {
    return this.viewMode === 'scroll' && this.visibleClubs < this.allFilteredClubs.length;
  }

  goToPage(page: number): void {
    if (this.viewMode !== 'pages') return;

    const target = Math.min(Math.max(page, 0), this.totalPages - 1);
    if (target === this.currentPage) return;

    this.slideDir = target > this.currentPage ? 'next' : 'prev';
    this.currentPage = target;

    clearTimeout(this.slideTimer);
    this.slideTimer = setTimeout(() => (this.slideDir = ''), 350);

    this.scrollToGrid();
  }

  private scrollToGrid(): void {
    const el = this.gridTop?.nativeElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 0) {
      window.scrollTo({ top: rect.top + window.scrollY - 80, behavior: 'smooth' });
    }
  }

  onTouchStart(e: TouchEvent): void {
    this.touchStartX = e.changedTouches[0].clientX;
    this.touchStartY = e.changedTouches[0].clientY;
  }

  onTouchEnd(e: TouchEvent): void {
    if (this.viewMode !== 'pages') return;

    const dx = e.changedTouches[0].clientX - this.touchStartX;
    const dy = e.changedTouches[0].clientY - this.touchStartY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      this.goToPage(this.currentPage + (dx < 0 ? 1 : -1));
    }
  }

clearSearch(): void {
  this.searchTerm = '';
  this.suggestions = [];
  this.closeSuggestions();
}

  scrollToTop(): void {
    window.scroll({
      top: 0,
      behavior: 'smooth'
    });
  }

  get roulettePool(): any[] {
    let filtered = this.clubs;

    if (this.showFavoritesOnly) {
      filtered = filtered.filter(club => this.favorites.has(club.club_name));
    }

    if (this.showDefunctOnly) {
      filtered = filtered.filter(club => this.isDefunct(club));
    }

    if (this.selectedCountries.length) {
      const wanted = new Set(this.selectedCountries.map(c => c.toLowerCase()));
      filtered = filtered.filter(club => {
        const parts = club.city_country.split(',');
        const country = parts.length > 1 ? parts[1].trim().toLowerCase() : '';
        return wanted.has(country);
      });
    }

    if (this.selectedCity) {
      filtered = filtered.filter(club => {
        const [city, country] = club.city_country.split(',').map((part: string) => part.trim().toLowerCase());
        return city === this.selectedCity!.city.toLowerCase() &&
          country === this.selectedCity!.country.toLowerCase();
      });
    }

    if (this.selectedColor) {
      filtered = filtered.filter(club =>
        this.clubColors[club.club_name]?.includes(this.selectedColor)
      );
    }

    return filtered;
  }

  get rouletteFilterLabel(): string {
    const parts: string[] = [];
    if (this.selectedCity) {
      parts.push(this.selectedCity.city);
    } else if (this.selectedCountries.length === 1) {
      parts.push(this.selectedCountries[0]);
    } else if (this.selectedCountries.length > 1) {
      parts.push(`${this.selectedCountries.length} countries`);
    }
    if (this.showFavoritesOnly) parts.push('Favorites');
    if (this.showDefunctOnly) parts.push('Defunct');
    if (this.selectedColor) parts.push(this.colorLabel(this.selectedColor));
    return parts.join(' · ');
  }

  selectRandomClub(): void {
    this.openRoulette();
  }

  getTwitterShareUrl(club: any): string {
    const text = `Check out ${club.club_name} from ${club.city_country}! ⚽\n`;
    const url = `https://football-clubs-worldwide.vercel.app/`;
    return `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  }

  getGoogleNewsUrl(club: any): string {
    return `https://www.google.com/search?q=${encodeURIComponent(club.club_name)}`;
  }

  get totalClubs(): number {
    return this.clubs.length;
  }

  getCountryCode(value: string): string {
    return countryFlagCode(value);
  }

  getCountryCount(country: string): number {
    return this.clubs.filter(club => {
      const parts = club.city_country.split(',');
      const c = parts.length > 1 ? parts[1].trim().toLowerCase() : '';
      return c === country.toLowerCase();
    }).length;
  }

openImageModal(club: any, event: Event) {
  event.stopPropagation();
  this.zoomedClub = club;
  this.selectedImage = club.club_logo;
}

closeImageModal() {
  this.selectedImage = null;
  this.zoomedClub = null;
}

  openMatchesModal(): void {
    this.isMatchesModalOpen = true;
  }

  closeMatchesModal(): void {
    this.isMatchesModalOpen = false;
  }

  getYouTubeUrl(club: any): string {
    return `https://www.youtube.com/results?search_query=${encodeURIComponent(club.club_name)}`;
  }

  // ============================================================
  // DRAG & DROP
  // ============================================================

  onDragStart(event: DragEvent, index: number): void {
    this.draggedIndex = index;
    setTimeout(() => {
      (event.target as HTMLElement).classList.add('is-dragging');
    }, 0);
  }

  onDragOver(event: DragEvent, index: number): void {
    event.preventDefault();
    this.dragOverIndex = index;
  }

  onDragLeave(event: DragEvent): void {
    const related = event.relatedTarget as HTMLElement;
    if (!related || !(event.currentTarget as HTMLElement).contains(related)) {
      this.dragOverIndex = null;
    }
  }

  onDrop(event: DragEvent, dropIndex: number): void {
    event.preventDefault();

    if (this.draggedIndex === null || this.draggedIndex === dropIndex) {
      this.draggedIndex = null;
      this.dragOverIndex = null;
      return;
    }

    const visibleClubs = this.allFilteredClubs;
    const clubA = visibleClubs[this.draggedIndex];
    const clubB = visibleClubs[dropIndex];

    const realIndexA = this.clubs.findIndex(c => c.club_name === clubA.club_name);
    const realIndexB = this.clubs.findIndex(c => c.club_name === clubB.club_name);

    if (realIndexA !== -1 && realIndexB !== -1) {
      [this.clubs[realIndexA], this.clubs[realIndexB]] =
        [this.clubs[realIndexB], this.clubs[realIndexA]];
    }

    this.draggedIndex = null;
    this.dragOverIndex = null;
  }

  onDragEnd(event: DragEvent): void {
    (event.target as HTMLElement).classList.remove('is-dragging');
    this.draggedIndex = null;
    this.dragOverIndex = null;
  }

  private loadFavorites(): void {
  try {
    const raw = localStorage.getItem('favoriteClubs');
    this.favorites = new Set<string>(raw ? JSON.parse(raw) : []);
  } catch {
    this.favorites = new Set<string>();
  }
  try {
    const rawTeams = localStorage.getItem('favoriteTeams');
    this.nationalTeamFavorites = new Set<string>(rawTeams ? JSON.parse(rawTeams) : []);
  } catch {
    this.nationalTeamFavorites = new Set<string>();
  }
  this.syncComparisonFavoriteKeys();
}

  private syncComparisonFavoriteKeys(): void {
    const keys = new Set<string>();
    this.favorites.forEach(name => keys.add(`club::${name}`));
    this.nationalTeamFavorites.forEach(name => keys.add(`national-team::${name}`));
    this.comparisonFavoriteKeys = keys;
  }

selectColor(color: string): void {
  this.selectedColor = this.selectedColor === color ? '' : color;
}

private loadColorCache(): void {
  try {
    localStorage.removeItem('clubColors');
    localStorage.removeItem('clubColors_v3'); // limpia cache anterior
    this.clubColors = JSON.parse(localStorage.getItem('clubColors_v4') || '{}');
  } catch {
    this.clubColors = {};
  }
}

private saveColorCache(): void {
  try {
    localStorage.setItem('clubColors_v4', JSON.stringify(this.clubColors));
  } catch {}
}


private async analyzeColors(): Promise<void> {
  if (this.isAnalyzingColors) return;

  const pending = this.clubs.filter(
    club => !this.clubColors[club.club_name] && !this.failedColors.has(club.club_name)
  );
  if (!pending.length) return;

  const jobId = ++this.colorAnalysisId;
  this.isAnalyzingColors = true;

  try {
    await this.colorAnalysisService.analyze(
      pending,
      () => jobId !== this.colorAnalysisId,
      (clubName, colors) => {
        if (!colors.length) this.failedColors.add(clubName);
        else this.clubColors[clubName] = colors;
      },
      clubName => this.failedColors.add(clubName),
      () => this.saveColorCache()
    );
  } finally {
    if (jobId === this.colorAnalysisId) {
      this.isAnalyzingColors = false;
    }
  }
}

colorLabel(value: string): string {
  return this.colorGroups.find(c => c.value === value)?.label ?? value;
}

colorHex(value: string): string {
  return this.colorGroups.find(c => c.value === value)?.hex ?? '#cccccc';
}

toggleColorMenu(event: Event): void {
  event.stopPropagation();
  this.colorMenuOpen = !this.colorMenuOpen;
}

closeColorMenu(): void {
  this.colorMenuOpen = false;
}

@HostListener('document:click')
onDocumentClick(): void {
  this.colorMenuOpen = false;
}

private saveFavorites(): void {
  try {
    localStorage.setItem('favoriteClubs', JSON.stringify([...this.favorites]));
  } catch {
    // storage lleno o bloqueado: seguimos solo en memoria
  }
}

isFavorite(club: any): boolean {
  return this.favorites.has(club.club_name);
}

toggleFavorite(club: any, event?: Event): void {
  event?.stopPropagation();
  const next = new Set(this.favorites);
  if (next.has(club.club_name)) next.delete(club.club_name);
  else next.add(club.club_name);
  this.favorites = next;
  this.saveFavorites();
  this.syncComparisonFavoriteKeys();
  this.resetPaging();
}

setModalTab(tab: 'countries' | 'cities'): void {
  this.modalTab = tab;
  this.countrySearch = '';
}

filteredCities(): { city: string; country: string }[] {
  const q = this.countrySearch.toLowerCase();
  if (!q) return this.featuredCities;
  return this.featuredCities.filter(c =>
    c.city.toLowerCase().includes(q) || c.country.toLowerCase().includes(q)
  );
}

getCityCount(city: { city: string; country: string }): number {
  return this.clubs.filter(club => {
    const [c, co] = club.city_country.split(',').map((p: string) => p.trim().toLowerCase());
    return c === city.city.toLowerCase() && co === city.country.toLowerCase();
  }).length;
}

onLogoLoad(club: any): void {
  this.loadedLogos.add(club.club_name);
}

onLogoError(club: any): void {
  this.failedLogos.add(club.club_name);
}

isLegend(club: any): boolean {
  return this.highlightedClubs.includes(club.club_name);
}

isDefunct(club: any): boolean {
  return /defunct/i.test(club.club_name);
}

displayName(club: any): string {
  return club.club_name
    .replace(/\s*\(defunct\)\s*/gi, '')
    .replace(/\s*-\s*defunct\s*/gi, '')
    .trim();
}


onSearchInput(event: Event): void {
  const q = (event.target as HTMLInputElement).value.trim().toLowerCase();
  this.activeSuggestion = -1;

  if (!q) {
    this.suggestions = [];
    this.suggestionsOpen = false;
    return;
  }

  const starts: any[] = [];
  const contains: any[] = [];
  const byCity: any[] = [];

  for (const club of this.clubs) {
    const name = club.club_name.toLowerCase();
    const city = club.city_country.split(',')[0].trim().toLowerCase();
    if (name.startsWith(q)) starts.push(club);
    else if (name.includes(q)) contains.push(club);
    else if (city.includes(q)) byCity.push(club);
    if (starts.length >= 8) break;
  }

  this.suggestions = [...starts, ...contains, ...byCity].slice(0, 8);
  this.suggestionsOpen = this.suggestions.length > 0;
}

onSearchKeydown(e: KeyboardEvent): void {
  const len = this.suggestions.length;

  if (e.key === 'ArrowDown' && len) {
    e.preventDefault();
    this.suggestionsOpen = true;
    this.activeSuggestion = (this.activeSuggestion + 1) % len;
  } else if (e.key === 'ArrowUp' && len) {
    e.preventDefault();
    this.suggestionsOpen = true;
    this.activeSuggestion = this.activeSuggestion <= 0 ? len - 1 : this.activeSuggestion - 1;
  } else if (e.key === 'Enter') {
    if (this.suggestionsOpen && this.activeSuggestion >= 0) {
      e.preventDefault();
      this.selectSuggestion(this.suggestions[this.activeSuggestion]);
    } else {
      this.closeSuggestions();
    }
  } else if (e.key === 'Escape') {
    this.closeSuggestions();
  }
}

onSearchFocus(): void {
  if (this.searchTerm && this.suggestions.length) this.suggestionsOpen = true;
}

selectSuggestion(club: any): void {
  this.searchTerm = club.club_name;
  this._exactClub = club.club_name;
  this.closeSuggestions();
}

closeSuggestions(): void {
  this.suggestionsOpen = false;
  this.activeSuggestion = -1;
}
get activeFilterCount(): number {
  return this.selectedCountries.length +
    [this.selectedCity, this.selectedColor, this.showFavoritesOnly, this.showDefunctOnly]
      .filter(Boolean).length;
}

get hasActiveFilters(): boolean {
  return this.activeFilterCount > 0;
}


clearAllFilters(): void {
  this.selectedCountries = [];
  this.selectedCity = null;
  this.selectedColor = '';
  this.showFavoritesOnly = false;
  this.showDefunctOnly = false;
  this.isCountryModalOpen = false;
}

async downloadLogoPng(club: any): Promise<void> {
  if (!club || this.isDownloadingLogo) return;
  this.isDownloadingLogo = true;
  this.showLogoMsg('');

  const size = 250;

  try {
    const { blob, result } = await this.logoProcessingService.createStickerLogo(club.club_logo);
    const name = this.displayName(club)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}_logo_${size}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    this.showLogoMsg({
      removed: 'Background removed',
      already: 'Logo already had a transparent background',
      complex: 'Background is not plain: border follows the original shape',
    }[result]);
  } catch {
    this.showLogoMsg('Could not process this logo');
  } finally {
    this.isDownloadingLogo = false;
  }
}

private showLogoMsg(msg: string): void {
  this.logoDownloadMsg = msg;
  clearTimeout(this.logoMsgTimer);
  if (msg) this.logoMsgTimer = setTimeout(() => (this.logoDownloadMsg = ''), 4000);
}

get anyModalOpen(): boolean {
  return !!(this.selectedClub || this.selectedImage || this.isCountryModalOpen || this.isWallpaperModalOpen || this.isRouletteOpen);
}

// Nuevo método
private updateGeoLists(): void {
  const q = this.countrySearch.trim().toLowerCase();

  this.visibleCities = q
    ? this.featuredCities.filter(c =>
        c.city.toLowerCase().includes(q) || c.country.toLowerCase().includes(q)
      )
    : [...this.featuredCities];

  this.visibleCountries = q
    ? this.countries.filter(c => c.toLowerCase().includes(q))
    : [...this.countries];
}

// Nuevo método
private updateFilterResultCount(): void {
  // Solo se calcula al abrir o al cambiar filtros dentro del modal
  this.filterResultCount = this.allFilteredClubs.length;
}

onCountrySearchChange(): void {
  this.updateGeoLists();
}

}