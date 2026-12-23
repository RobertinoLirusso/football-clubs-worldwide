import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';
import { countryFlagCode } from '../../utils/country-flags';
import {
  ComparableEntity,
  comparisonEntityKey,
  displayComparableName,
} from './club-comparison.utils';

@Component({
  selector: 'app-club-carousel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './club-carousel.component.html',
  styleUrls: ['./club-carousel.component.css'],
})
export class ClubCarouselComponent {
  @Input() clubs: any[] = [];
  @Input() selectedClub: any = null;
  @Input() position = '';
  @Input() canNavigate = false;
  @Input() comparisonClubs: ComparableEntity[] = [];
  @Input() hasCatalog = false;
  @Input() actionsTemplate: TemplateRef<any> | null = null;
  failedLogos = new Set<string>();

  @Output() clubSelected = new EventEmitter<any>();
  @Output() previous = new EventEmitter<void>();
  @Output() next = new EventEmitter<void>();
  @Output() toggleComparison = new EventEmitter<any>();
  @Output() compareRequested = new EventEmitter<void>();
  @Output() quickCompareRequested = new EventEmitter<any>();

  private wheelDelta = 0;
  private lastWheelNavigation = 0;
  private touchStartX = 0;
  private touchStartY = 0;

  countryCode(value: string): string {
    return countryFlagCode(value);
  }

  displayName(club: any): string {
    return displayComparableName(club?.club_name || '');
  }

  trackByClub(index: number, club: any): string {
    return club.club_name;
  }

  isSelectedForComparison(club: any): boolean {
    if (!club) return false;
    const targetKey = comparisonEntityKey({ kind: 'club', club_name: club.club_name });
    return this.comparisonClubs.some(item => comparisonEntityKey(item) === targetKey);
  }

  get selectedLabel(): string {
    if (this.comparisonClubs.some(item => item.kind === 'national-team')) {
      return 'Compare teams';
    }
    return 'Compare clubs';
  }

  onLogoError(club: any): void {
    this.failedLogos.add(club.club_name);
  }

  onWheel(event: WheelEvent): void {
    if (!this.canNavigate) return;

    event.preventDefault();
    const now = Date.now();
    if (now - this.lastWheelNavigation < 180) {
      this.wheelDelta = 0;
      return;
    }

    const delta = event.deltaY *
      (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
        event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 320 : 1);
    if (!delta) return;

    const direction = Math.sign(delta);
    if (this.wheelDelta && Math.sign(this.wheelDelta) !== direction) {
      this.wheelDelta = 0;
    }
    this.wheelDelta += delta;
    if (Math.abs(this.wheelDelta) < 50) return;

    this.wheelDelta = 0;
    this.lastWheelNavigation = now;
    if (direction < 0) {
      this.previous.emit();
    } else {
      this.next.emit();
    }
  }

  onTouchStart(event: TouchEvent): void {
    if (!event.changedTouches?.length) return;
    this.touchStartX = event.changedTouches[0].clientX;
    this.touchStartY = event.changedTouches[0].clientY;
  }

  onTouchEnd(event: TouchEvent): void {
    if (!this.canNavigate || !event.changedTouches?.length) return;
    const dx = event.changedTouches[0].clientX - this.touchStartX;
    const dy = event.changedTouches[0].clientY - this.touchStartY;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) {
        this.next.emit();
      } else {
        this.previous.emit();
      }
    }
  }

  onCrestPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;

    const crest = event.currentTarget as HTMLElement;
    const bounds = crest.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    crest.style.setProperty('--ry', `${(x - 0.5) * 18}deg`);
    crest.style.setProperty('--rx', `${(0.5 - y) * 18}deg`);
    crest.style.setProperty('--mx', `${x * 100}%`);
    crest.style.setProperty('--my', `${y * 100}%`);
  }

  onCrestPointerLeave(event: PointerEvent): void {
    const crest = event.currentTarget as HTMLElement;
    crest.style.setProperty('--rx', '0deg');
    crest.style.setProperty('--ry', '0deg');
  }
}
