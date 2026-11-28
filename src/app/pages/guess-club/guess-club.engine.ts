import { COUNTRY_FLAG_MAP } from '../../utils/country-flags';

export type EntryKind = 'club' | 'country';
export type RosterMode = 'mixed' | 'clubs' | 'countries';
export type GameFormat = 'arcade' | 'blitz';

export interface RawClubItem {
  club_name?: string;
  club_logo?: string;
  city_country?: string;
  wiki_url?: string;
}

export interface RawNationalTeamItem {
  club_name?: string;
  club_logo?: string;
  continent?: string;
  wiki_url?: string;
}

export interface QuizEntry {
  id: string;
  name: string;
  logo: string;
  kind: EntryKind;
  country: string;
  city: string;
  continent: string;
  flagCode: string;
  wikiUrl: string;
  isDefunct: boolean;
}

export interface QuizOption {
  id: string;
  name: string;
  kind: EntryKind;
  country: string;
  flagCode: string;
}

export interface QuizRound {
  roundNumber: number;
  target: QuizEntry;
  options: QuizOption[];
  baseBlurPx: number;
}

export interface CountryClue {
  flagCode: string;
  headline: string;
  detail: string;
}

export interface ScoreBreakdown {
  base: number;
  speedBonus: number;
  multiplier: number;
  total: number;
}

export interface ModeBestRecord {
  bestScore: number;
  bestStreak: number;
  gamesPlayed: number;
}

export const ARCADE_ROUND_SECONDS = 15;
export const ARCADE_MAX_LIVES = 3;
export const BLITZ_TOTAL_SECONDS = 60;
export const BLITZ_WRONG_PENALTY_SECONDS = 4;

export function cleanTeamName(rawName: string): string {
  return rawName
    .replace(/\s*\(defunct\)\s*/gi, '')
    .replace(/\s*-\s*defunct\s*/gi, '')
    .trim();
}

export function resolveCountryCode(value: string): string {
  if (!value) return 'un';
  let country = value;
  if (value.includes(',')) {
    const parts = value.split(',');
    country = parts.length > 1 ? parts[parts.length - 1].trim().toLowerCase() : '';
  } else {
    country = value.trim().toLowerCase();
  }
  return COUNTRY_FLAG_MAP[country] || 'un';
}

export function normalizeClubEntries(rawClubs: RawClubItem[]): QuizEntry[] {
  const seen = new Set<string>();
  const result: QuizEntry[] = [];

  for (const item of rawClubs) {
    const rawName = item.club_name?.trim() || '';
    const logo = item.club_logo?.trim() || '';
    if (!rawName || !logo) continue;

    const cleanName = cleanTeamName(rawName);
    if (!cleanName) continue;

    const cityCountry = item.city_country?.trim() || '';
    const parts = cityCountry.split(',').map(p => p.trim()).filter(Boolean);
    const city = parts.length > 1 ? parts.slice(0, -1).join(', ') : '';
    const country = parts.length > 0 ? parts[parts.length - 1] : '';
    const id = `club:${rawName.toLowerCase()}`;
    if (seen.has(id)) continue;
    seen.add(id);

    result.push({
      id,
      name: cleanName,
      logo,
      kind: 'club',
      country,
      city,
      continent: '',
      flagCode: resolveCountryCode(country),
      wikiUrl: item.wiki_url?.trim() || '',
      isDefunct: /defunct/i.test(rawName),
    });
  }

  return result;
}

export function normalizeCountryEntries(rawTeams: RawNationalTeamItem[]): QuizEntry[] {
  const seen = new Set<string>();
  const result: QuizEntry[] = [];

  for (const item of rawTeams) {
    const rawName = item.club_name?.trim() || '';
    const logo = item.club_logo?.trim() || '';
    if (!rawName || !logo) continue;

    const id = `country:${rawName.toLowerCase()}`;
    if (seen.has(id)) continue;
    seen.add(id);

    result.push({
      id,
      name: rawName,
      logo,
      kind: 'country',
      country: rawName,
      city: '',
      continent: item.continent?.trim() || '',
      flagCode: resolveCountryCode(rawName),
      wikiUrl: item.wiki_url?.trim() || '',
      isDefunct: false,
    });
  }

  return result;
}

export function shuffleList<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function getRoundBlurPx(streak: number): number {
  if (streak >= 10) return 6;
  if (streak >= 6) return 5;
  if (streak >= 3) return 3.5;
  return 2.5;
}

export function getEffectiveBlurPx(
  baseBlurPx: number,
  focusCleared: boolean,
  revealed: boolean,
  timeLeft: number,
  maxTime: number,
  format: GameFormat
): number {
  if (revealed || focusCleared) return 0;
  if (format === 'arcade' && maxTime > 0) {
    const ratio = Math.max(0, Math.min(1, timeLeft / maxTime));
    if (ratio <= 0.35) {
      return +(baseBlurPx * (0.4 + ratio)).toFixed(2);
    }
  }
  return baseBlurPx;
}

export function getMultiplier(streakAfterCorrect: number): number {
  if (streakAfterCorrect >= 10) return 3;
  if (streakAfterCorrect >= 6) return 2;
  if (streakAfterCorrect >= 3) return 1.5;
  return 1;
}

export function calculateRoundScore(params: {
  format: GameFormat;
  streakAfterCorrect: number;
  timeLeft: number;
  roundMaxTime: number;
  answerElapsedMs: number;
}): ScoreBreakdown {
  const base = 100;
  let speedBonus = 0;

  if (params.format === 'arcade') {
    const ratio = params.roundMaxTime > 0
      ? Math.max(0, Math.min(1, params.timeLeft / params.roundMaxTime))
      : 0;
    speedBonus = Math.round(ratio * 100);
  } else {
    const elapsedSec = Math.max(0, params.answerElapsedMs / 1000);
    speedBonus = Math.max(20, Math.round(120 - elapsedSec * 15));
  }

  const multiplier = getMultiplier(params.streakAfterCorrect);
  const total = Math.round((base + speedBonus) * multiplier);

  return { base, speedBonus, multiplier, total };
}

export function buildNextRound(params: {
  clubs: QuizEntry[];
  countries: QuizEntry[];
  rosterMode: RosterMode;
  roundNumber: number;
  streak: number;
  recentIds: Set<string>;
  rng?: () => number;
}): QuizRound | null {
  const rng = params.rng ?? Math.random;
  const { clubs, countries, rosterMode } = params;

  let chosenKind: EntryKind;
  if (rosterMode === 'clubs') {
    if (!clubs.length) return null;
    chosenKind = 'club';
  } else if (rosterMode === 'countries') {
    if (!countries.length) return null;
    chosenKind = 'country';
  } else {
    if (!clubs.length && !countries.length) return null;
    if (!countries.length) {
      chosenKind = 'club';
    } else if (!clubs.length) {
      chosenKind = 'country';
    } else {
      // Stratified 60% clubs / 40% countries so countries show up regularly
      chosenKind = rng() < 0.4 ? 'country' : 'club';
    }
  }

  const pool = chosenKind === 'club' ? clubs : countries;
  let candidates = pool.filter(entry => !params.recentIds.has(entry.id));
  if (!candidates.length) {
    candidates = pool;
  }

  const target = candidates[Math.floor(rng() * candidates.length)];
  const distractors = pickSmartDistractors(target, pool, 3, rng);
  const options = shuffleList([target, ...distractors], rng).map(entry => ({
    id: entry.id,
    name: entry.name,
    kind: entry.kind,
    country: entry.country,
    flagCode: entry.flagCode,
  }));

  return {
    roundNumber: params.roundNumber,
    target,
    options,
    baseBlurPx: getRoundBlurPx(params.streak),
  };
}

export function pickSmartDistractors(
  target: QuizEntry,
  pool: QuizEntry[],
  count: number,
  rng: () => number = Math.random
): QuizEntry[] {
  const others = pool.filter(e => e.id !== target.id && e.name.toLowerCase() !== target.name.toLowerCase());
  if (others.length <= count) {
    return shuffleList(others, rng).slice(0, count);
  }

  const picked: QuizEntry[] = [];
  const usedIds = new Set<string>([target.id]);
  const usedNames = new Set<string>([target.name.toLowerCase()]);

  const sameRegion = shuffleList(
    others.filter(e =>
      target.kind === 'club'
        ? Boolean(target.country && e.country.toLowerCase() === target.country.toLowerCase())
        : Boolean(target.continent && e.continent.toLowerCase() === target.continent.toLowerCase())
    ),
    rng
  );

  // Take up to 2 regional distractors to keep options genuinely competitive
  for (const candidate of sameRegion) {
    if (picked.length >= Math.min(2, count)) break;
    if (usedIds.has(candidate.id) || usedNames.has(candidate.name.toLowerCase())) continue;
    picked.push(candidate);
    usedIds.add(candidate.id);
    usedNames.add(candidate.name.toLowerCase());
  }

  const remainingPool = shuffleList(others, rng);
  for (const candidate of remainingPool) {
    if (picked.length >= count) break;
    if (usedIds.has(candidate.id) || usedNames.has(candidate.name.toLowerCase())) continue;
    picked.push(candidate);
    usedIds.add(candidate.id);
    usedNames.add(candidate.name.toLowerCase());
  }

  return picked;
}

export function getCountryClue(entry: QuizEntry): CountryClue {
  if (entry.kind === 'club') {
    const place = [entry.city, entry.country].filter(Boolean).join(', ') || 'Unknown location';
    return {
      flagCode: entry.flagCode !== 'un' ? entry.flagCode : '',
      headline: entry.country || 'Club Origin',
      detail: `Origin: ${place}`,
    };
  }

  const continent = entry.continent || 'International';
  const firstLetter = entry.name.charAt(0).toUpperCase();
  return {
    flagCode: '',
    headline: `${continent} National Team`,
    detail: `${continent} · Starts with "${firstLetter}" · ${entry.name.length} chars`,
  };
}

export function pickFiftyFiftyEliminations(
  options: QuizOption[],
  correctId: string,
  rng: () => number = Math.random
): string[] {
  const wrongOptions = options.filter(o => o.id !== correctId);
  return shuffleList(wrongOptions, rng)
    .slice(0, 2)
    .map(o => o.id);
}

export function getCompetitiveRank(score: number, bestStreak: number): string {
  if (score >= 5500 || bestStreak >= 20) return 'World Football Legend';
  if (score >= 3000 || bestStreak >= 12) return 'Continental Champion';
  if (score >= 1500 || bestStreak >= 7) return 'League MVP';
  if (score >= 500 || bestStreak >= 3) return 'First Team Starter';
  return 'Academy Prospect';
}

export function getModeKey(format: GameFormat, rosterMode: RosterMode): string {
  return `${format}_${rosterMode}`;
}
