import { CommonModule } from '@angular/common';
import { Component, EventEmitter, Input, Output, TemplateRef } from '@angular/core';
import { countryFlagCode } from '../../utils/country-flags';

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
  @Input() comparisonClubs: any[] = [];
  @Input() actionsTemplate: TemplateRef<any> | null = null;
  failedLogos = new Set<string>();

  @Output() clubSelected = new EventEmitter<any>();
  @Output() previous = new EventEmitter<void>();
  @Output() next = new EventEmitter<void>();
  @Output() toggleComparison = new EventEmitter<any>();
  @Output() compareRequested = new EventEmitter<void>();

  private wheelDelta = 0;
  private lastWheelNavigation = 0;

  countryCode(value: string): string {
    return countryFlagCode(value);
  }

  displayName(club: any): string {
    return club.club_name
      .replace(/\s*\(defunct\)\s*/gi, '')
      .replace(/\s*-\s*defunct\s*/gi, '')
      .trim();
  }

  trackByClub(index: number, club: any): string {
    return club.club_name;
  }

  isSelectedForComparison(club: any): boolean {
    return this.comparisonClubs.some(item => item.club_name === club?.club_name);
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

  onCrestPointerMove(event: PointerEvent): void {
    if (event.pointerType !== 'mouse') return;

    const crest = event.currentTarget as HTMLElement;
    const bounds = crest.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;

    const x = (event.clientX - bounds.left) / bounds.width;
    const y = (event.clientY - bounds.top) / bounds.height;
    crest.style.setProperty('--rx', `${(0.5 - y) * 18}deg`);
    crest.style.setProperty('--ry', `${(x - 0.5) * 18}deg`);
    crest.style.setProperty('--mx', `${x * 100}%`);
    crest.style.setProperty('--my', `${y * 100}%`);
  }

  onCrestPointerLeave(event: PointerEvent): void {
    const crest = event.currentTarget as HTMLElement;
    crest.style.setProperty('--rx', '0deg');
    crest.style.setProperty('--ry', '0deg');
  }
}
