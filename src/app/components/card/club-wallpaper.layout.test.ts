import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WALLPAPER_STYLE_OPTIONS,
  balanceTextLines,
  buildClubColorPalette,
  cleanClubNameForWallpaper,
  computeCrestPlacement,
  fitClubTypography,
  formatClubSubtitle,
} from './club-wallpaper.layout';

const approxMeasure = (fontSize: number, text: string, trackingPx = 0): number => {
  if (!text) return 0;
  return text.length * fontSize * 0.56 + Math.max(0, text.length - 1) * trackingPx;
};

test('exposes 9 professional club-native wallpaper styles without circle/abstract legacy defaults', () => {
  assert.equal(WALLPAPER_STYLE_OPTIONS.length, 9);
  const ids = WALLPAPER_STYLE_OPTIONS.map((s) => s.value);
  assert.ok(ids.includes('matchday'));
  assert.ok(ids.includes('heritage'));
  assert.ok(ids.includes('sash'));
  assert.ok(ids.includes('tactical'));
  assert.ok(ids.includes('champions'));
});

test('cleans defunct suffixes and formats city/country subtitles cleanly', () => {
  assert.equal(cleanClubNameForWallpaper('Galway WFC (Defunct)'), 'Galway WFC');
  assert.equal(cleanClubNameForWallpaper('FC Example - defunct'), 'FC Example');
  assert.equal(formatClubSubtitle('Madrid, Spain'), 'MADRID · SPAIN');
  assert.equal(formatClubSubtitle('England'), 'ENGLAND');
  assert.equal(formatClubSubtitle(''), '');
});

test('computes circle-free crest placement within safe bounds for mobile and desktop', () => {
  const mobileWide = computeCrestPlacement(900, 300, 1080, 1920, 'mobile');
  assert.equal(mobileWide.cx, 540);
  assert.ok(mobileWide.drawW <= 450);
  assert.ok(mobileWide.bottomY < 1100);

  const desktopTall = computeCrestPlacement(400, 700, 1920, 1080, 'desktop');
  assert.equal(desktopTall.cx, 960);
  assert.ok(desktopTall.drawH <= 350);
  assert.ok(desktopTall.bottomY < 620, 'Desktop crest must leave ample space for typography below');
});

test('balances multi-word club names without leaving an orphaned single trailing word', () => {
  const text = 'INCHEON HYUNDAI STEEL RED ANGELS';
  const maxWidth = 760;
  const size = 66;
  const res = balanceTextLines(text, 2, (s) => approxMeasure(size, s, 2), maxWidth);

  assert.equal(res.fits, true);
  assert.equal(res.lines.length, 2);
  // Balanced split should avoid 5 words + 1 orphan word
  assert.ok(res.lines[1].split(' ').length >= 2, `Expected balanced split, got: ${JSON.stringify(res.lines)}`);
});

test('fits typography below crest and above bottom safe zone for both mobile and desktop', () => {
  const crestMobile = computeCrestPlacement(500, 500, 1080, 1920, 'mobile');
  const mobileLayout = fitClubTypography({
    name: 'REAL MADRID',
    cityCountry: 'Madrid, Spain',
    canvasWidth: 1080,
    canvasHeight: 1920,
    format: 'mobile',
    crestBottomY: crestMobile.bottomY,
    letterSpacingRatio: 0.04,
    maxFontSize: 96,
    minFontSize: 44,
    measureAtSize: approxMeasure,
  });

  assert.ok(mobileLayout.firstBaselineY - mobileLayout.fontSize > crestMobile.bottomY);
  assert.ok(mobileLayout.blockBottomY < 1920 - 120);
  assert.equal(mobileLayout.subtitleText, 'MADRID · SPAIN');

  const crestDesktop = computeCrestPlacement(500, 500, 1920, 1080, 'desktop');
  const desktopLayout = fitClubTypography({
    name: 'BORUSSIA MONCHENGLADBACH',
    cityCountry: 'Monchengladbach, Germany',
    canvasWidth: 1920,
    canvasHeight: 1080,
    format: 'desktop',
    crestBottomY: crestDesktop.bottomY,
    letterSpacingRatio: 0.04,
    maxFontSize: 82,
    minFontSize: 40,
    measureAtSize: approxMeasure,
  });

  assert.ok(desktopLayout.firstBaselineY - desktopLayout.fontSize > crestDesktop.bottomY);
  assert.ok(desktopLayout.blockBottomY < 1080 - 40);
});

test('derives club color palette using explicit secondary hue when provided', () => {
  const palette = buildClubColorPalette('#d00027', '#ffd100');
  assert.equal(palette.secondary, '#ffd100');
  assert.ok(palette.dark.startsWith('#'));
  assert.ok(palette.ink.startsWith('#'));
  assert.ok(palette.metallic.startsWith('#'));
});
