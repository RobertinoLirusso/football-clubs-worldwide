import { isPlatformBrowser } from '@angular/common';
import {
  Component,
  HostListener,
  Inject,
  NgZone,
  OnDestroy,
  OnInit,
  PLATFORM_ID,
  afterNextRender,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import confetti from 'canvas-confetti';
import { forkJoin } from 'rxjs';
import { ClubService } from '../../services/club.service';
import { SeoService } from '../../services/seo.service';
import {
  ARCADE_MAX_LIVES,
  ARCADE_ROUND_SECONDS,
  BLITZ_TOTAL_SECONDS,
  BLITZ_WRONG_PENALTY_SECONDS,
  CountryClue,
  GameFormat,
  ModeBestRecord,
  QuizEntry,
  QuizOption,
  QuizRound,
  RosterMode,
  ScoreBreakdown,
  buildNextRound,
  calculateRoundScore,
  getCompetitiveRank,
  getCountryClue,
  getEffectiveBlurPx,
  getModeKey,
  getMultiplier,
  normalizeClubEntries,
  normalizeCountryEntries,
  pickFiftyFiftyEliminations,
} from './guess-club.engine';
import {
  buildRoundSummary,
  clampElapsedMs,
  formatSeconds,
  type QuestionAttemptLog,
  type RoundSummaryStats,
} from '../../utils/quiz-summary';

type GamePhase = 'title' | 'playing' | 'gameover';

const STATS_STORAGE_KEY = 'fcw_guess_club_stats_v2';

@Component({
  selector: 'app-guess-club',
  templateUrl: './guess-club.component.html',
  styleUrl: './guess-club.component.css',
})
export class GuessClubComponent implements OnInit, OnDestroy {
  readonly isBrowser: boolean;

  // Data pools
  clubEntries: QuizEntry[] = [];
  countryEntries: QuizEntry[] = [];
  loading = true;
  loadError = false;

  // Selections
  rosterMode: RosterMode = 'mixed';
  gameFormat: GameFormat = 'arcade';
  phase: GamePhase = 'title';

  // Active match state
  currentRound: QuizRound | null = null;
  roundNumber = 0;
  score = 0;
  streak = 0;
  bestRunStreak = 0;
  lives = ARCADE_MAX_LIVES;
  readonly maxLives = ARCADE_MAX_LIVES;

  correctCount = 0;
  answeredCount = 0;
  clubsGuessed = 0;
  countriesGuessed = 0;
  attemptLogs: QuestionAttemptLog[] = [];
  roundSummary: RoundSummaryStats = buildRoundSummary([]);

  timeLeft = ARCADE_ROUND_SECONDS;
  maxTime = ARCADE_ROUND_SECONDS;
  roundStartedAt = 0;

  // Round reveal & feedback
  roundRevealed = false;
  selectedOptionId: string | null = null;
  roundCorrect = false;
  roundTimedOut = false;
  lastScoreBreakdown: ScoreBreakdown | null = null;
  milestoneBanner = '';
  copiedShare = false;

  // Image loading & broken crest safeguard
  imageLoaded = false;
  private brokenSkipCount = 0;

  // Power-ups
  fiftyFiftyLeft = 1;
  countryClueLeft = 1;
  focusLeft = 1;
  eliminatedIds = new Set<string>();
  activeCountryClue: CountryClue | null = null;
  focusCleared = false;

  // Audio & records
  soundEnabled = true;
  isNewRecord = false;
  statsByMode: Record<string, ModeBestRecord> = {};

  private recentIds = new Set<string>();
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private advanceTimeout: ReturnType<typeof setTimeout> | null = null;
  private milestoneTimeout: ReturnType<typeof setTimeout> | null = null;
  private copiedTimeout: ReturnType<typeof setTimeout> | null = null;
  private audioCtx: AudioContext | null = null;
  private autostartPending = false;
  private hydrated = false;

  constructor(
    private clubService: ClubService,
    private seoService: SeoService,
    private route: ActivatedRoute,
    private ngZone: NgZone,
    @Inject(PLATFORM_ID) platformId: object
  ) {
    this.isBrowser = isPlatformBrowser(platformId);
    afterNextRender(() => {
      this.hydrated = true;
      this.maybeAutostart();
    });
  }

  ngOnInit(): void {
    this.setupSeo();
    this.loadStats();
    this.syncBodyState();

    if (!this.isBrowser) {
      return;
    }

    this.autostartPending = this.route.snapshot.queryParamMap.get('autostart') === '1';

    forkJoin({
      clubs: this.clubService.getClubs(),
      nationalTeams: this.clubService.getNationalTeams(),
    }).subscribe({
      next: ({ clubs, nationalTeams }) => {
        this.clubEntries = normalizeClubEntries(clubs);
        this.countryEntries = normalizeCountryEntries(nationalTeams);
        this.loading = false;
        this.loadError = this.clubEntries.length === 0 && this.countryEntries.length === 0;
        this.maybeAutostart();
      },
      error: () => {
        this.loading = false;
        this.loadError = true;
      },
    });
  }

  private maybeAutostart(): void {
    if (!this.isBrowser || !this.hydrated || !this.autostartPending || this.loading || this.loadError) {
      return;
    }
    this.autostartPending = false;
    setTimeout(() => {
      if (this.phase === 'title' && !this.loading && !this.loadError) {
        this.startGame();
      }
    }, 0);
  }

  ngOnDestroy(): void {
    this.clearTimers();
    this.closeAudioContext();
    if (this.isBrowser) {
      delete document.body.dataset['state'];
    }
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    const tag = (event.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (event.key.toLowerCase() === 'm') {
      this.toggleSound();
      return;
    }

    if (this.phase === 'title' || this.phase === 'gameover') {
      if ((event.key === 'Enter' || event.key === ' ') && !this.loading && !this.loadError) {
        event.preventDefault();
        this.startGame();
      }
      return;
    }

    if (this.phase === 'playing') {
      if (!this.roundRevealed && this.currentRound) {
        const idx = ['1', '2', '3', '4'].indexOf(event.key);
        if (idx !== -1) {
          const opt = this.currentRound.options[idx];
          if (opt && !this.eliminatedIds.has(opt.id)) {
            event.preventDefault();
            this.selectOption(opt);
          }
          return;
        }
        const lower = event.key.toLowerCase();
        if (lower === 'q') {
          event.preventDefault();
          this.useFiftyFifty();
          return;
        }
        if (lower === 'w') {
          event.preventDefault();
          this.useCountryClue();
          return;
        }
        if (lower === 'e') {
          event.preventDefault();
          this.useFocusSight();
          return;
        }
      } else if (this.roundRevealed && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        this.proceedAfterReveal();
      }
    }
  }

  // ─── Getters ──────────────────────────────────────────────────────────────

  get currentMultiplier(): number {
    return getMultiplier(this.streak);
  }

  get currentModeRecord(): ModeBestRecord {
    const key = getModeKey(this.gameFormat, this.rosterMode);
    return this.statsByMode[key] ?? { bestScore: 0, bestStreak: 0, gamesPlayed: 0 };
  }

  get accuracyPercent(): number {
    if (!this.answeredCount) return 0;
    return Math.round((this.correctCount / this.answeredCount) * 100);
  }

  get playerRank(): string {
    return getCompetitiveRank(this.score, this.bestRunStreak);
  }

  get timerProgressPercent(): number {
    if (!this.maxTime) return 0;
    return Math.max(0, Math.min(100, (this.timeLeft / this.maxTime) * 100));
  }

  get isLowTime(): boolean {
    return this.gameFormat === 'arcade' ? this.timeLeft <= 4 : this.timeLeft <= 12;
  }

  get blurFilterStyle(): string {
    if (!this.currentRound) return 'none';
    const px = getEffectiveBlurPx(
      this.currentRound.baseBlurPx,
      this.focusCleared,
      this.roundRevealed,
      this.timeLeft,
      this.maxTime,
      this.gameFormat
    );
    return px <= 0 ? 'none' : `blur(${px}px)`;
  }

  get totalPoolSize(): number {
    if (this.rosterMode === 'clubs') return this.clubEntries.length;
    if (this.rosterMode === 'countries') return this.countryEntries.length;
    return this.clubEntries.length + this.countryEntries.length;
  }

  get heartSlots(): number[] {
    return Array.from({ length: this.maxLives }, (_, i) => i);
  }

  // ─── Setup & Controls ─────────────────────────────────────────────────────

  setRosterMode(mode: RosterMode): void {
    this.rosterMode = mode;
  }

  setGameFormat(format: GameFormat): void {
    this.gameFormat = format;
  }

  toggleSound(): void {
    this.soundEnabled = !this.soundEnabled;
  }

  startGame(): void {
    if (this.loading || this.loadError) return;

    this.blurActiveButton();
    this.clearTimers();

    this.phase = 'playing';
    this.syncBodyState();

    this.roundNumber = 0;
    this.score = 0;
    this.streak = 0;
    this.bestRunStreak = 0;
    this.lives = this.maxLives;
    this.correctCount = 0;
    this.answeredCount = 0;
    this.clubsGuessed = 0;
    this.countriesGuessed = 0;
    this.attemptLogs = [];
    this.roundSummary = buildRoundSummary([]);
    this.isNewRecord = false;
    this.copiedShare = false;
    this.milestoneBanner = '';
    this.brokenSkipCount = 0;
    this.recentIds.clear();

    this.fiftyFiftyLeft = 1;
    this.countryClueLeft = 1;
    this.focusLeft = 1;

    this.maxTime = this.gameFormat === 'arcade' ? ARCADE_ROUND_SECONDS : BLITZ_TOTAL_SECONDS;
    this.timeLeft = this.maxTime;

    this.loadNextRound();
    if (this.gameFormat === 'blitz') {
      this.startCountdownTimer();
    }
  }

  backToTitle(): void {
    this.clearTimers();
    this.phase = 'title';
    this.currentRound = null;
    this.syncBodyState();
  }

  // ─── Round Lifecycle ──────────────────────────────────────────────────────

  private loadNextRound(): void {
    if (this.phase !== 'playing') return;

    if (this.gameFormat === 'arcade') {
      this.clearTimers();
      this.timeLeft = ARCADE_ROUND_SECONDS;
      this.maxTime = ARCADE_ROUND_SECONDS;
    }

    this.roundNumber++;
    const next = buildNextRound({
      clubs: this.clubEntries,
      countries: this.countryEntries,
      rosterMode: this.rosterMode,
      roundNumber: this.roundNumber,
      streak: this.streak,
      recentIds: this.recentIds,
    });

    if (!next) {
      this.finishGame();
      return;
    }

    this.recentIds.add(next.target.id);
    if (this.recentIds.size > 40) {
      const oldest = this.recentIds.values().next().value;
      if (oldest) this.recentIds.delete(oldest);
    }

    this.currentRound = next;
    this.roundRevealed = false;
    this.selectedOptionId = null;
    this.roundCorrect = false;
    this.roundTimedOut = false;
    this.lastScoreBreakdown = null;
    this.eliminatedIds.clear();
    this.activeCountryClue = null;
    this.focusCleared = false;
    this.imageLoaded = false;
    this.roundStartedAt = this.isBrowser ? performance.now() : 0;

    if (this.gameFormat === 'arcade') {
      this.startCountdownTimer();
    }
  }

  onCrestLoad(): void {
    this.imageLoaded = true;
    this.brokenSkipCount = 0;
  }

  onCrestError(): void {
    if (this.phase === 'playing' && !this.roundRevealed && this.brokenSkipCount < 3) {
      this.brokenSkipCount++;
      this.loadNextRound();
      return;
    }
    this.imageLoaded = true;
  }

  selectOption(option: QuizOption): void {
    if (this.phase !== 'playing' || this.roundRevealed || !this.currentRound) return;
    if (this.eliminatedIds.has(option.id)) return;

    if (this.gameFormat === 'arcade') {
      this.clearTickInterval();
    }

    const maxRoundMs =
      (this.gameFormat === 'arcade' ? ARCADE_ROUND_SECONDS : BLITZ_TOTAL_SECONDS) * 1000;
    const answerElapsedMs = clampElapsedMs(
      this.isBrowser ? performance.now() - this.roundStartedAt : 1500,
      maxRoundMs
    );
    const isCorrect = option.id === this.currentRound.target.id;

    this.selectedOptionId = option.id;
    this.roundRevealed = true;
    this.roundCorrect = isCorrect;
    this.roundTimedOut = false;
    this.answeredCount++;
    this.attemptLogs.push({
      questionNumber: this.answeredCount,
      name: this.currentRound.target.name,
      kind: this.currentRound.target.kind,
      correct: isCorrect,
      timedOut: false,
      elapsedMs: answerElapsedMs,
    });

    if (isCorrect) {
      this.handleCorrectAnswer(answerElapsedMs);
    } else {
      this.handleWrongAnswer();
    }
  }

  private handleTimeout(): void {
    if (this.phase !== 'playing' || this.roundRevealed || !this.currentRound) return;

    if (this.gameFormat === 'blitz') {
      this.finishGame();
      return;
    }

    this.clearTickInterval();
    this.selectedOptionId = null;
    this.roundRevealed = true;
    this.roundCorrect = false;
    this.roundTimedOut = true;
    this.answeredCount++;
    this.attemptLogs.push({
      questionNumber: this.answeredCount,
      name: this.currentRound.target.name,
      kind: this.currentRound.target.kind,
      correct: false,
      timedOut: true,
      elapsedMs: ARCADE_ROUND_SECONDS * 1000,
    });
    this.handleWrongAnswer();
  }

  private handleCorrectAnswer(answerElapsedMs: number): void {
    if (!this.currentRound) return;

    this.streak++;
    this.bestRunStreak = Math.max(this.bestRunStreak, this.streak);
    this.correctCount++;

    if (this.currentRound.target.kind === 'country') {
      this.countriesGuessed++;
    } else {
      this.clubsGuessed++;
    }

    const breakdown = calculateRoundScore({
      format: this.gameFormat,
      streakAfterCorrect: this.streak,
      timeLeft: this.timeLeft,
      roundMaxTime: this.maxTime,
      answerElapsedMs,
    });
    this.lastScoreBreakdown = breakdown;
    this.score += breakdown.total;

    // 5-streak competitive milestone reward
    if (this.streak > 0 && this.streak % 5 === 0) {
      if (this.gameFormat === 'arcade' && this.lives < this.maxLives) {
        this.lives++;
        this.triggerMilestone(`${this.streak} Streak! +1 Life`);
      } else {
        this.rechargeOnePowerUp();
        this.triggerMilestone(`${this.streak} Streak! Power-Up Recharged`);
      }
      this.playSound('milestone');
      this.fireConfetti(75, 65);
    } else {
      this.playSound('correct');
      this.fireConfetti(28, 48);
    }

    this.scheduleNextAdvance();
  }

  private handleWrongAnswer(): void {
    this.streak = 0;
    this.lastScoreBreakdown = null;
    this.playSound('wrong');

    if (this.gameFormat === 'arcade') {
      this.lives = Math.max(0, this.lives - 1);
    } else {
      this.timeLeft = Math.max(0, this.timeLeft - BLITZ_WRONG_PENALTY_SECONDS);
      if (this.timeLeft <= 0) {
        this.finishGame();
        return;
      }
    }

    this.scheduleNextAdvance();
  }

  proceedAfterReveal(): void {
    if (this.phase !== 'playing' || !this.roundRevealed) return;
    if (this.advanceTimeout) {
      clearTimeout(this.advanceTimeout);
      this.advanceTimeout = null;
    }

    if ((this.gameFormat === 'arcade' && this.lives <= 0) || (this.gameFormat === 'blitz' && this.timeLeft <= 0)) {
      this.finishGame();
      return;
    }

    this.loadNextRound();
  }

  private scheduleNextAdvance(): void {
    if (!this.isBrowser) return;
    if (this.advanceTimeout) clearTimeout(this.advanceTimeout);
    const delayMs = this.gameFormat === 'blitz' ? 950 : 1350;
    this.advanceTimeout = setTimeout(() => {
      this.advanceTimeout = null;
      this.proceedAfterReveal();
    }, delayMs);
  }

  private finishGame(): void {
    this.clearTimers();
    this.roundSummary = buildRoundSummary(this.attemptLogs);
    this.phase = 'gameover';
    this.syncBodyState();

    const key = getModeKey(this.gameFormat, this.rosterMode);
    const prev = this.statsByMode[key] ?? { bestScore: 0, bestStreak: 0, gamesPlayed: 0 };
    this.isNewRecord = this.score > 0 && this.score > prev.bestScore;

    this.statsByMode = {
      ...this.statsByMode,
      [key]: {
        bestScore: Math.max(prev.bestScore, this.score),
        bestStreak: Math.max(prev.bestStreak, this.bestRunStreak),
        gamesPlayed: prev.gamesPlayed + 1,
      },
    };
    this.saveStats();

    if (this.isNewRecord) {
      this.playSound('record');
      this.fireConfetti(140, 105);
    }
  }

  // ─── Power-Ups ────────────────────────────────────────────────────────────

  useFiftyFifty(): void {
    if (this.phase !== 'playing' || this.roundRevealed || !this.currentRound || this.fiftyFiftyLeft <= 0) return;
    this.fiftyFiftyLeft--;
    const toEliminate = pickFiftyFiftyEliminations(this.currentRound.options, this.currentRound.target.id);
    this.eliminatedIds = new Set(toEliminate);
    this.playSound('powerup');
  }

  useCountryClue(): void {
    if (
      this.phase !== 'playing' ||
      this.roundRevealed ||
      !this.currentRound ||
      this.countryClueLeft <= 0 ||
      this.activeCountryClue
    ) {
      return;
    }
    this.countryClueLeft--;
    this.activeCountryClue = getCountryClue(this.currentRound.target);
    this.playSound('powerup');
  }

  useFocusSight(): void {
    if (this.phase !== 'playing' || this.roundRevealed || !this.currentRound || this.focusLeft <= 0) return;
    this.focusLeft--;
    this.focusCleared = true;
    if (this.gameFormat === 'blitz') {
      this.timeLeft = Math.min(BLITZ_TOTAL_SECONDS, this.timeLeft + 5);
    } else {
      this.timeLeft = ARCADE_ROUND_SECONDS;
    }
    this.playSound('powerup');
  }

  private rechargeOnePowerUp(): void {
    if (this.countryClueLeft === 0) {
      this.countryClueLeft = 1;
    } else if (this.fiftyFiftyLeft === 0) {
      this.fiftyFiftyLeft = 1;
    } else if (this.focusLeft === 0) {
      this.focusLeft = 1;
    } else {
      this.countryClueLeft++;
    }
  }

  // ─── Share / Clipboard ────────────────────────────────────────────────────

  async copyScoreSummary(): Promise<void> {
    if (!this.isBrowser) return;
    const modeLabel =
      this.rosterMode === 'mixed'
        ? 'Clubs & Countries'
        : this.rosterMode === 'clubs'
          ? 'Clubs'
          : 'National Teams';
    const formatLabel = this.gameFormat === 'arcade' ? 'Arcade' : '60s Blitz';
    const summary = `Guess the Club (${formatLabel} · ${modeLabel}): ${this.score} pts · ${this.roundSummary.correctCount}/${this.roundSummary.totalAttempts} (${this.accuracyPercent}%) · ${this.roundSummary.averageTimeSeconds.toFixed(1)}s/question · Streak ${this.bestRunStreak} [${this.playerRank}]`;

    try {
      await navigator.clipboard.writeText(summary);
      this.copiedShare = true;
      if (this.copiedTimeout) clearTimeout(this.copiedTimeout);
      this.copiedTimeout = setTimeout(() => {
        this.copiedShare = false;
      }, 2500);
    } catch {
      // Clipboard blocked in restricted context
    }
  }

  // ─── Template Helpers ─────────────────────────────────────────────────────

  formatQuestionTime(ms: number | null): string {
    if (ms === null) return '—';
    return formatSeconds(ms);
  }

  optionStateClass(option: QuizOption): Record<string, boolean> {
    const eliminated = this.eliminatedIds.has(option.id);
    if (!this.roundRevealed) {
      return { 'is-eliminated': eliminated };
    }
    const isTarget = this.currentRound?.target.id === option.id;
    const isSelected = this.selectedOptionId === option.id;
    return {
      'is-correct': isTarget,
      'is-wrong': isSelected && !isTarget,
      'is-dimmed': !isTarget && !isSelected,
    };
  }

  // ─── Internals (Timers, Audio, Storage, SEO) ─────────────────────────────

  private startCountdownTimer(): void {
    this.clearTickInterval();
    if (!this.isBrowser) return;

    this.ngZone.runOutsideAngular(() => {
      this.tickInterval = setInterval(() => {
        this.ngZone.run(() => {
          if (this.phase !== 'playing') {
            this.clearTickInterval();
            return;
          }
          if (this.gameFormat === 'arcade' && this.roundRevealed) return;

          this.timeLeft = Math.max(0, this.timeLeft - 1);

          if (this.isLowTime && this.timeLeft > 0) {
            this.playSound('tick');
          }

          if (this.timeLeft <= 0) {
            this.clearTickInterval();
            this.handleTimeout();
          }
        });
      }, 1000);
    });
  }

  private triggerMilestone(message: string): void {
    this.milestoneBanner = message;
    if (!this.isBrowser) return;
    if (this.milestoneTimeout) clearTimeout(this.milestoneTimeout);
    this.milestoneTimeout = setTimeout(() => {
      this.milestoneBanner = '';
    }, 2400);
  }

  private clearTickInterval(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private clearTimers(): void {
    this.clearTickInterval();
    if (this.advanceTimeout) {
      clearTimeout(this.advanceTimeout);
      this.advanceTimeout = null;
    }
    if (this.milestoneTimeout) {
      clearTimeout(this.milestoneTimeout);
      this.milestoneTimeout = null;
    }
    if (this.copiedTimeout) {
      clearTimeout(this.copiedTimeout);
      this.copiedTimeout = null;
    }
  }

  private syncBodyState(): void {
    if (!this.isBrowser) return;
    document.body.dataset['state'] = this.phase;
  }

  private blurActiveButton(): void {
    if (!this.isBrowser) return;
    const el = document.activeElement as HTMLElement | null;
    el?.blur?.();
  }

  private loadStats(): void {
    if (!this.isBrowser) return;
    try {
      const raw = localStorage.getItem(STATS_STORAGE_KEY);
      if (raw) {
        this.statsByMode = JSON.parse(raw);
      } else {
        const legacyBest = Number(localStorage.getItem('bestScore')) || 0;
        if (legacyBest > 0) {
          this.statsByMode = {
            arcade_clubs: { bestScore: legacyBest * 100, bestStreak: legacyBest, gamesPlayed: 1 },
          };
        }
      }
    } catch {
      this.statsByMode = {};
    }
  }

  private saveStats(): void {
    if (!this.isBrowser) return;
    try {
      localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(this.statsByMode));
    } catch {
      // Ignore storage quota errors
    }
  }

  private fireConfetti(particleCount: number, spread: number): void {
    if (!this.isBrowser || this.prefersReducedMotion()) return;
    try {
      confetti({
        particleCount,
        spread,
        origin: { y: 0.58 },
        zIndex: 1200,
      });
    } catch {
      // Ignore confetti errors
    }
  }

  private prefersReducedMotion(): boolean {
    if (!this.isBrowser || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private getAudioContext(): AudioContext | null {
    if (!this.isBrowser || !this.soundEnabled) return null;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      if (!this.audioCtx) this.audioCtx = new Ctor();
      if (this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume();
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private playSound(kind: 'correct' | 'wrong' | 'powerup' | 'milestone' | 'record' | 'tick'): void {
    if (!this.soundEnabled) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      if (kind === 'correct') {
        const pitchBoost = Math.min(this.streak, 10) * 28;
        this.tone(ctx, 520 + pitchBoost, 680 + pitchBoost, 0.14, 'sine', 0.07, now);
      } else if (kind === 'wrong') {
        this.tone(ctx, 210, 130, 0.22, 'sawtooth', 0.05, now);
      } else if (kind === 'powerup') {
        this.tone(ctx, 420, 760, 0.16, 'triangle', 0.055, now);
      } else if (kind === 'tick') {
        this.tone(ctx, 780, 620, 0.04, 'triangle', 0.03, now);
      } else if (kind === 'milestone' || kind === 'record') {
        const notes = kind === 'record' ? [523.25, 659.25, 783.99, 1046.5] : [523.25, 659.25, 783.99];
        notes.forEach((freq, i) => {
          this.tone(ctx, freq, freq, 0.2, 'sine', 0.065, now + i * 0.07);
        });
      }
    } catch {
      // Ignore Web Audio errors
    }
  }

  private tone(
    ctx: AudioContext,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    startTime: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, startTime + durationSec);
    }
    gain.gain.setValueAtTime(0.001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.02);
  }

  private closeAudioContext(): void {
    if (this.audioCtx) {
      try {
        void this.audioCtx.close();
      } catch {
        // Ignore close errors
      }
      this.audioCtx = null;
    }
  }

  private setupSeo(): void {
    this.seoService.updateSeo({
      title: 'Guess the Club & Country Quiz',
      description: 'Competitive football crest quiz featuring worldwide clubs and national teams. Play Arcade Survival or 60s Blitz with combos, speed bonuses, and country clues.',
      keywords: 'football quiz, guess the club, national teams quiz, soccer trivia, football crests',
      url: 'https://football-clubs-worldwide.vercel.app/game',
      type: 'website',
    });
  }
}
