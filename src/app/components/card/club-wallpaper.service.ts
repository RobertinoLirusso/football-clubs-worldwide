import { Injectable } from '@angular/core';
import { CanvasImageService } from './canvas-image.service';
import {
  ClubColorPalette,
  CrestPlacement,
  WallpaperFormat,
  WallpaperStyleId,
  buildClubColorPalette,
  cleanClubNameForWallpaper,
  computeCrestPlacement,
  fitClubTypography,
  hexToRgb,
  mixHexColors,
  rgbToHex,
  rgbToHsl,
} from './club-wallpaper.layout';

@Injectable({ providedIn: 'root' })
export class ClubWallpaperService {
  private rng: () => number = Math.random;

  constructor(private canvasImages: CanvasImageService) {}

  async generateWallpaper(
    club: any,
    style: WallpaperStyleId | string,
    format: WallpaperFormat,
    backgroundColor?: string,
    backgroundColorB?: string,
    showClubLocation = true
  ): Promise<{ dataUrl: string; filename: string }> {
    const canvas = await this.renderWallpaperCanvas(
      club,
      style as WallpaperStyleId,
      format,
      undefined,
      backgroundColor,
      backgroundColorB,
      showClubLocation
    );
    const cleanName = cleanClubNameForWallpaper(club?.club_name || 'club');
    return {
      dataUrl: canvas.toDataURL('image/png'),
      filename: `${cleanName.replace(/\s+/g, '_').toLowerCase()}_${format}_wallpaper.png`,
    };
  }

  async renderWallpaperCanvas(
    club: any,
    style: WallpaperStyleId,
    format: WallpaperFormat,
    targetCanvas?: HTMLCanvasElement,
    backgroundColor?: string,
    backgroundColorB?: string,
    showClubLocation = true
  ): Promise<HTMLCanvasElement> {
    await this.ensureFontLoaded();

    let logo: HTMLImageElement | null = null;
    if (club?.club_logo) {
      try {
        logo = await this.canvasImages.loadImageForCanvas(club.club_logo);
      } catch {
        logo = null;
      }
    }

    const { primary, secondary } = logo
      ? this.extractClubColors(logo)
      : { primary: '#1e3a5f', secondary: undefined };
    const palette = buildClubColorPalette(primary, secondary);
    const styleColor = backgroundColorB || palette.primary;
    const backgroundPalette = backgroundColor
      ? {
          ...palette,
          ink: backgroundColor,
          dark: backgroundColor,
          mid: styleColor,
          primary: styleColor,
          secondary: styleColor,
          highlight: styleColor,
          metallic: styleColor,
        }
      : palette;

    const cleanName = cleanClubNameForWallpaper(club?.club_name || 'Football Club');
    const wallpaperClub = {
      ...club,
      club_name: cleanName,
      city_country: showClubLocation ? club?.city_country : '',
    };

    const { width, height } =
      format === 'desktop' ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };

    const canvas = targetCanvas || document.createElement('canvas');
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;

    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, width, height);

    const seed = `${cleanName}|${style}|${format}|${backgroundColor || 'club-colors'}`;
    const customization = `${backgroundColorB ? `|${backgroundColorB}` : ''}${showClubLocation ? '' : '|without-location'}`;
    this.rng = this.makeRng(this.hashString(`${seed}${customization}`));

    switch (style) {
      case 'heritage':
        this.drawHeritageBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'sash':
        this.drawSashBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'tactical':
        this.drawTacticalBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'duotone':
        this.drawDuotoneBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'spotlight':
        this.drawSpotlightBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'champions':
        this.drawChampionsBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'chevron':
        this.drawChevronBackground(ctx, width, height, backgroundPalette, format, Boolean(backgroundColor));
        break;
      case 'minimal':
        this.drawMinimalBackground(ctx, width, height, backgroundPalette, format);
        break;
      case 'matchday':
      default:
        this.drawMatchdayBackground(ctx, width, height, backgroundPalette, format);
        break;
    }

    this.finishTextureAndVignette(ctx, width, height, style === 'minimal' ? 0.05 : 0.09, 0.42);

    const crest = logo
      ? computeCrestPlacement(logo.width, logo.height, width, height, format)
      : computeCrestPlacement(400, 400, width, height, format);

    this.drawClubCrest(ctx, logo, crest, palette, style);
    this.drawClubTypography(ctx, width, height, wallpaperClub, crest, backgroundPalette, style, format);

    return canvas;
  }

  // =========================================================================
  // COLOR EXTRACTION (Primary + Secondary Club Colors)
  // =========================================================================

  private extractClubColors(img: HTMLImageElement): { primary: string; secondary?: string } {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, size, size);

    let data: Uint8ClampedArray;
    try {
      data = ctx.getImageData(0, 0, size, size).data;
    } catch {
      return { primary: '#1e3a5f' };
    }

    const buckets = new Map<string, { count: number; r: number; g: number; b: number; h: number }>();

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];
      if (a < 180) continue;

      const { h, s, l } = rgbToHsl(r, g, b);
      if (l > 0.92 || l < 0.08 || s < 0.16) continue;

      const key = `${Math.round(r / 26)}-${Math.round(g / 26)}-${Math.round(b / 26)}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.count++;
      } else {
        buckets.set(key, { count: 1, r, g, b, h });
      }
    }

    if (buckets.size === 0) {
      return { primary: '#1e3a5f' };
    }

    const sorted = Array.from(buckets.values()).sort((a, b) => b.count - a.count);
    const first = sorted[0];
    const primary = rgbToHex(first.r, first.g, first.b);

    // Find a distinct secondary color at least 38 deg away in hue and reasonably represented
    const second = sorted.find((b) => {
      const hueDiff = Math.abs(b.h - first.h);
      const wrapDiff = Math.min(hueDiff, 360 - hueDiff);
      return wrapDiff >= 38 && b.count >= first.count * 0.14;
    });

    return {
      primary,
      secondary: second ? rgbToHex(second.r, second.g, second.b) : undefined,
    };
  }

  // =========================================================================
  // FONTS & RNG UTILITIES
  // =========================================================================

  private async ensureFontLoaded(): Promise<void> {
    try {
      await Promise.all([
        document.fonts.load('700 72px "Oswald"'),
        document.fonts.load('800 72px "Montserrat"'),
        document.fonts.load('600 32px "Inter"'),
      ]);
      await document.fonts.ready;
    } catch {
      // Silent fallback to system sans
    }
  }

  private hashString(s: string): number {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  private makeRng(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  private hexToRgba(hex: string, alpha: number): string {
    const { r, g, b } = hexToRgb(hex);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  private glow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    alpha: number
  ): void {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, this.hexToRgba(color, alpha));
    g.addColorStop(0.42, this.hexToRgba(color, alpha * 0.4));
    g.addColorStop(1, this.hexToRgba(color, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  private finishTextureAndVignette(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    grain = 0.08,
    vignette = 0.42
  ): void {
    const v = ctx.createRadialGradient(
      w / 2,
      h * 0.4,
      Math.min(w, h) * 0.34,
      w / 2,
      h * 0.45,
      Math.max(w, h) * 0.8
    );
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, `rgba(0,0,0,${vignette})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);

    if (grain <= 0) return;

    const tile = document.createElement('canvas');
    tile.width = tile.height = 180;
    const tctx = tile.getContext('2d')!;
    const img = tctx.createImageData(180, 180);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = 100 + this.rng() * 55;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
      img.data[i + 3] = 255;
    }
    tctx.putImageData(img, 0, 0);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (!pattern) return;

    ctx.save();
    ctx.globalCompositeOperation = 'overlay';
    ctx.globalAlpha = grain;
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }

  // =========================================================================
  // CIRCLE-FREE CREST RENDERING
  // =========================================================================

  private drawClubCrest(
    ctx: CanvasRenderingContext2D,
    logo: HTMLImageElement | null,
    crest: CrestPlacement,
    palette: ClubColorPalette,
    style: WallpaperStyleId
  ): void {
    // Wide atmospheric ambient illumination behind the crest (never a hard circle)
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const auraR = Math.max(crest.drawW, crest.drawH) * 1.15;
    this.glow(
      ctx,
      crest.cx,
      crest.cy,
      auraR,
      style === 'champions' ? palette.metallic : palette.highlight,
      style === 'spotlight' ? 0.32 : 0.22
    );
    this.glow(ctx, crest.cx, crest.cy, auraR * 0.65, palette.primary, 0.24);
    ctx.restore();

    if (!logo) {
      // Clean fallback vector shield if an external image fails CORS
      const s = Math.min(crest.drawW, crest.drawH) * 0.42;
      ctx.save();
      ctx.translate(crest.cx, crest.cy);
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 32;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s * 0.85, -s * 0.65);
      ctx.lineTo(s * 0.85, s * 0.15);
      ctx.quadraticCurveTo(s * 0.82, s * 0.78, 0, s);
      ctx.quadraticCurveTo(-s * 0.82, s * 0.78, -s * 0.85, s * 0.15);
      ctx.lineTo(-s * 0.85, -s * 0.65);
      ctx.closePath();
      ctx.fillStyle = palette.mid;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = palette.highlight;
      ctx.stroke();
      ctx.restore();
      return;
    }

    const x = Math.round(crest.cx - crest.drawW / 2);
    const y = Math.round(crest.cy - crest.drawH / 2);

    // Crisp elevated shadow directly on the artwork—no white circle or outer ring
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.54)';
    ctx.shadowBlur = 44;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 16;
    ctx.drawImage(logo, x, y, crest.drawW, crest.drawH);
    ctx.restore();

    // Subtle crisp edge lift so dark crest outlines stay defined on dark club posters
    ctx.save();
    ctx.shadowColor = this.hexToRgba(palette.highlight, 0.18);
    ctx.shadowBlur = 18;
    ctx.drawImage(logo, x, y, crest.drawW, crest.drawH);
    ctx.restore();
  }

  // =========================================================================
  // CLUB-NATIVE TYPOGRAPHY & EXACT OPTICAL CENTERING
  // =========================================================================

  private measureTrackedText(ctx: CanvasRenderingContext2D, text: string, trackingPx: number): number {
    if (!text) return 0;
    if (Math.abs(trackingPx) < 0.05) {
      return ctx.measureText(text).width;
    }
    let total = 0;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      total += ctx.measureText(chars[i]).width;
      if (i < chars.length - 1) total += trackingPx;
    }
    return total;
  }

  private drawTrackedCenteredText(
    ctx: CanvasRenderingContext2D,
    text: string,
    cx: number,
    y: number,
    trackingPx: number,
    mode: 'fill' | 'stroke' = 'fill'
  ): void {
    if (!text) return;
    const prevAlign = ctx.textAlign;
    if (Math.abs(trackingPx) < 0.05) {
      ctx.textAlign = 'center';
      if (mode === 'stroke') ctx.strokeText(text, cx, y);
      else ctx.fillText(text, cx, y);
      ctx.textAlign = prevAlign;
      return;
    }

    const totalW = this.measureTrackedText(ctx, text, trackingPx);
    let cursorX = cx - totalW / 2;
    ctx.textAlign = 'left';

    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (mode === 'stroke') ctx.strokeText(ch, cursorX, y);
      else ctx.fillText(ch, cursorX, y);
      cursorX += ctx.measureText(ch).width + trackingPx;
    }
    ctx.textAlign = prevAlign;
  }

  private drawClubTypography(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    club: any,
    crest: CrestPlacement,
    palette: ClubColorPalette,
    style: WallpaperStyleId,
    format: WallpaperFormat
  ): void {
    const isModernSans = style === 'minimal' || style === 'duotone' || style === 'tactical';
    const fontFamily = isModernSans ? '"Montserrat", sans-serif' : '"Oswald", sans-serif';
    const weight = isModernSans ? 800 : 700;
    const letterSpacingRatio = isModernSans ? 0.025 : 0.05;
    const maxFontSize = format === 'desktop' ? (isModernSans ? 76 : 86) : isModernSans ? 86 : 98;
    const minFontSize = format === 'desktop' ? 38 : 42;
    const displayName = (club.club_name || '').toUpperCase();

    const layout = fitClubTypography({
      name: displayName,
      cityCountry: club.city_country,
      canvasWidth: w,
      canvasHeight: h,
      format,
      crestBottomY: crest.bottomY,
      letterSpacingRatio,
      maxFontSize,
      minFontSize,
      measureAtSize: (size, txt, tracking) => {
        ctx.font = `${weight} ${size}px ${fontFamily}`;
        return this.measureTrackedText(ctx, txt, tracking);
      },
    });

    ctx.save();

    // Soft calibrated scrim behind lower typography zone for effortless AA contrast
    const scrimTop = Math.max(crest.bottomY + 12, layout.firstBaselineY - layout.fontSize - 110);
    const scrim = ctx.createLinearGradient(0, scrimTop, 0, h);
    scrim.addColorStop(0, 'rgba(0,0,0,0)');
    scrim.addColorStop(0.55, 'rgba(0,0,0,0.44)');
    scrim.addColorStop(1, 'rgba(0,0,0,0.68)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, scrimTop, w, h - scrimTop);

    ctx.textBaseline = 'alphabetic';
    ctx.font = `${weight} ${layout.fontSize}px ${fontFamily}`;

    const cx = w / 2;
    const yStart = layout.firstBaselineY;
    const yEnd = yStart + (layout.lines.length - 1) * layout.lineHeight;

    // Accent bar above title for editorial / tactical / duotone
    if (style === 'duotone' || style === 'tactical' || style === 'sash') {
      const ruleW = 72;
      ctx.fillStyle = style === 'sash' ? palette.secondary : palette.highlight;
      ctx.fillRect(cx - ruleW / 2, yStart - layout.fontSize - 18, ruleW, 4);
    }

    // Crisp drop shadow + main title fill
    ctx.shadowColor = 'rgba(0, 0, 0, 0.58)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetY = 6;

    if (style === 'champions') {
      const metal = ctx.createLinearGradient(0, yStart - layout.fontSize, 0, yEnd + 10);
      metal.addColorStop(0, '#ffffff');
      metal.addColorStop(0.52, palette.metallic);
      metal.addColorStop(1, mixHexColors(palette.metallic, palette.highlight, 0.35));
      ctx.fillStyle = metal;
    } else if (style === 'heritage') {
      const sheen = ctx.createLinearGradient(0, yStart - layout.fontSize, 0, yEnd + 8);
      sheen.addColorStop(0, '#ffffff');
      sheen.addColorStop(1, mixHexColors('#ffffff', palette.highlight, 0.25));
      ctx.fillStyle = sheen;
    } else {
      ctx.fillStyle = '#ffffff';
    }

    layout.lines.forEach((line, idx) => {
      this.drawTrackedCenteredText(
        ctx,
        line,
        cx,
        yStart + idx * layout.lineHeight,
        layout.letterSpacingPx,
        'fill'
      );
    });

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Clean architectural hairline divider between Club Name and City/Country
    if (layout.subtitleText) {
      const divHalf = Math.min(180, Math.max(96, layout.blockWidth * 0.28));
      const divGrad = ctx.createLinearGradient(cx - divHalf, 0, cx + divHalf, 0);
      const accentColor = style === 'champions' ? palette.metallic : palette.highlight;
      divGrad.addColorStop(0, 'rgba(255,255,255,0)');
      divGrad.addColorStop(0.5, this.hexToRgba(accentColor, 0.78));
      divGrad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = divGrad;
      ctx.fillRect(cx - divHalf, layout.dividerY, divHalf * 2, 2);

      // Location subtitle
      ctx.font = `600 ${layout.subtitleFontSize}px "Inter", sans-serif`;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle =
        style === 'champions'
          ? this.hexToRgba(palette.metallic, 0.95)
          : 'rgba(255, 255, 255, 0.92)';
      this.drawTrackedCenteredText(ctx, layout.subtitleText, cx, layout.subtitleY, 4.2, 'fill');
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    }

    ctx.restore();
  }

  // =========================================================================
  // 9 PROFESSIONAL CLUB-NATIVE WALLPAPER BACKGROUNDS
  // =========================================================================

  // 1) MATCHDAY: Stadium floodlight beams, subtle turf arcs, deep club sky
  private drawMatchdayBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, p.ink);
    bg.addColorStop(0.45, p.dark);
    bg.addColorStop(1, p.ink);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle pitch markings in lower half
    ctx.save();
    ctx.strokeStyle = this.hexToRgba(p.highlight, 0.09);
    ctx.lineWidth = 2;
    const pitchCy = format === 'desktop' ? h * 0.42 : h * 0.44;
    const pitchR = Math.min(w, h) * 0.34;
    ctx.beginPath();
    ctx.arc(w / 2, pitchCy, pitchR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, pitchCy);
    ctx.lineTo(w, pitchCy);
    ctx.stroke();

    // Concentric tactical arc
    ctx.strokeStyle = this.hexToRgba(p.primary, 0.14);
    ctx.beginPath();
    ctx.arc(w / 2, pitchCy, pitchR * 1.38, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Stadium floodlight volumetric beams from upper corners
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const beams = [
      { sx: w * 0.12, tx: w * 0.44, spread: 240, a: 0.24 },
      { sx: w * 0.88, tx: w * 0.56, spread: 240, a: 0.24 },
      { sx: w * 0.3, tx: w * 0.5, spread: 190, a: 0.14 },
      { sx: w * 0.7, tx: w * 0.5, spread: 190, a: 0.14 },
    ];
    for (const b of beams) {
      const g = ctx.createLinearGradient(b.sx, 0, b.tx, h * 0.78);
      g.addColorStop(0, this.hexToRgba(p.highlight, b.a));
      g.addColorStop(0.55, this.hexToRgba(p.primary, b.a * 0.5));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(b.sx - 28, -10);
      ctx.lineTo(b.sx + 28, -10);
      ctx.lineTo(b.tx + b.spread, h * 0.82);
      ctx.lineTo(b.tx - b.spread, h * 0.82);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 2) HERITAGE: Modern vertical club kit stripes with fine woven jersey texture
  private drawHeritageBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, 0, w, h);

    const stripeCount = format === 'desktop' ? 11 : 7;
    const stripeW = w / stripeCount;

    for (let i = 0; i < stripeCount; i++) {
      const isPrimary = i % 2 === 0;
      const x = i * stripeW;
      const sg = ctx.createLinearGradient(x, 0, x + stripeW, h);
      if (isPrimary) {
        sg.addColorStop(0, mixHexColors(p.primary, p.dark, 0.28));
        sg.addColorStop(0.5, mixHexColors(p.primary, p.dark, 0.42));
        sg.addColorStop(1, p.ink);
      } else {
        sg.addColorStop(0, p.dark);
        sg.addColorStop(0.5, p.ink);
        sg.addColorStop(1, p.ink);
      }
      ctx.fillStyle = sg;
      ctx.fillRect(x, 0, stripeW + 1, h);

      // Subtle pinstripe trim between kit bands
      ctx.fillStyle = this.hexToRgba(p.secondary, isPrimary ? 0.16 : 0.06);
      ctx.fillRect(x, 0, 2, h);
    }

    // Fine diagonal woven jersey micro-lines
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.025)';
    ctx.lineWidth = 2;
    const step = 14;
    for (let d = -h; d < w + h; d += step) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + h * 0.35, h);
      ctx.stroke();
    }
    ctx.restore();

    // Soft center satin sheen
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    this.glow(ctx, w * 0.5, h * 0.36, Math.max(w, h) * 0.48, p.primary, 0.22);
    ctx.restore();
  }

  // 3) CLUB SASH: Iconic diagonal club band with sharp secondary trim
  private drawSashBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, p.dark);
    bg.addColorStop(1, p.ink);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w / 2;
    const cy = format === 'desktop' ? h * 0.37 : h * 0.395;
    const bandWidth = format === 'desktop' ? 270 : 250;
    const diagLen = Math.hypot(w, h) * 1.4;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.62);

    // Subtle secondary outer trim lines
    ctx.fillStyle = this.hexToRgba(p.secondary, 0.32);
    ctx.fillRect(-diagLen / 2, -bandWidth / 2 - 14, diagLen, 6);
    ctx.fillRect(-diagLen / 2, bandWidth / 2 + 8, diagLen, 6);

    // Main club sash gradient
    const sashGrad = ctx.createLinearGradient(-diagLen / 3, -bandWidth / 2, diagLen / 3, bandWidth / 2);
    sashGrad.addColorStop(0, mixHexColors(p.primary, p.dark, 0.35));
    sashGrad.addColorStop(0.5, p.primary);
    sashGrad.addColorStop(1, mixHexColors(p.primary, p.ink, 0.4));
    ctx.fillStyle = sashGrad;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 40;
    ctx.fillRect(-diagLen / 2, -bandWidth / 2, diagLen, bandWidth);

    // Satin highlight along upper edge of sash
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(-diagLen / 2, -bandWidth / 2, diagLen, 3);
    ctx.restore();
  }

  // 4) TACTICAL PITCH: Clean architectural football pitch geometry
  private drawTacticalBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    const bg = ctx.createRadialGradient(w / 2, h * 0.38, 0, w / 2, h * 0.45, Math.max(w, h) * 0.85);
    bg.addColorStop(0, p.mid);
    bg.addColorStop(0.55, p.dark);
    bg.addColorStop(1, p.ink);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    const pad = format === 'desktop' ? 76 : 64;
    ctx.strokeStyle = this.hexToRgba(p.highlight, 0.14);
    ctx.lineWidth = 2;

    // Touchlines
    ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    const midY = format === 'desktop' ? h * 0.37 : h * 0.395;
    ctx.beginPath();
    ctx.moveTo(pad, midY);
    ctx.lineTo(w - pad, midY);
    ctx.stroke();

    // Center circle & spot
    const r = Math.min(w, h) * 0.22;
    ctx.beginPath();
    ctx.arc(w / 2, midY, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = this.hexToRgba(p.highlight, 0.22);
    ctx.beginPath();
    ctx.arc(w / 2, midY, 5, 0, Math.PI * 2);
    ctx.fill();

    // Top penalty box & arc
    const boxW = Math.min(w - pad * 2.4, format === 'desktop' ? 620 : 520);
    const boxH = format === 'desktop' ? 140 : 210;
    ctx.strokeRect(w / 2 - boxW / 2, pad, boxW, boxH);
    ctx.strokeRect(w / 2 - boxW * 0.25, pad, boxW * 0.5, boxH * 0.4);

    // Subtle dot matrix grid for tactical precision
    ctx.fillStyle = this.hexToRgba('#ffffff', 0.06);
    const gap = 48;
    for (let x = pad + gap; x < w - pad; x += gap) {
      for (let y = pad + gap; y < h - pad; y += gap) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  }

  // 5) DUOTONE POSTER: Crisp asymmetric Swiss editorial club split
  private drawDuotoneBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    // Base dark canvas
    ctx.fillStyle = p.ink;
    ctx.fillRect(0, 0, w, h);

    // Asymmetric geometric primary block behind top/upper-left
    ctx.save();
    ctx.beginPath();
    if (format === 'desktop') {
      ctx.moveTo(0, 0);
      ctx.lineTo(w * 0.64, 0);
      ctx.lineTo(w * 0.42, h);
      ctx.lineTo(0, h);
    } else {
      ctx.moveTo(0, 0);
      ctx.lineTo(w, 0);
      ctx.lineTo(w, h * 0.46);
      ctx.lineTo(0, h * 0.6);
    }
    ctx.closePath();

    const g = ctx.createLinearGradient(0, 0, w * 0.7, h * 0.65);
    g.addColorStop(0, mixHexColors(p.primary, p.dark, 0.15));
    g.addColorStop(1, mixHexColors(p.primary, p.ink, 0.45));
    ctx.fillStyle = g;
    ctx.fill();

    // Razor-sharp secondary accent seam
    ctx.strokeStyle = this.hexToRgba(p.secondary, 0.72);
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (format === 'desktop') {
      ctx.moveTo(w * 0.64, 0);
      ctx.lineTo(w * 0.42, h);
    } else {
      ctx.moveTo(w, h * 0.46);
      ctx.lineTo(0, h * 0.6);
    }
    ctx.stroke();
    ctx.restore();

    // Subtle architectural halftone dot band on lower right
    ctx.save();
    ctx.fillStyle = this.hexToRgba(p.highlight, 0.08);
    const step = 28;
    for (let x = w * 0.55; x < w - 40; x += step) {
      for (let y = h * 0.55; y < h - 40; y += step) {
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 6) TUNNEL SPOTLIGHT: Focused dramatic overhead spotlight & pitch reflection
  private drawSpotlightBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, p.dark);
    bg.addColorStop(0.55, p.ink);
    bg.addColorStop(1, p.dark);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const crestY = format === 'desktop' ? h * 0.37 : h * 0.395;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Overhead spotlight cone
    const cone = ctx.createLinearGradient(w / 2, 0, w / 2, crestY + 340);
    cone.addColorStop(0, this.hexToRgba(p.highlight, 0.34));
    cone.addColorStop(0.5, this.hexToRgba(p.primary, 0.22));
    cone.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 90, -10);
    ctx.lineTo(w / 2 + 90, -10);
    ctx.lineTo(w / 2 + (format === 'desktop' ? 460 : 390), crestY + 340);
    ctx.lineTo(w / 2 - (format === 'desktop' ? 460 : 390), crestY + 340);
    ctx.closePath();
    ctx.fill();

    // Stage floor pool below crest
    const floorY = crestY + (format === 'desktop' ? 200 : 255);
    const rx = format === 'desktop' ? 440 : 360;
    ctx.save();
    ctx.translate(w / 2, floorY);
    ctx.scale(1, 0.22);
    this.glow(ctx, 0, 0, rx, p.primary, 0.35);
    ctx.restore();
    ctx.restore();
  }

  // 7) CHAMPIONS SLATE: Brushed dark obsidian with metallic crest geometry
  private drawChampionsBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, p.dark);
    bg.addColorStop(0.5, mixHexColors(p.ink, p.dark, 0.45));
    bg.addColorStop(1, p.ink);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle diagonal metallic light sweep
    ctx.save();
    const sheen = ctx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.06)');
    sheen.addColorStop(0.35, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.7, 'rgba(255,255,255,0.03)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);

    // Architectural diamond framing lines in metallic club accent
    const cx = w / 2;
    const cy = format === 'desktop' ? h * 0.37 : h * 0.395;
    const r = format === 'desktop' ? 270 : 320;
    ctx.strokeStyle = this.hexToRgba(p.metallic, 0.24);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.stroke();

    // Inset outer hairline border
    const inset = format === 'desktop' ? 46 : 42;
    ctx.strokeStyle = this.hexToRgba(p.metallic, 0.2);
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    ctx.restore();
  }

  // 8) CHEVRON KIT: Contemporary sportswear geometric chevron weave
  private drawChevronBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat,
    useCustomColors: boolean
  ): void {
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, p.dark);
    bg.addColorStop(1, p.ink);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const stepY = format === 'desktop' ? 92 : 110;
    const depth = format === 'desktop' ? 180 : 210;

    ctx.save();
    for (let y = -depth; y < h + depth; y += stepY) {
      const idx = Math.round((y + depth) / stepY);
      ctx.beginPath();
      ctx.moveTo(0, y + depth);
      ctx.lineTo(w / 2, y);
      ctx.lineTo(w, y + depth);
      ctx.lineTo(w, y + depth + stepY * 0.56);
      ctx.lineTo(w / 2, y + stepY * 0.56);
      ctx.lineTo(0, y + depth + stepY * 0.56);
      ctx.closePath();

      const tone = idx % 2 === 0 ? p.primary : p.mid;
      const fillOpacity = useCustomColors
        ? idx % 3 === 0
          ? 0.72
          : 0.48
        : idx % 3 === 0
          ? 0.26
          : 0.14;
      ctx.fillStyle = this.hexToRgba(tone, fillOpacity);
      ctx.fill();

      ctx.strokeStyle = this.hexToRgba(p.highlight, 0.08);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 9) STUDIO MINIMAL: Pure editorial framing with subtle tonal gradient
  private drawMinimalBackground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    p: ClubColorPalette,
    format: WallpaperFormat
  ): void {
    const bg = ctx.createRadialGradient(w / 2, h * 0.38, 0, w / 2, h * 0.42, Math.max(w, h) * 0.82);
    bg.addColorStop(0, mixHexColors(p.dark, p.primary, 0.22));
    bg.addColorStop(0.6, p.dark);
    bg.addColorStop(1, p.ink);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const inset = format === 'desktop' ? 56 : 52;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

    // Subtle corner ticks
    const tick = 18;
    ctx.strokeStyle = this.hexToRgba(p.highlight, 0.45);
    ctx.lineWidth = 2;
    const corners = [
      [inset, inset, 1, 1],
      [w - inset, inset, -1, 1],
      [inset, h - inset, 1, -1],
      [w - inset, h - inset, -1, -1],
    ];
    for (const [x, y, dx, dy] of corners) {
      ctx.beginPath();
      ctx.moveTo(x, y + dy * tick);
      ctx.lineTo(x, y);
      ctx.lineTo(x + dx * tick, y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
