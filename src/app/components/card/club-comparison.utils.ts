export type ComparableKind = 'club' | 'national-team';

export interface ComparableEntity {
  kind: ComparableKind;
  club_name: string;
  club_logo: string;
  city_country?: string;
  continent?: string;
  wiki_url?: string;
  isLegend?: boolean;
  isDefunct?: boolean;
  championYears?: number[];
}

export interface CrestColorSwatch {
  hex: string;
  family: string;
  label: string;
  share: number;
  rgb: [number, number, number];
}

export interface ClubCrestAnalysis {
  swatches: CrestColorSwatch[];
  brightness: number;
  saturation: number;
  aspectRatio: number;
  shapeLabel: 'Wide' | 'Square' | 'Tall';
  naturalWidth: number;
  naturalHeight: number;
  hasTransparency: boolean;
  status: 'ready' | 'unavailable';
}

export interface PaletteComparison {
  similarity: number;
  sharedFamilies: string[];
  verdict: string;
  brightnessDelta: number;
  saturationDelta: number;
}

export interface ComparisonMeta {
  leftKindLabel: string;
  rightKindLabel: string;
  leftOrigin: string;
  rightOrigin: string;
  sameCountry: boolean;
  sameCity: boolean;
  sameConfederation: boolean;
  originLabel: string;
  sameShape: boolean;
}

export const COLOR_FAMILY_META: Record<string, { label: string; hex: string }> = {
  red: { label: 'Red', hex: '#d62839' },
  orange: { label: 'Orange', hex: '#f28c28' },
  yellow: { label: 'Yellow', hex: '#f5d90a' },
  green: { label: 'Green', hex: '#2e9e4f' },
  skyblue: { label: 'Sky blue', hex: '#62b6e8' },
  blue: { label: 'Blue', hex: '#1f5fbf' },
  purple: { label: 'Purple', hex: '#7b3fa0' },
  white: { label: 'White', hex: '#ffffff' },
  black: { label: 'Black', hex: '#181b22' },
  gray: { label: 'Silver', hex: '#9aa3b2' },
};

export function comparisonEntityKey(item: Pick<ComparableEntity, 'kind' | 'club_name'> | null | undefined): string {
  if (!item) return '';
  return `${item.kind}::${item.club_name}`;
}

export function displayComparableName(name: string): string {
  return (name || '')
    .replace(/\s*\(defunct\)\s*/gi, '')
    .replace(/\s*-\s*defunct\s*/gi, '')
    .trim();
}

export function normalizeClubToComparable(
  club: any,
  opts?: { isLegend?: boolean; isDefunct?: boolean }
): ComparableEntity {
  const clubName = club?.club_name || '';
  return {
    kind: 'club',
    club_name: clubName,
    club_logo: club?.club_logo || '',
    city_country: club?.city_country || '',
    wiki_url: club?.wiki_url || '',
    isLegend: opts?.isLegend ?? Boolean(club?.isLegend),
    isDefunct: opts?.isDefunct ?? /defunct/i.test(clubName),
  };
}

export function normalizeNationalTeamToComparable(
  team: any,
  opts?: { championYears?: number[]; isDefunct?: boolean }
): ComparableEntity {
  const teamName = team?.club_name || '';
  return {
    kind: 'national-team',
    club_name: teamName,
    club_logo: team?.club_logo || '',
    continent: team?.continent || '',
    wiki_url: team?.wiki_url || '',
    championYears: opts?.championYears ?? team?.championYears ?? [],
    isDefunct: opts?.isDefunct ?? /defunct/i.test(teamName),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map(v => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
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
  const diff = max - min;

  if (diff !== 0) {
    s = diff / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case rn:
        h = ((gn - bn) / diff) % 6;
        break;
      case gn:
        h = (bn - rn) / diff + 2;
        break;
      case bn:
        h = (rn - gn) / diff + 4;
        break;
    }
    h *= 60;
    if (h < 0) h += 360;
  }

  return { h, s, l };
}

export function classifyHslFamily(h: number, s: number, l: number): string {
  if (l < 0.14) return 'black';
  if (l < 0.22 && s < 0.24) return 'black';
  if (l > 0.9 || (l > 0.82 && s < 0.18)) return 'white';
  if (s < 0.14) {
    if (l < 0.28) return 'black';
    if (l > 0.78) return 'white';
    return 'gray';
  }
  if (h < 14 || h >= 346) return 'red';
  if (h < 42) return 'orange';
  if (h < 68) return 'yellow';
  if (h < 162) return 'green';
  if (h < 205) return l < 0.28 ? 'blue' : 'skyblue';
  if (h < 258) return l > 0.62 ? 'skyblue' : 'blue';
  if (h < 332) return 'purple';
  return 'red';
}

export function colorDistance(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  const rMean = (a[0] + b[0]) / 2;
  const weightR = 2 + rMean / 256;
  const weightG = 4;
  const weightB = 2 + (255 - rMean) / 256;
  const maxDist = Math.sqrt(weightR * 255 * 255 + weightG * 255 * 255 + weightB * 255 * 255);
  return Math.sqrt(weightR * dr * dr + weightG * dg * dg + weightB * db * db) / maxDist;
}

export function classifyCrestShape(width: number, height: number): {
  aspectRatio: number;
  shapeLabel: 'Wide' | 'Square' | 'Tall';
} {
  if (!width || !height) return { aspectRatio: 1, shapeLabel: 'Square' };
  const ratio = Math.round((width / height) * 100) / 100;
  if (ratio >= 1.16) return { aspectRatio: ratio, shapeLabel: 'Wide' };
  if (ratio <= 0.86) return { aspectRatio: ratio, shapeLabel: 'Tall' };
  return { aspectRatio: ratio, shapeLabel: 'Square' };
}

export function comparePalettes(
  left: ClubCrestAnalysis | null,
  right: ClubCrestAnalysis | null
): PaletteComparison | null {
  if (
    !left ||
    !right ||
    left.status !== 'ready' ||
    right.status !== 'ready' ||
    !left.swatches.length ||
    !right.swatches.length
  ) {
    return null;
  }

  const leftFamilies = new Set(left.swatches.map(s => s.family));
  const rightFamilies = new Set(right.swatches.map(s => s.family));
  const sharedFamilies = [...leftFamilies].filter(f => rightFamilies.has(f));

  let weightedSim = 0;
  let totalWeight = 0;
  for (const a of left.swatches) {
    let best = 0;
    for (const b of right.swatches) {
      const sim = Math.max(0, 1 - colorDistance(a.rgb, b.rgb));
      if (sim > best) best = sim;
    }
    const weight = Math.max(1, a.share);
    weightedSim += best * weight;
    totalWeight += weight;
  }

  const reverseSim = right.swatches.reduce(
    (acc, b) => {
      const best = left.swatches.length
        ? Math.max(...left.swatches.map(a => Math.max(0, 1 - colorDistance(a.rgb, b.rgb))))
        : 0;
      const weight = Math.max(1, b.share);
      return { sum: acc.sum + best * weight, weight: acc.weight + weight };
    },
    { sum: 0, weight: 0 }
  );

  const avgRgbSim =
    totalWeight && reverseSim.weight
      ? (weightedSim / totalWeight + reverseSim.sum / reverseSim.weight) / 2
      : 0;

  const unionSize = new Set([...leftFamilies, ...rightFamilies]).size || 1;
  const familyOverlap = sharedFamilies.length / unionSize;
  const similarity = Math.round(
    Math.max(0, Math.min(100, (avgRgbSim * 0.65 + familyOverlap * 0.35) * 100))
  );

  let verdict = 'Bold visual contrast';
  if (similarity >= 78) verdict = 'Near-matching palette';
  else if (similarity >= 58) verdict = 'Shared identity colors';
  else if (similarity >= 38) verdict = 'Balanced contrast';

  return {
    similarity,
    sharedFamilies,
    verdict,
    brightnessDelta: Math.abs(left.brightness - right.brightness),
    saturationDelta: Math.abs(left.saturation - right.saturation),
  };
}

export function splitCityCountry(value: string): { city: string; country: string } {
  const parts = (value || '').split(',');
  if (parts.length <= 1) {
    return { city: (parts[0] || '').trim(), country: '' };
  }
  return {
    city: parts[0].trim(),
    country: parts.slice(1).join(',').trim(),
  };
}

export function buildComparisonMeta(
  left: ComparableEntity,
  right: ComparableEntity,
  leftAnalysis: ClubCrestAnalysis | null,
  rightAnalysis: ClubCrestAnalysis | null
): ComparisonMeta {
  const leftKindLabel = left.kind === 'national-team' ? 'National Team' : 'Club';
  const rightKindLabel = right.kind === 'national-team' ? 'National Team' : 'Club';

  const leftParsed = splitCityCountry(left.city_country || '');
  const rightParsed = splitCityCountry(right.city_country || '');

  const leftOrigin =
    left.kind === 'national-team'
      ? left.continent || 'National Team'
      : leftParsed.country || leftParsed.city || 'Unknown';
  const rightOrigin =
    right.kind === 'national-team'
      ? right.continent || 'National Team'
      : rightParsed.country || rightParsed.city || 'Unknown';

  const sameCountry =
    left.kind === 'club' &&
    right.kind === 'club' &&
    Boolean(leftParsed.country && rightParsed.country) &&
    leftParsed.country.toLowerCase() === rightParsed.country.toLowerCase();

  const sameCity =
    sameCountry &&
    Boolean(leftParsed.city && rightParsed.city) &&
    leftParsed.city.toLowerCase() === rightParsed.city.toLowerCase();

  const sameConfederation =
    left.kind === 'national-team' &&
    right.kind === 'national-team' &&
    Boolean(left.continent && right.continent) &&
    (left.continent || '').toLowerCase() === (right.continent || '').toLowerCase();

  const matchesClubAndNation = (() => {
    if (left.kind === right.kind) return false;
    const club = left.kind === 'club' ? leftParsed : rightParsed;
    const nation = left.kind === 'national-team' ? left : right;
    const nationClean = displayComparableName(nation.club_name).toLowerCase();
    const clubCountry = club.country.toLowerCase();
    if (!clubCountry || !nationClean) return false;
    return (
      clubCountry === nationClean ||
      (clubCountry === 'brazil' && nationClean === 'brasil') ||
      (clubCountry === 'united states' && nationClean === 'usa')
    );
  })();

  let originLabel = 'International matchup';
  if (left.kind !== right.kind) {
    originLabel = matchesClubAndNation ? 'Club vs Home Nation' : 'Club vs National Team';
  } else if (left.kind === 'national-team') {
    originLabel = sameConfederation ? `${left.continent} derby` : 'Intercontinental clash';
  } else if (sameCity) {
    originLabel = 'Same city derby';
  } else if (sameCountry) {
    originLabel = 'Same country rivals';
  }

  const sameShape = Boolean(
    leftAnalysis?.status === 'ready' &&
      rightAnalysis?.status === 'ready' &&
      leftAnalysis.shapeLabel === rightAnalysis.shapeLabel
  );

  return {
    leftKindLabel,
    rightKindLabel,
    leftOrigin,
    rightOrigin,
    sameCountry,
    sameCity,
    sameConfederation,
    originLabel,
    sameShape,
  };
}

export function describeLevel(value: number, labels: [string, string, string]): string {
  if (value >= 65) return labels[2];
  if (value >= 35) return labels[1];
  return labels[0];
}
