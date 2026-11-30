import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRoundSummary,
  clampElapsedMs,
  formatSeconds,
  type QuestionAttemptLog,
} from './quiz-summary';

test('buildRoundSummary computes empty summary safely', () => {
  const summary = buildRoundSummary([]);
  assert.equal(summary.totalAttempts, 0);
  assert.equal(summary.correctCount, 0);
  assert.equal(summary.wrongCount, 0);
  assert.equal(summary.successRatePercent, 0);
  assert.equal(summary.averageTimeMs, 0);
  assert.equal(summary.averageTimeSeconds, 0);
  assert.equal(summary.fastestCorrectMs, null);
  assert.equal(summary.attempts.length, 0);
});

test('buildRoundSummary calculates success rate, average time per question, and club/country counts', () => {
  const logs: QuestionAttemptLog[] = [
    { questionNumber: 1, name: 'Real Madrid', kind: 'club', correct: true, timedOut: false, elapsedMs: 1800 },
    { questionNumber: 2, name: 'Brazil', kind: 'country', correct: true, timedOut: false, elapsedMs: 2400 },
    { questionNumber: 3, name: 'Arsenal', kind: 'club', correct: false, timedOut: false, elapsedMs: 4200 },
    { questionNumber: 4, name: 'Boca Juniors', kind: 'club', correct: false, timedOut: true, elapsedMs: 15000 },
  ];

  const summary = buildRoundSummary(logs);

  assert.equal(summary.totalAttempts, 4);
  assert.equal(summary.correctCount, 2);
  assert.equal(summary.wrongCount, 2);
  assert.equal(summary.successRatePercent, 50);
  assert.equal(summary.totalTimeMs, 23400);
  assert.equal(summary.averageTimeMs, 5850);
  assert.equal(summary.averageTimeSeconds, 5.9);
  assert.equal(summary.fastestCorrectMs, 1800);
  assert.equal(summary.clubsAttempted, 3);
  assert.equal(summary.clubsCorrect, 1);
  assert.equal(summary.countriesAttempted, 1);
  assert.equal(summary.countriesCorrect, 1);
});

test('buildRoundSummary handles 100% accuracy and clamps negative timings', () => {
  const logs: QuestionAttemptLog[] = [
    { questionNumber: 1, name: 'FC Porto', kind: 'club', correct: true, timedOut: false, elapsedMs: -250 },
    { questionNumber: 2, name: 'Ajax', kind: 'club', correct: true, timedOut: false, elapsedMs: 1450 },
  ];

  const summary = buildRoundSummary(logs);
  assert.equal(summary.successRatePercent, 100);
  assert.equal(summary.correctCount, 2);
  assert.equal(summary.totalAttempts, 2);
  assert.equal(summary.averageTimeMs, 725);
  assert.equal(summary.averageTimeSeconds, 0.7);
  assert.equal(summary.fastestCorrectMs, 0);
});

test('formatSeconds and clampElapsedMs format durations cleanly', () => {
  assert.equal(formatSeconds(0), '0.0s');
  assert.equal(formatSeconds(-50), '0.0s');
  assert.equal(formatSeconds(2349), '2.3s');
  assert.equal(clampElapsedMs(18000, 15000), 15000);
  assert.equal(clampElapsedMs(Number.NaN), 0);
});
