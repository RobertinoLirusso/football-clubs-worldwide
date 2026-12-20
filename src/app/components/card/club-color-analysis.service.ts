import { Injectable } from '@angular/core';
import { CanvasImageService } from './canvas-image.service';
import {
  classifyCrestShape,
  classifyHslFamily,
  ClubCrestAnalysis,
  COLOR_FAMILY_META,
  CrestColorSwatch,
  rgbToHex,
  rgbToHsl,
} from './club-comparison.utils';

export interface ClubColorTarget {
  club_name: string;
  club_logo: string;
}

@Injectable({ providedIn: 'root' })
export class ClubColorAnalysisService {
  private paletteCache = new Map<string, ClubCrestAnalysis>();

  constructor(private canvasImages: CanvasImageService) {}

  async analyze(
    clubs: ClubColorTarget[],
    isCancelled: () => boolean,
    onColor: (clubName: string, colors: string[]) => void,
    onFailure: (clubName: string) => void,
    onBatchComplete: () => void
  ): Promise<void> {
    const batchSize = 8;

    for (let i = 0; i < clubs.length; i += batchSize) {
      if (isCancelled()) return;

      await Promise.all(
        clubs.slice(i, i + batchSize).map(async club => {
          try {
            const image = await this.canvasImages.loadImageForCanvas(club.club_logo);
            onColor(club.club_name, this.classifyColor(image));
          } catch {
            onFailure(club.club_name);
          }
        })
      );
      onBatchComplete();
    }
  }

  async extractCrestAnalysis(club: ClubColorTarget): Promise<ClubCrestAnalysis> {
    const cacheKey = `${club.club_name}::${club.club_logo}`;
    const cached = this.paletteCache.get(cacheKey);
    if (cached) return cached;

    try {
      const image = await this.canvasImages.loadImageForCanvas(club.club_logo);
      const analysis = this.analyzeImagePalette(image);
      this.paletteCache.set(cacheKey, analysis);
      return analysis;
    } catch {
      const fallback: ClubCrestAnalysis = {
        swatches: [],
        brightness: 0,
        saturation: 0,
        aspectRatio: 1,
        shapeLabel: 'Square',
        naturalWidth: 0,
        naturalHeight: 0,
        hasTransparency: false,
        status: 'unavailable',
      };
      this.paletteCache.set(cacheKey, fallback);
      return fallback;
    }
  }

  private analyzeImagePalette(image: HTMLImageElement): ClubCrestAnalysis {
    const naturalWidth = image.naturalWidth || image.width || 0;
    const naturalHeight = image.naturalHeight || image.height || 0;
    const { aspectRatio, shapeLabel } = classifyCrestShape(naturalWidth, naturalHeight);

    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0, size, size);

    const data = context.getImageData(0, 0, size, size).data;
    const familyBuckets = new Map<
      string,
      { count: number; r: number; g: number; b: number }
    >();

    let visiblePixels = 0;
    let transparentEdgePixels = 0;
    let edgePixels = 0;
    let sumL = 0;
    let sumS = 0;

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const idx = (y * size + x) * 4;
        const a = data[idx + 3];
        const isEdge = x < 3 || y < 3 || x >= size - 3 || y >= size - 3;
        if (isEdge) {
          edgePixels++;
          if (a < 180) transparentEdgePixels++;
        }
        if (a < 180) continue;

        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const { h, s, l } = rgbToHsl(r, g, b);
        const family = classifyHslFamily(h, s, l);

        visiblePixels++;
        sumL += l;
        sumS += s;

        const entry = familyBuckets.get(family) ?? { count: 0, r: 0, g: 0, b: 0 };
        entry.count++;
        entry.r += r;
        entry.g += g;
        entry.b += b;
        familyBuckets.set(family, entry);
      }
    }

    if (!visiblePixels) {
      return {
        swatches: [],
        brightness: 0,
        saturation: 0,
        aspectRatio,
        shapeLabel,
        naturalWidth,
        naturalHeight,
        hasTransparency: edgePixels > 0 && transparentEdgePixels / edgePixels > 0.2,
        status: 'unavailable',
      };
    }

    const sorted = [...familyBuckets.entries()]
      .filter(([, entry]) => entry.count / visiblePixels >= 0.04)
      .sort((a, b) => b[1].count - a[1].count)
      .slice(0, 4);

    const swatchTotal = sorted.reduce((acc, [, entry]) => acc + entry.count, 0) || visiblePixels;
    let allocated = 0;

    const swatches: CrestColorSwatch[] = sorted.map(([family, entry], idx) => {
      const avgR = Math.round(entry.r / entry.count);
      const avgG = Math.round(entry.g / entry.count);
      const avgB = Math.round(entry.b / entry.count);
      const rawShare = Math.round((entry.count / swatchTotal) * 100);
      const share =
        idx === sorted.length - 1 ? Math.max(1, 100 - allocated) : Math.max(1, rawShare);
      allocated += share;

      return {
        hex: rgbToHex(avgR, avgG, avgB),
        family,
        label: COLOR_FAMILY_META[family]?.label ?? family,
        share,
        rgb: [avgR, avgG, avgB],
      };
    });

    return {
      swatches,
      brightness: Math.round((sumL / visiblePixels) * 100),
      saturation: Math.round((sumS / visiblePixels) * 100),
      aspectRatio,
      shapeLabel,
      naturalWidth,
      naturalHeight,
      hasTransparency: edgePixels > 0 && transparentEdgePixels / edgePixels > 0.12,
      status: 'ready',
    };
  }

  private classifyColor(image: HTMLImageElement): string[] {
    const size = 48;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0, size, size);

    let data: Uint8ClampedArray;
    try {
      data = context.getImageData(0, 0, size, size).data;
    } catch {
      throw new Error('canvas-blocked');
    }

    const counts: Record<string, number> = {
      red: 0,
      orange: 0,
      yellow: 0,
      green: 0,
      skyblue: 0,
      blue: 0,
      purple: 0,
      white: 0,
      black: 0,
    };
    let total = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      total++;
      const { h, s, l } = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      const bucket = this.bucketColor(h, s, l);
      if (bucket) counts[bucket]++;
    }

    if (!total) return [];

    const minRatio = (name: string) =>
      name === 'black' || name === 'white' ? 0.22 : 0.14;

    return Object.entries(counts)
      .filter(([name, count]) => count / total >= minRatio(name))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);
  }

  private bucketColor(h: number, s: number, l: number): string | null {
    if (l < 0.1) return 'black';
    if (l < 0.18 && s < 0.22) return 'black';
    if (l > 0.92 || (l > 0.85 && s < 0.18)) return 'white';

    if (s < 0.16) {
      if (l < 0.22) return 'black';
      if (l > 0.8) return 'white';
      return null;
    }

    if (h < 12 || h >= 348) return 'red';
    if (h < 40) return 'orange';
    if (h < 68) return 'yellow';
    if (h < 160) return 'green';

    if (h < 205) return l < 0.28 ? 'blue' : 'skyblue';
    if (h < 255) return l > 0.6 ? 'skyblue' : 'blue';
    if (h < 330) return 'purple';
    return 'red';
  }
}
