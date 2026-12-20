import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildComparisonMeta,
  classifyCrestShape,
  classifyHslFamily,
  ClubCrestAnalysis,
  ComparableEntity,
  comparePalettes,
  comparisonEntityKey,
  normalizeClubToComparable,
  normalizeNationalTeamToComparable,
  rgbToHex,
  rgbToHsl,
} from './club-comparison.utils';

test('rgbToHex and rgbToHsl convert primary colors accurately', () => {
  assert.equal(rgbToHex(31, 95, 191), '#1F5FBF');
  assert.equal(rgbToHex(255, 0, 12), '#FF000C');

  const blue = rgbToHsl(0, 0, 255);
  assert.equal(Math.round(blue.h), 240);
  assert.equal(Math.round(blue.s * 100), 100);
  assert.equal(classifyHslFamily(blue.h, blue.s, blue.l), 'blue');

  const white = rgbToHsl(250, 250, 250);
  assert.equal(classifyHslFamily(white.h, white.s, white.l), 'white');
});

test('classifyCrestShape identifies wide, square, and tall badges', () => {
  assert.deepEqual(classifyCrestShape(240, 180), { aspectRatio: 1.33, shapeLabel: 'Wide' });
  assert.deepEqual(classifyCrestShape(200, 200), { aspectRatio: 1, shapeLabel: 'Square' });
  assert.deepEqual(classifyCrestShape(160, 220), { aspectRatio: 0.73, shapeLabel: 'Tall' });
});

test('comparePalettes scores matching palettes higher than contrasting ones', () => {
  const blueWhite: ClubCrestAnalysis = {
    swatches: [
      { hex: '#1F5FBF', family: 'blue', label: 'Blue', share: 60, rgb: [31, 95, 191] },
      { hex: '#FFFFFF', family: 'white', label: 'White', share: 40, rgb: [255, 255, 255] },
    ],
    brightness: 62,
    saturation: 45,
    aspectRatio: 1,
    shapeLabel: 'Square',
    naturalWidth: 250,
    naturalHeight: 250,
    hasTransparency: true,
    status: 'ready',
  };

  const similarBlue: ClubCrestAnalysis = {
    ...blueWhite,
    swatches: [
      { hex: '#1C57B2', family: 'blue', label: 'Blue', share: 55, rgb: [28, 87, 178] },
      { hex: '#F4F6FA', family: 'white', label: 'White', share: 45, rgb: [244, 246, 250] },
    ],
  };

  const redBlack: ClubCrestAnalysis = {
    ...blueWhite,
    brightness: 28,
    saturation: 72,
    swatches: [
      { hex: '#C8102E', family: 'red', label: 'Red', share: 65, rgb: [200, 16, 46] },
      { hex: '#111111', family: 'black', label: 'Black', share: 35, rgb: [17, 17, 17] },
    ],
  };

  const closeMatch = comparePalettes(blueWhite, similarBlue)!;
  const clash = comparePalettes(blueWhite, redBlack)!;

  assert.ok(closeMatch.similarity >= 80);
  assert.deepEqual(closeMatch.sharedFamilies, ['blue', 'white']);
  assert.ok(clash.similarity < closeMatch.similarity);
  assert.equal(clash.sharedFamilies.length, 0);
});

test('buildComparisonMeta detects club derbies, national teams, and club-vs-nation matchups', () => {
  const milan = normalizeClubToComparable({
    club_name: 'AC Milan',
    city_country: 'Milan, Italy',
    club_logo: 'milan.png',
  });
  const inter = normalizeClubToComparable({
    club_name: 'Inter Milan',
    city_country: 'Milan, Italy',
    club_logo: 'inter.png',
  });
  const madrid = normalizeClubToComparable({
    club_name: 'Real Madrid',
    city_country: 'Madrid, Spain',
    club_logo: 'madrid.png',
  });
  const italy = normalizeNationalTeamToComparable({
    club_name: 'Italy',
    continent: 'Europe',
    club_logo: 'italy.png',
  }, { championYears: [1934, 1938, 1982, 2006] });
  const argentina = normalizeNationalTeamToComparable({
    club_name: 'Argentina',
    continent: 'South America',
    club_logo: 'arg.png',
  }, { championYears: [1978, 1986, 2022] });

  assert.equal(buildComparisonMeta(milan, inter, null, null).originLabel, 'Same city derby');
  assert.equal(buildComparisonMeta(madrid, milan, null, null).originLabel, 'International matchup');
  assert.equal(buildComparisonMeta(milan, italy, null, null).originLabel, 'Club vs Home Nation');
  assert.equal(buildComparisonMeta(madrid, argentina, null, null).originLabel, 'Club vs National Team');
  assert.equal(buildComparisonMeta(italy, argentina, null, null).originLabel, 'Intercontinental clash');

  const spainClub: ComparableEntity = { kind: 'club', club_name: 'Barcelona', club_logo: '' };
  const spainTeam: ComparableEntity = { kind: 'national-team', club_name: 'Barcelona', club_logo: '' };
  assert.notEqual(comparisonEntityKey(spainClub), comparisonEntityKey(spainTeam));
});
