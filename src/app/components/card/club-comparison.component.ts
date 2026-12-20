import { CommonModule } from '@angular/common';
import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  OnDestroy,
  Output,
  SimpleChanges,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { countryFlagCode } from '../../utils/country-flags';
import { ClubColorAnalysisService } from './club-color-analysis.service';
import {
  buildComparisonMeta,
  ClubCrestAnalysis,
  COLOR_FAMILY_META,
  ComparableEntity,
  comparePalettes,
  comparisonEntityKey,
  ComparisonMeta,
  describeLevel,
  displayComparableName,
  PaletteComparison,
} from './club-comparison.utils';

@Component({
  selector: 'app-club-comparison',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './club-comparison.component.html',
  styleUrls: ['./club-comparison.component.css'],
})
export class ClubComparisonComponent implements OnChanges, OnDestroy {
  @Input() items: ComparableEntity[] = [];
  @Input() catalog: ComparableEntity[] = [];
  @Input() favoriteKeys: Set<string> = new Set<string>();
  @Input() initialEditSlot: 0 | 1 | null = null;

  @Output() closed = new EventEmitter<void>();
  @Output() removeItem = new EventEmitter<ComparableEntity>();
  @Output() swapItems = new EventEmitter<void>();
  @Output() replaceItem = new EventEmitter<{ index: 0 | 1; item: ComparableEntity }>();
  @Output() toggleFavorite = new EventEmitter<ComparableEntity>();
  @Output() openWallpaper = new EventEmitter<ComparableEntity>();

  analyses: Record<string, ClubCrestAnalysis> = {};
  failedLogos = new Set<string>();
  isAnalyzing = false;
  backdrop: 'auto' | 'light' | 'dark' = 'auto';
  copiedHex = '';
  editingSlot: 0 | 1 | null = null;
  pickerQuery = '';
  pickerKind: 'all' | 'club' | 'national-team' = 'all';

  private copiedTimer: any;

  constructor(private colorAnalysisService: ClubColorAnalysisService) {}

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['initialEditSlot'] && this.initialEditSlot !== null && this.catalog.length) {
      this.editingSlot = this.initialEditSlot;
      this.pickerQuery = '';
      this.pickerKind = 'all';
    }
    if (changes['items']) {
      void this.loadAnalyses();
      if (this.items.length < 2) {
        this.editingSlot = null;
      }
    }
  }

  ngOnDestroy(): void {
    clearTimeout(this.copiedTimer);
  }

  private async loadAnalyses(): Promise<void> {
    if (this.items.length !== 2) return;
    const targets = [...this.items];
    this.isAnalyzing = true;

    try {
      await Promise.all(
        targets.map(async item => {
          const key = this.entityKey(item);
          if (!this.analyses[key] && item.club_logo) {
            const analysis = await this.colorAnalysisService.extractCrestAnalysis({
              club_name: item.club_name,
              club_logo: item.club_logo,
            });
            this.analyses = { ...this.analyses, [key]: analysis };
          }
        })
      );
    } finally {
      this.isAnalyzing = false;
    }
  }

  entityKey(item: ComparableEntity): string {
    return comparisonEntityKey(item);
  }

  displayName(item: ComparableEntity): string {
    return displayComparableName(item.club_name);
  }

  countryCode(item: ComparableEntity): string {
    if (item.kind === 'national-team') {
      return countryFlagCode(this.displayName(item));
    }
    return countryFlagCode(item.city_country || '');
  }

  locationText(item: ComparableEntity): string {
    if (item.kind === 'national-team') {
      return item.continent || 'National Team';
    }
    return item.city_country || '';
  }

  getAnalysis(item: ComparableEntity): ClubCrestAnalysis | null {
    return this.analyses[this.entityKey(item)] ?? null;
  }

  get paletteMatch(): PaletteComparison | null {
    if (this.items.length !== 2) return null;
    return comparePalettes(this.getAnalysis(this.items[0]), this.getAnalysis(this.items[1]));
  }

  get meta(): ComparisonMeta | null {
    if (this.items.length !== 2) return null;
    return buildComparisonMeta(
      this.items[0],
      this.items[1],
      this.getAnalysis(this.items[0]),
      this.getAnalysis(this.items[1])
    );
  }

  isFamilyShared(family: string): boolean {
    return this.paletteMatch?.sharedFamilies.includes(family) ?? false;
  }

  familyLabel(family: string): string {
    return COLOR_FAMILY_META[family]?.label ?? family;
  }

  familyHex(family: string): string {
    return COLOR_FAMILY_META[family]?.hex ?? '#9aa3b2';
  }

  brightnessLabel(value: number): string {
    return describeLevel(value, ['Dark', 'Balanced', 'Light']);
  }

  vividnessLabel(value: number): string {
    return describeLevel(value, ['Muted', 'Balanced', 'Vibrant']);
  }

  statusLabel(item: ComparableEntity): string {
    if (item.kind === 'national-team') {
      if (item.championYears?.length) {
        return `World Champion · ${item.championYears.length} ${
          item.championYears.length === 1 ? 'title' : 'titles'
        }`;
      }
      return item.isDefunct ? 'Defunct' : 'Active Nation';
    }
    if (item.isDefunct) return 'Defunct';
    if (item.isLegend) return 'Legend Club';
    return 'Active Club';
  }

  isItemFavorite(item: ComparableEntity): boolean {
    return this.favoriteKeys.has(this.entityKey(item)) || this.favoriteKeys.has(item.club_name);
  }

  setBackdrop(mode: 'auto' | 'light' | 'dark'): void {
    this.backdrop = mode;
  }

  copySwatchHex(hex: string): void {
    if (!hex) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(hex).catch(() => {});
    }
    this.copiedHex = hex;
    clearTimeout(this.copiedTimer);
    this.copiedTimer = setTimeout(() => {
      this.copiedHex = '';
    }, 1800);
  }

  togglePicker(slot: 0 | 1): void {
    if (this.editingSlot === slot) {
      this.editingSlot = null;
      return;
    }
    this.editingSlot = slot;
    this.pickerQuery = '';
    this.pickerKind = 'all';
  }

  get filteredPickerOptions(): ComparableEntity[] {
    const q = this.pickerQuery.trim().toLowerCase();
    const otherKey =
      this.editingSlot === 0 && this.items[1]
        ? this.entityKey(this.items[1])
        : this.editingSlot === 1 && this.items[0]
          ? this.entityKey(this.items[0])
          : '';

    return this.catalog
      .filter(item => {
        if (otherKey && this.entityKey(item) === otherKey) return false;
        if (this.pickerKind !== 'all' && item.kind !== this.pickerKind) return false;
        if (!q) return true;
        const haystack = `${item.club_name} ${item.city_country || ''} ${item.continent || ''}`.toLowerCase();
        return haystack.includes(q);
      })
      .slice(0, 18);
  }

  pickReplacement(item: ComparableEntity): void {
    if (this.editingSlot === null) return;
    this.replaceItem.emit({ index: this.editingSlot, item });
    this.editingSlot = null;
    this.pickerQuery = '';
  }

  onLogoError(item: ComparableEntity): void {
    this.failedLogos.add(this.entityKey(item));
  }

  getGoogleUrl(item: ComparableEntity): string {
    const suffix = item.kind === 'national-team' ? ' national football team' : '';
    return `https://www.google.com/search?q=${encodeURIComponent(item.club_name + suffix)}`;
  }
}
