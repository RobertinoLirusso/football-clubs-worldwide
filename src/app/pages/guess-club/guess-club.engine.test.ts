import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildNextRound,
  calculateRoundScore,
  getCompetitiveRank,
  getCountryClue,
  getEffectiveBlurPx,
  getMultiplier,
  normalizeClubEntries,
  normalizeCountryEntries,
  pickFiftyFiftyEliminations,
  pickSmartDistractors,
  type QuizEntry,
} from './guess-club.engine';

const SAMPLE_CLUBS: QuizEntry[] = normalizeClubEntries([
  { club_name: 'Real Madrid', club_logo: 'https://example.com/rm.png', city_country: 'Madrid, Spain' },
  { club_name: 'FC Barcelona', club_logo: 'https://example.com/fcb.png', city_country: 'Barcelona, Spain' },
  { club_name: 'Atlético Madrid', club_logo: 'https://example.com/atm.png', city_country: 'Madrid, Spain' },
  { club_name: 'Arsenal', club_logo: 'https://example.com/ars.png', city_country: 'London, England' },
  { club_name: 'Boca Juniors', club_logo: 'https://example.com/boca.png', city_country: 'Buenos Aires, Argentina' },
  { club_name: 'Empty Logo FC', club_logo: '', city_country: 'Nowhere, Spain' },
  { club_name: 'ND Gorica (Defunct)', club_logo: 'https://example.com/gorica.png', city_country: 'Nova Gorica, Slovenia' },
]);

const SAMPLE_COUNTRIES: QuizEntry[] = normalizeCountryEntries([
  { club_name: 'Spain', club_logo: 'https://example.com/es.png', continent: 'Europe' },
  { club_name: 'France', club_logo: 'https://example.com/fr.png', continent: 'Europe' },
  { club_name: 'Germany', club_logo: 'https://example.com/de.png', continent: 'Europe' },
  { club_name: 'Argentina', club_logo: 'https://example.com/ar.png', continent: 'South America' },
  { club_name: 'Japan', club_logo: 'https://example.com/jp.png', continent: 'Asia' },
]);

test('normalizes clubs and countries while filtering missing logos and cleaning defunct labels', () => {
  assert.equal(SAMPLE_CLUBS.length, 6);
  const gorica = SAMPLE_CLUBS.find(c => c.id.includes('gorica'));
  assert.ok(gorica);
  assert.equal(gorica.name, 'ND Gorica');
  assert.equal(gorica.isDefunct, true);
  assert.equal(gorica.country, 'Slovenia');
  assert.equal(gorica.flagCode, 'si');

  assert.equal(SAMPLE_COUNTRIES.length, 5);
  assert.equal(SAMPLE_COUNTRIES[0].kind, 'country');
  assert.equal(SAMPLE_COUNTRIES[0].flagCode, 'es');
});

test('mixed mode stratifies clubs and countries rather than burying national teams', () => {
  const clubRound = buildNextRound({
    clubs: SAMPLE_CLUBS,
    countries: SAMPLE_COUNTRIES,
    rosterMode: 'mixed',
    roundNumber: 1,
    streak: 0,
    recentIds: new Set(),
    rng: () => 0.75,
  });
  assert.ok(clubRound);
  assert.equal(clubRound.target.kind, 'club');
  assert.equal(clubRound.options.length, 4);

  const countryRound = buildNextRound({
    clubs: SAMPLE_CLUBS,
    countries: SAMPLE_COUNTRIES,
    rosterMode: 'mixed',
    roundNumber: 2,
    streak: 0,
    recentIds: new Set(),
    rng: () => 0.2,
  });
  assert.ok(countryRound);
  assert.equal(countryRound.target.kind, 'country');
  assert.equal(countryRound.options.length, 4);
  assert.ok(countryRound.options.every(o => o.kind === 'country'));
});

test('smart distractors include regional peers and never duplicate target', () => {
  const target = SAMPLE_CLUBS[0]; // Real Madrid (Spain)
  const distractors = pickSmartDistractors(target, SAMPLE_CLUBS, 3, () => 0.5);
  assert.equal(distractors.length, 3);
  assert.ok(distractors.every(d => d.id !== target.id));
  const spanishCount = distractors.filter(d => d.country === 'Spain').length;
  assert.equal(spanishCount, 2);
});

test('scoring scales cleanly with speed bonus and streak combo multiplier', () => {
  assert.equal(getMultiplier(1), 1);
  assert.equal(getMultiplier(3), 1.5);
  assert.equal(getMultiplier(6), 2);
  assert.equal(getMultiplier(10), 3);

  const fastArcade = calculateRoundScore({
    format: 'arcade',
    streakAfterCorrect: 6,
    timeLeft: 12,
    roundMaxTime: 15,
    answerElapsedMs: 3000,
  });
  assert.equal(fastArcade.base, 100);
  assert.equal(fastArcade.speedBonus, 80);
  assert.equal(fastArcade.multiplier, 2);
  assert.equal(fastArcade.total, 360);

  const fastBlitz = calculateRoundScore({
    format: 'blitz',
    streakAfterCorrect: 10,
    timeLeft: 40,
    roundMaxTime: 60,
    answerElapsedMs: 1000,
  });
  assert.equal(fastBlitz.multiplier, 3);
  assert.equal(fastBlitz.total, (100 + 105) * 3);
});

test('country clue gives club origin with flag without leaking country answer on national teams', () => {
  const clubClue = getCountryClue(SAMPLE_CLUBS[0]);
  assert.equal(clubClue.flagCode, 'es');
  assert.match(clubClue.detail, /Madrid, Spain/);

  const countryClue = getCountryClue(SAMPLE_COUNTRIES[0]);
  assert.equal(countryClue.flagCode, '');
  assert.match(countryClue.detail, /Europe/);
  assert.ok(!countryClue.detail.includes('Spain'));
});

test('50/50 removes two wrong options and leaves the correct answer intact', () => {
  const round = buildNextRound({
    clubs: SAMPLE_CLUBS,
    countries: SAMPLE_COUNTRIES,
    rosterMode: 'clubs',
    roundNumber: 1,
    streak: 0,
    recentIds: new Set(),
    rng: () => 0.3,
  })!;

  const eliminated = pickFiftyFiftyEliminations(round.options, round.target.id, () => 0.4);
  assert.equal(eliminated.length, 2);
  assert.ok(!eliminated.includes(round.target.id));
});

test('blur clears on focus or reveal and eases late in arcade rounds', () => {
  assert.equal(getEffectiveBlurPx(5, true, false, 15, 15, 'arcade'), 0);
  assert.equal(getEffectiveBlurPx(5, false, true, 15, 15, 'arcade'), 0);
  assert.equal(getEffectiveBlurPx(5, false, false, 15, 15, 'arcade'), 5);
  assert.ok(getEffectiveBlurPx(5, false, false, 3, 15, 'arcade') < 5);
  assert.equal(getCompetitiveRank(6000, 14), 'World Football Legend');
});
