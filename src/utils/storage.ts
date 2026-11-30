import { AppState, VerseProgress } from '../types';
import { DEFAULT_LUKE_2_1_21_RAW } from './defaultPassage';
import { calculateDayFromStartDate, getTodayDateString } from './schedule';
import { parseLukeVerses } from './verseParser';

const STORAGE_KEY = 'luke_2_1_21_memorizer_v1';

export function createInitialProgress(): Record<number, VerseProgress> {
  const map: Record<number, VerseProgress> = {};
  for (let i = 1; i <= 21; i++) {
    map[i] = {
      verseNumber: i,
      status: 'new',
      consecutiveHighScores: 0,
      lastScore: null,
      lastNumberCorrect: undefined,
      attempts: 0,
      errorCount: 0,
      lastPracticedAt: null,
    };
  }
  return map;
}

export function getDefaultState(): AppState {
  const startDate = getTodayDateString();
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const defaultParsed = parseLukeVerses(DEFAULT_LUKE_2_1_21_RAW);

  return {
    rawInput: DEFAULT_LUKE_2_1_21_RAW,
    verses: defaultParsed.verses,
    startDate,
    selectedDay: 1,
    progress: createInitialProgress(),
    history: [],
    dailyCheckIns: {},
    theme: prefersDark ? 'dark' : 'light',
    fontSize: 'large',
  };
}

export function loadAppState(): AppState {
  const fallback = getDefaultState();
  if (typeof window === 'undefined') return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    const startDate = typeof parsed.startDate === 'string' && parsed.startDate ? parsed.startDate : fallback.startDate;
    const baseProgress = createInitialProgress();

    if (parsed.progress && typeof parsed.progress === 'object') {
      for (let i = 1; i <= 21; i++) {
        const item = parsed.progress[i];
        if (item) {
          baseProgress[i] = { ...baseProgress[i], ...item, verseNumber: i };
        }
      }
    }

    const hasSavedVerses = Array.isArray(parsed.verses) && parsed.verses.length > 0;

    return {
      rawInput: hasSavedVerses && typeof parsed.rawInput === 'string' ? parsed.rawInput : fallback.rawInput,
      verses: hasSavedVerses ? parsed.verses! : fallback.verses,
      startDate,
      selectedDay:
        typeof parsed.selectedDay === 'number' && parsed.selectedDay >= 1 && parsed.selectedDay <= 4
          ? parsed.selectedDay
          : calculateDayFromStartDate(startDate),
      progress: baseProgress,
      history: Array.isArray(parsed.history)
        ? parsed.history.slice(0, 60).map((h) => ({
            ...h,
            verseNumberScore: typeof h.verseNumberScore === 'number' ? h.verseNumberScore : h.accuracy,
            contentScore: typeof h.contentScore === 'number' ? h.contentScore : h.accuracy,
            orderScore: typeof h.orderScore === 'number' ? h.orderScore : 100,
            numberErrors: Array.isArray(h.numberErrors) ? h.numberErrors : [],
          }))
        : [],
      dailyCheckIns: parsed.dailyCheckIns && typeof parsed.dailyCheckIns === 'object' ? parsed.dailyCheckIns : {},
      theme: parsed.theme === 'dark' || parsed.theme === 'light' ? parsed.theme : fallback.theme,
      fontSize:
        parsed.fontSize === 'normal' || parsed.fontSize === 'large' || parsed.fontSize === 'xlarge'
          ? parsed.fontSize
          : 'large',
    };
  } catch {
    return fallback;
  }
}

export function saveAppState(state: AppState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
