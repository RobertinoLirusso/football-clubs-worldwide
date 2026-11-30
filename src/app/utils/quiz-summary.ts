export type QuizAttemptKind = 'club' | 'country';

export interface QuestionAttemptLog {
  questionNumber: number;
  name: string;
  kind: QuizAttemptKind;
  correct: boolean;
  timedOut: boolean;
  elapsedMs: number;
  stageLabel?: string;
}

export interface RoundSummaryStats {
  totalAttempts: number;
  correctCount: number;
  wrongCount: number;
  successRatePercent: number;
  totalTimeMs: number;
  averageTimeMs: number;
  averageTimeSeconds: number;
  fastestCorrectMs: number | null;
  clubsCorrect: number;
  clubsAttempted: number;
  countriesCorrect: number;
  countriesAttempted: number;
  attempts: QuestionAttemptLog[];
}

export function clampElapsedMs(elapsedMs: number, maxRoundMs?: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    return 0;
  }
  const rounded = Math.round(elapsedMs);
  if (typeof maxRoundMs === 'number' && Number.isFinite(maxRoundMs) && maxRoundMs > 0) {
    return Math.min(rounded, Math.round(maxRoundMs));
  }
  return rounded;
}

export function formatSeconds(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) {
    return '0.0s';
  }
  return `${(Math.round(ms / 100) / 10).toFixed(1)}s`;
}

export function buildRoundSummary(attempts: readonly QuestionAttemptLog[]): RoundSummaryStats {
  const safeAttempts = attempts.map((attempt) => ({
    ...attempt,
    elapsedMs: clampElapsedMs(attempt.elapsedMs),
  }));

  const totalAttempts = safeAttempts.length;
  let correctCount = 0;
  let totalTimeMs = 0;
  let fastestCorrectMs: number | null = null;
  let clubsCorrect = 0;
  let clubsAttempted = 0;
  let countriesCorrect = 0;
  let countriesAttempted = 0;

  for (const item of safeAttempts) {
    totalTimeMs += item.elapsedMs;

    if (item.kind === 'club') {
      clubsAttempted++;
      if (item.correct) clubsCorrect++;
    } else {
      countriesAttempted++;
      if (item.correct) countriesCorrect++;
    }

    if (item.correct) {
      correctCount++;
      if (fastestCorrectMs === null || item.elapsedMs < fastestCorrectMs) {
        fastestCorrectMs = item.elapsedMs;
      }
    }
  }

  const wrongCount = totalAttempts - correctCount;
  const successRatePercent = totalAttempts > 0 ? Math.round((correctCount / totalAttempts) * 100) : 0;
  const averageTimeMs = totalAttempts > 0 ? Math.round(totalTimeMs / totalAttempts) : 0;
  const averageTimeSeconds = totalAttempts > 0 ? Math.round(averageTimeMs / 100) / 10 : 0;

  return {
    totalAttempts,
    correctCount,
    wrongCount,
    successRatePercent,
    totalTimeMs,
    averageTimeMs,
    averageTimeSeconds,
    fastestCorrectMs,
    clubsCorrect,
    clubsAttempted,
    countriesCorrect,
    countriesAttempted,
    attempts: safeAttempts,
  };
}
