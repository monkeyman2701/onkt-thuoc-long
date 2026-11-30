export interface Verse {
  number: number;
  text: string;
}

export type VerseStatus = 'new' | 'learning' | 'mastered';

export interface VerseProgress {
  verseNumber: number;
  status: VerseStatus;
  consecutiveHighScores: number;
  lastScore: number | null;
  lastNumberCorrect?: boolean;
  attempts: number;
  errorCount: number;
  lastPracticedAt: string | null;
}

export interface AiExaminerFeedback {
  praise: string;
  topMistakes: string[];
  memoryTips: string[];
  closingNote: string;
}

export type ScopeType =
  | 'verse'
  | 'today-new'
  | 'today-review'
  | 'quick-review'
  | 'full';

export interface MicAttempt {
  id: string;
  timestamp: string;
  dayNumber: number;
  scopeType: ScopeType;
  scopeLabel: string;
  verseNumbers: number[];
  isMockExam: boolean;
  durationSeconds: number;
  accuracy: number;
  verseNumberScore: number;
  contentScore: number;
  orderScore: number;
  spokenText: string;
  missingCount: number;
  wrongCount: number;
  extraCount: number;
  skippedVerses: number[];
  numberErrors: string[];
  aiFeedback?: AiExaminerFeedback;
}

export type ReminderSlot = 'morning' | 'noon' | 'evening';

export interface DailyCheckIn {
  [dateKey: string]: {
    morning?: boolean;
    noon?: boolean;
    evening?: boolean;
  };
}

export type StudyMode = 'listen' | 'cloze' | 'fill' | 'number-drill' | 'mic' | 'flashcard';
export type MainTab = 'study' | 'overview';
export type FontSizeOption = 'normal' | 'large' | 'xlarge';
export type ThemeOption = 'light' | 'dark';

export interface AppState {
  rawInput: string;
  verses: Verse[];
  startDate: string; // YYYY-MM-DD
  selectedDay: number; // 1..4
  progress: Record<number, VerseProgress>;
  history: MicAttempt[];
  dailyCheckIns: DailyCheckIn;
  theme: ThemeOption;
  fontSize: FontSizeOption;
}
