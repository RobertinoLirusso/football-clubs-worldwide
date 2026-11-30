export type WallpaperFormat = 'mobile' | 'desktop';

export type WallpaperStyleId =
  | 'matchday'
  | 'heritage'
  | 'sash'
  | 'tactical'
  | 'duotone'
  | 'spotlight'
  | 'champions'
  | 'chevron'
  | 'minimal';

export interface WallpaperStyleOption {
  value: WallpaperStyleId;
  label: string;
  iconClass: string;
  description: string;
}

export const WALLPAPER_STYLE_OPTIONS: WallpaperStyleOption[] = [
  {
    value: 'matchday',
    label: 'Matchday',
    iconClass: 'fa-solid fa-futbol',
    description: 'Stadium floodlights, night pitch atmosphere and subtle turf lines.',
  },
  {
    value: 'heritage',
    label: 'Heritage',
    iconClass: 'fa-solid fa-shirt',
    description: 'Tailored vertical club kit stripes with fine fabric sheen.',
  },
  {
    value: 'sash',
    label: 'Club Sash',
    iconClass: 'fa-solid fa-slash',
    description: 'Iconic diagonal club sash with dual-tone trim behind the crest.',
  },
  {
    value: 'tactical',
    label: 'Tactical',
    iconClass: 'fa-solid fa-chess-board',
    description: 'Precision pitch blueprint with penalty-box and center-circle geometry.',
  },
  {
    value: 'duotone',
    label: 'Duotone',
    iconClass: 'fa-solid fa-layer-group',
    description: 'Asymmetric Swiss matchday poster split in club primary and accent tones.',
  },
  {
    value: 'spotlight',
    label: 'Tunnel',
    iconClass: 'fa-solid fa-sun',
    description: 'Overhead tunnel spotlight with dramatic stage depth and floor reflection.',
  },
  {
    value: 'champions',
    label: 'Champions',
    iconClass: 'fa-solid fa-trophy',
    description: 'Dark brushed slate with metallic crest accents and championship rules.',
  },
  {
    value: 'chevron',
    label: 'Chevron',
    iconClass: 'fa-solid fa-angles-up',
    description: 'Modern kinetic third-kit chevron pattern shaded in club colors.',
  },
  {
    value: 'minimal',
    label: 'Minimal',
    iconClass: 'fa-solid fa-shield-halved',
    description: 'Architectural club framing with generous negative space and clean type.',
  },
];

export interface ClubColorPalette {
  primary: string;
  secondary: string;
  dark: string;
  ink: string;
  mid: string;
  highlight: string;
  metallic: string;
}

export interface CrestPlacement {
  cx: number;
  cy: number;
  drawW: number;
  drawH: number;
  bottomY: number;
}

export interface BalancedLinesResult {
  lines: string[];
  maxLineWidth: number;
  fits: boolean;
}

export interface ClubTextBlockLayout {
  fontSize: number;
  lineHeight: number;
  letterSpacingPx: number;
  lines: string[];
  blockWidth: number;
  firstBaselineY: number;
  dividerY: number;
  subtitleY: number;
  subtitleText: string;
  subtitleFontSize: number;
  blockBottomY: number;
}

export function cleanClubNameForWallpaper(name: string): string {
  return (name || '')
    .replace(/\s*\(defunct\)\s*/gi, '')
    .replace(/\s*-\s*defunct\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function formatClubSubtitle(cityCountry?: string): string {
  const raw = (cityCountry || '').trim();
  if (!raw) return '';
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.join(' · ').toUpperCase();
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full || '1e3a5f', 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  );
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / d) % 6;
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      case bn:
        h = (rn - gn) / d + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.max(0, Math.min(1, s));
  const light = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * light - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = light - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) {
    r = c;
    g = x;
  } else if (hue < 120) {
    r = x;
    g = c;
  } else if (hue < 180) {
    g = c;
    b = x;
  } else if (hue < 240) {
    g = x;
    b = c;
  } else if (hue < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function mixHexColors(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const clamped = Math.max(0, Math.min(1, t));
  return rgbToHex(
    A.r + (B.r - A.r) * clamped,
    A.g + (B.g - A.g) * clamped,
    A.b + (B.b - A.b) * clamped
  );
}

export function buildClubColorPalette(primaryHex: string, secondaryHex?: string): ClubColorPalette {
  const { r, g, b } = hexToRgb(primaryHex);
  const { h, s, l } = rgbToHsl(r, g, b);
  const sat = Math.max(0.45, Math.min(0.92, s || 0.55));

  const primary = hslToHex(h, sat, Math.min(0.54, Math.max(0.36, l)));
  const dark = hslToHex(h, Math.min(sat, 0.58), 0.11);
  const ink = hslToHex(h, Math.min(sat * 0.65, 0.4), 0.055);
  const mid = hslToHex(h, sat * 0.85, 0.24);
  const highlight = hslToHex(h, Math.min(0.95, sat * 0.9), 0.76);

  let secondary = secondaryHex;
  if (!secondary) {
    // Complementary metallic/light accent harmonizing with club hue
    secondary = hslToHex(h + 32, Math.min(0.85, sat * 0.85), 0.62);
  }

  // Warm gold/silver metallic highlight tinted very slightly toward the club's identity
  const metallic = mixHexColors('#e8d5a3', highlight, 0.25);

  return {
    primary,
    secondary,
    dark,
    ink,
    mid,
    highlight,
    metallic,
  };
}

/**
 * Places the crest directly on the wallpaper without a surrounding circle.
 * Uses visual-area normalization so narrow shields and wide crests feel balanced.
 */
export function computeCrestPlacement(
  logoWidth: number,
  logoHeight: number,
  canvasWidth: number,
  canvasHeight: number,
  format: WallpaperFormat
): CrestPlacement {
  const safeW = Math.max(1, logoWidth);
  const safeH = Math.max(1, logoHeight);
  const maxBox = format === 'desktop' ? 350 : 450;
  const targetArea = format === 'desktop' ? 280 * 280 : 350 * 350;

  const fitScale = Math.min(maxBox / safeW, maxBox / safeH);
  const areaScale = Math.sqrt(targetArea / (safeW * safeH));
  const scale = Math.min(fitScale, areaScale * 1.15);

  const drawW = Math.round(safeW * scale);
  const drawH = Math.round(safeH * scale);
  const cx = Math.round(canvasWidth / 2);
  const cy = Math.round(format === 'desktop' ? canvasHeight * 0.37 : canvasHeight * 0.395);

  return {
    cx,
    cy,
    drawW,
    drawH,
    bottomY: Math.round(cy + drawH / 2),
  };
}

/**
 * Balances words across up to `maxLines` lines instead of greedy wrapping,
 * preventing single orphaned words on the trailing line.
 */
export function balanceTextLines(
  text: string,
  maxLines: number,
  measureWidth: (s: string) => number,
  maxWidth: number
): BalancedLinesResult {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return { lines: [''], maxLineWidth: 0, fits: true };
  }

  const singleWidth = measureWidth(words.join(' '));
  if (singleWidth <= maxWidth || words.length === 1 || maxLines <= 1) {
    return {
      lines: [words.join(' ')],
      maxLineWidth: singleWidth,
      fits: singleWidth <= maxWidth,
    };
  }

  if (maxLines === 2 || words.length <= 3) {
    let bestSplit: string[] | null = null;
    let bestScore = Infinity;

    for (let i = 1; i < words.length; i++) {
      const l1 = words.slice(0, i).join(' ');
      const l2 = words.slice(i).join(' ');
      const w1 = measureWidth(l1);
      const w2 = measureWidth(l2);
      if (w1 <= maxWidth && w2 <= maxWidth) {
        const balanceDelta = Math.abs(w1 - w2);
        const orphanPenalty = words.length - i === 1 && words.length >= 4 ? 120 : 0;
        const score = balanceDelta + orphanPenalty;
        if (score < bestScore) {
          bestScore = score;
          bestSplit = [l1, l2];
        }
      }
    }

    if (bestSplit) {
      const wMax = Math.max(...bestSplit.map(measureWidth));
      return { lines: bestSplit, maxLineWidth: wMax, fits: true };
    }
  }

  if (maxLines >= 3) {
    let best3: string[] | null = null;
    let bestScore = Infinity;

    for (let i = 1; i < words.length - 1; i++) {
      const l1 = words.slice(0, i).join(' ');
      const w1 = measureWidth(l1);
      if (w1 > maxWidth) break;

      for (let j = i + 1; j < words.length; j++) {
        const l2 = words.slice(i, j).join(' ');
        const l3 = words.slice(j).join(' ');
        const w2 = measureWidth(l2);
        const w3 = measureWidth(l3);
        if (w2 <= maxWidth && w3 <= maxWidth) {
          const avg = (w1 + w2 + w3) / 3;
          const variance = Math.abs(w1 - avg) + Math.abs(w2 - avg) + Math.abs(w3 - avg);
          if (variance < bestScore) {
            bestScore = variance;
            best3 = [l1, l2, l3];
          }
        }
      }
    }

    if (best3) {
      return {
        lines: best3,
        maxLineWidth: Math.max(...best3.map(measureWidth)),
        fits: true,
      };
    }
  }

  // Greedy fallback when text exceeds maxWidth even across maxLines
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (measureWidth(test) > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  const sliced = lines.slice(0, maxLines);
  const wMax = Math.max(...sliced.map(measureWidth), 0);
  return { lines: sliced, maxLineWidth: wMax, fits: wMax <= maxWidth && lines.length <= maxLines };
}

export interface FitClubTypographyParams {
  name: string;
  cityCountry?: string;
  canvasWidth: number;
  canvasHeight: number;
  format: WallpaperFormat;
  crestBottomY: number;
  letterSpacingRatio: number;
  maxFontSize: number;
  minFontSize: number;
  measureAtSize: (fontSizePx: number, text: string, trackingPx: number) => number;
}

export function fitClubTypography(params: FitClubTypographyParams): ClubTextBlockLayout {
  const {
    name,
    cityCountry,
    canvasWidth,
    canvasHeight,
    format,
    crestBottomY,
    letterSpacingRatio,
    maxFontSize,
    minFontSize,
    measureAtSize,
  } = params;

  const horizontalMargin = format === 'desktop' ? 220 : 128;
  const maxWidth = Math.min(canvasWidth - horizontalMargin, format === 'desktop' ? 1240 : 880);
  const crestGap = format === 'desktop' ? 68 : 94;
  const bottomSafeMargin = format === 'desktop' ? 88 : 168;
  const subtitleText = formatClubSubtitle(cityCountry);
  const subtitleFontSize = format === 'desktop' ? 32 : 34;
  const subBlockHeight = subtitleText ? (format === 'desktop' ? 84 : 98) : 20;

  const availableHeight = Math.max(150, canvasHeight - bottomSafeMargin - (crestBottomY + crestGap) - subBlockHeight);

  let chosenSize = minFontSize;
  let chosenResult: BalancedLinesResult = { lines: [name], maxLineWidth: 0, fits: false };

  // Prefer single line for compact names, up to 2 lines (or 3 if ultra-long name)
  const wordCount = name.trim().split(/\s+/).length;
  const allowedLines = wordCount >= 5 || name.length > 28 ? 3 : 2;

  for (let size = maxFontSize; size >= minFontSize; size -= 2) {
    const tracking = size * letterSpacingRatio;
    const lh = Math.round(size * 1.1);
    const maxLinesForHeight = Math.max(1, Math.min(allowedLines, Math.floor(availableHeight / lh)));

    // Try 1 line first at slightly relaxed fit, then balanced multi-line
    const res = balanceTextLines(
      name,
      maxLinesForHeight,
      (s) => measureAtSize(size, s, tracking),
      maxWidth
    );

    const totalTextH = res.lines.length * lh;
    if (res.fits && totalTextH <= availableHeight) {
      chosenSize = size;
      chosenResult = res;
      break;
    }
  }

  // Last-resort shrink if ultra-long name still didn't fit at minFontSize
  if (!chosenResult.fits) {
    for (let size = minFontSize; size >= 30; size -= 2) {
      const tracking = size * letterSpacingRatio;
      const lh = Math.round(size * 1.1);
      const res = balanceTextLines(
        name,
        3,
        (s) => measureAtSize(size, s, tracking),
        maxWidth
      );
      if (res.fits || size === 30) {
        chosenSize = size;
        chosenResult = res;
        break;
      }
    }
  }

  const lineHeight = Math.round(chosenSize * 1.1);
  const letterSpacingPx = chosenSize * letterSpacingRatio;
  const textBlockHeight = chosenResult.lines.length * lineHeight;
  const totalContentHeight = textBlockHeight + subBlockHeight;

  const minTopY = crestBottomY + crestGap;
  const maxTopY = canvasHeight - bottomSafeMargin - totalContentHeight;
  const centerTargetY = minTopY + Math.max(0, (maxTopY - minTopY) * 0.25);
  const blockTopY = Math.round(Math.max(minTopY, Math.min(maxTopY, centerTargetY)));

  const firstBaselineY = Math.round(blockTopY + chosenSize * 0.84);
  const lastBaselineY = firstBaselineY + (chosenResult.lines.length - 1) * lineHeight;
  const dividerY = Math.round(lastBaselineY + (format === 'desktop' ? 28 : 34));
  const subtitleY = Math.round(dividerY + (format === 'desktop' ? 42 : 48));

  return {
    fontSize: chosenSize,
    lineHeight,
    letterSpacingPx,
    lines: chosenResult.lines,
    blockWidth: chosenResult.maxLineWidth,
    firstBaselineY,
    dividerY,
    subtitleY,
    subtitleText,
    subtitleFontSize,
    blockBottomY: subtitleText ? subtitleY + 12 : lastBaselineY + 12,
  };
}
