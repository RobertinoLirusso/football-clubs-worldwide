import { CommonModule, isPlatformBrowser } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ElementRef,
  EventEmitter,
  Inject,
  Input,
  OnChanges,
  Output,
  PLATFORM_ID,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import {
  WALLPAPER_STYLE_OPTIONS,
  WallpaperFormat,
  WallpaperStyleId,
  WallpaperStyleOption,
  cleanClubNameForWallpaper,
} from './club-wallpaper.layout';
import { ClubWallpaperService } from './club-wallpaper.service';

@Component({
  selector: 'app-club-wallpaper',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './club-wallpaper.component.html',
  styleUrls: ['./club-wallpaper.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(window:keydown.escape)': 'onEscapePress()',
  },
})
export class ClubWallpaperComponent implements OnChanges, AfterViewInit {
  @Input() isOpen = false;
  @Input() club: any = null;
  @Output() closed = new EventEmitter<void>();

  @ViewChild('previewCanvas') previewCanvasRef?: ElementRef<HTMLCanvasElement>;

  readonly wallpaperStyles: WallpaperStyleOption[] = WALLPAPER_STYLE_OPTIONS;
  readonly isBrowser: boolean;

  selectedWallpaperStyle: WallpaperStyleId = 'matchday';
  selectedWallpaperFormat: WallpaperFormat = 'mobile';
  isGeneratingWallpaper = false;
  isRenderingPreview = false;

  private renderSequence = 0;
  private viewReady = false;

  constructor(
    private wallpaperService: ClubWallpaperService,
    private cdr: ChangeDetectorRef,
    @Inject(PLATFORM_ID) platformId: object
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
  }

  get selectedWallpaperInfo(): WallpaperStyleOption | undefined {
    return this.wallpaperStyles.find((style) => style.value === this.selectedWallpaperStyle);
  }

  get displayClubName(): string {
    return cleanClubNameForWallpaper(this.club?.club_name || 'Club Wallpaper');
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (this.isOpen && this.club && this.isBrowser) {
      this.schedulePreviewRender();
    }
  }

  ngOnChanges(changes: SimpleChanges): void {
    if ((changes['isOpen'] || changes['club']) && this.isOpen && this.club && this.isBrowser && this.viewReady) {
      this.schedulePreviewRender();
    }
  }

  onEscapePress(): void {
    if (this.isOpen) {
      this.closed.emit();
    }
  }

  selectFormat(format: WallpaperFormat): void {
    if (this.selectedWallpaperFormat === format) return;
    this.selectedWallpaperFormat = format;
    this.schedulePreviewRender();
  }

  selectStyle(style: WallpaperStyleId): void {
    if (this.selectedWallpaperStyle === style) return;
    this.selectedWallpaperStyle = style;
    this.schedulePreviewRender();
  }

  private schedulePreviewRender(): void {
    if (!this.isBrowser || !this.isOpen || !this.club) return;
    setTimeout(() => {
      void this.renderLivePreview();
    }, 0);
  }

  private async renderLivePreview(): Promise<void> {
    const canvas = this.previewCanvasRef?.nativeElement;
    if (!canvas || !this.club || !this.isOpen) return;

    const seq = ++this.renderSequence;
    this.isRenderingPreview = true;
    this.cdr.markForCheck();

    try {
      await this.wallpaperService.renderWallpaperCanvas(
        this.club,
        this.selectedWallpaperStyle,
        this.selectedWallpaperFormat,
        canvas
      );
    } catch {
      // Keep canvas fallback quiet
    } finally {
      if (seq === this.renderSequence) {
        this.isRenderingPreview = false;
        this.cdr.markForCheck();
      }
    }
  }

  async downloadClubWallpaper(club: any): Promise<void> {
    if (!club || this.isGeneratingWallpaper || !this.isBrowser) return;
    this.isGeneratingWallpaper = true;
    this.cdr.markForCheck();

    try {
      const { dataUrl, filename } = await this.wallpaperService.generateWallpaper(
        club,
        this.selectedWallpaperStyle,
        this.selectedWallpaperFormat
      );
      const link = document.createElement('a');
      link.download = filename;
      link.href = dataUrl;
      link.click();
      this.closed.emit();
    } catch (error) {
      console.error('Error generating wallpaper:', error);
    } finally {
      this.isGeneratingWallpaper = false;
      this.cdr.markForCheck();
    }
  }
}
