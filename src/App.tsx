import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Edit3,
  EyeOff,
  Layers,
  Mic,
  Moon,
  PenLine,
  Sun,
  Volume2,
} from 'lucide-react';
import { ClozeMode } from './components/ClozeMode';
import { ExaminerMicMode } from './components/ExaminerMicMode';
import { FillBlankMode } from './components/FillBlankMode';
import { FlashcardMode } from './components/FlashcardMode';
import { NumberDrillMode } from './components/NumberDrillMode';
import { OverviewDashboard } from './components/OverviewDashboard';
import { ReadListenMode } from './components/ReadListenMode';
import { StudyScheduleCard } from './components/StudyScheduleCard';
import { TextSetupScreen } from './components/TextSetupScreen';
import {
  AiExaminerFeedback,
  AppState,
  FontSizeOption,
  MainTab,
  MicAttempt,
  ReminderSlot,
  ScopeType,
  StudyMode,
  Verse,
} from './types';
import {
  calculateDayFromStartDate,
  FOUR_DAY_PLAN,
  getQuickReviewVerseNumbers,
  getRangeNumbers,
} from './utils/schedule';
import { createInitialProgress, loadAppState, saveAppState } from './utils/storage';
import { VerseScoreSummary } from './utils/vietnameseDiff';

const STUDY_MODES: { id: StudyMode; label: string; Icon: typeof Volume2 }[] = [
  { id: 'listen', label: 'Đọc & Nghe', Icon: Volume2 },
  { id: 'cloze', label: 'Che chữ', Icon: EyeOff },
  { id: 'fill', label: 'Điền từ', Icon: PenLine },
  { id: 'number-drill', label: 'Đọc số + câu', Icon: BookOpen },
  { id: 'mic', label: 'Đọc Mic AI', Icon: Mic },
  { id: 'flashcard', label: 'Flashcard', Icon: Layers },
];

export default function App() {
  const [state, setState] = useState<AppState>(() => loadAppState());
  const [isEditingText, setIsEditingText] = useState<boolean>(false);
  const [mainTab, setMainTab] = useState<MainTab>('study');
  const [studyMode, setStudyMode] = useState<StudyMode>('listen');
  const [scopeType, setScopeType] = useState<ScopeType>('today-new');
  const [selectedSingleVerse, setSelectedSingleVerse] = useState<number>(1);
  const [micInitialMockExam, setMicInitialMockExam] = useState<boolean>(false);

  // Đồng bộ class .dark lên <html> và lưu localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', state.theme === 'dark');
    saveAppState(state);
  }, [state]);

  const dayPlan = useMemo(
    () => FOUR_DAY_PLAN.find((p) => p.day === state.selectedDay) ?? FOUR_DAY_PLAN[0],
    [state.selectedDay]
  );

  const quickReviewNumbers = useMemo(
    () => getQuickReviewVerseNumbers(state.verses, state.progress, 6),
    [state.verses, state.progress]
  );

  const activeScope = useMemo(() => {
    let targetNums: number[] = [];
    let label = '';

    if (scopeType === 'verse') {
      const clamped = Math.max(1, Math.min(state.verses.length || 21, selectedSingleVerse));
      targetNums = [clamped];
      label = `Câu ${clamped}`;
    } else if (scopeType === 'today-new') {
      targetNums = getRangeNumbers(dayPlan.newRange);
      label = `Bài mới Ngày ${dayPlan.day} (Câu ${dayPlan.newRange[0]}–${dayPlan.newRange[1]})`;
    } else if (scopeType === 'today-review') {
      if (dayPlan.reviewRange) {
        targetNums = getRangeNumbers(dayPlan.reviewRange);
        label = `Ôn bài cũ Ngày ${dayPlan.day} (Câu ${dayPlan.reviewRange[0]}–${dayPlan.reviewRange[1]})`;
      } else {
        targetNums = getRangeNumbers(dayPlan.newRange);
        label = `Câu ${dayPlan.newRange[0]}–${dayPlan.newRange[1]}`;
      }
    } else if (scopeType === 'quick-review') {
      targetNums = quickReviewNumbers;
      label = `Ôn nhanh 5 phút (${quickReviewNumbers.length} câu ưu tiên)`;
    } else {
      targetNums = state.verses.map((v) => v.number);
      label = `Toàn bộ Lu-ca 2:1-${state.verses.length || 21}`;
    }

    const numSet = new Set(targetNums);
    const filtered = state.verses.filter((v) => numSet.has(v.number));
    return {
      verses: filtered.length > 0 ? filtered : state.verses.slice(0, 5),
      label,
    };
  }, [scopeType, selectedSingleVerse, dayPlan, quickReviewNumbers, state.verses]);

  const handleSaveVerses = (rawInput: string, verses: Verse[], resetProgress: boolean) => {
    setState((prev) => ({
      ...prev,
      rawInput,
      verses,
      progress: resetProgress ? createInitialProgress() : prev.progress,
      history: resetProgress ? [] : prev.history,
    }));
    setIsEditingText(false);
  };

  const handleChangeStartDate = (newDate: string) => {
    if (!newDate) return;
    const computedDay = calculateDayFromStartDate(newDate);
    setState((prev) => ({
      ...prev,
      startDate: newDate,
      selectedDay: computedDay,
    }));
  };

  const handleSelectDay = (day: number) => {
    setState((prev) => ({
      ...prev,
      selectedDay: day,
    }));
    if (day === 1 && scopeType === 'today-review') {
      setScopeType('today-new');
    }
  };

  const handleQuickLaunch = (
    scope: 'today-new' | 'today-review' | 'quick-review' | 'full',
    mode: 'listen' | 'mic',
    isMockExam = false
  ) => {
    setMainTab('study');
    setScopeType(scope);
    setStudyMode(mode);
    setMicInitialMockExam(isMockExam);
  };

  const handleSelectScopeFromMic = (scope: ScopeType, singleVerseNum?: number) => {
    setScopeType(scope);
    if (typeof singleVerseNum === 'number') {
      setSelectedSingleVerse(singleVerseNum);
    }
  };

  const handleRecordComplete = (
    attempt: MicAttempt,
    verseScores: Record<number, VerseScoreSummary>
  ) => {
    setState((prev) => {
      const nextProgress = { ...prev.progress };
      const nowIso = attempt.timestamp;

      for (const [numStr, summary] of Object.entries(verseScores)) {
        const num = Number(numStr);
        const cur = nextProgress[num] ?? {
          verseNumber: num,
          status: 'new',
          consecutiveHighScores: 0,
          lastScore: null,
          attempts: 0,
          errorCount: 0,
          lastPracticedAt: null,
        };

        // Điều kiện Thuộc: đạt từ 90% trở lên VÀ đọc đúng số câu, 2 lần liên tiếp
        const passed =
          !summary.skipped &&
          summary.contentAccuracy >= 90 &&
          summary.numberStatus === 'correct';
        const nextConsecutive = passed ? cur.consecutiveHighScores + 1 : 0;
        const nextStatus =
          nextConsecutive >= 2
            ? 'mastered'
            : cur.status === 'mastered' && summary.contentAccuracy >= 75 && summary.numberStatus === 'correct'
              ? 'mastered'
              : 'learning';

        nextProgress[num] = {
          ...cur,
          status: nextStatus,
          consecutiveHighScores: nextConsecutive,
          lastScore: summary.skipped ? 0 : summary.accuracy,
          lastNumberCorrect: summary.numberStatus === 'correct',
          attempts: cur.attempts + 1,
          errorCount: passed ? cur.errorCount : cur.errorCount + 1,
          lastPracticedAt: nowIso,
        };
      }

      return {
        ...prev,
        progress: nextProgress,
        history: [attempt, ...prev.history].slice(0, 60),
      };
    });
  };

  const handleAttachFeedback = (attemptId: string, feedback: AiExaminerFeedback) => {
    setState((prev) => ({
      ...prev,
      history: prev.history.map((h) =>
        h.id === attemptId ? { ...h, aiFeedback: feedback } : h
      ),
    }));
  };

  const handleFlashcardGrade = (verseNumber: number, mastered: boolean) => {
    setState((prev) => {
      const cur = prev.progress[verseNumber];
      if (!cur) return prev;
      const nowIso = new Date().toISOString();
      return {
        ...prev,
        progress: {
          ...prev.progress,
          [verseNumber]: {
            ...cur,
            status: mastered ? 'mastered' : 'learning',
            consecutiveHighScores: mastered ? Math.max(2, cur.consecutiveHighScores) : 0,
            errorCount: mastered ? cur.errorCount : cur.errorCount + 1,
            lastPracticedAt: nowIso,
          },
        },
      };
    });
  };

  const handleToggleCheckIn = (dateKey: string, slot: ReminderSlot) => {
    setState((prev) => {
      const existing = prev.dailyCheckIns[dateKey] ?? {};
      return {
        ...prev,
        dailyCheckIns: {
          ...prev.dailyCheckIns,
          [dateKey]: {
            ...existing,
            [slot]: !existing[slot],
          },
        },
      };
    });
  };

  const toggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const setFontSize = (size: FontSizeOption) => {
    setState((prev) => ({ ...prev, fontSize: size }));
  };

  const showSetup = state.verses.length === 0 || isEditingText;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F6] text-[#1C1917] dark:bg-[#111315] dark:text-[#F3F2EE]">
      {/* Thanh điều hướng trên cùng (gọn <= 56px) */}
      <header className="sticky top-0 z-30 h-14 bg-[#FAF9F6]/90 dark:bg-[#111315]/90 backdrop-blur-md border-b border-stone-200/80 dark:border-stone-800">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setIsEditingText(false);
              setMainTab('study');
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0"
          >
            Thuộc Lòng Lu-ca 2:1-21
          </button>

          {!showSetup && (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600 dark:text-stone-300">
              <button
                type="button"
                onClick={() => setMainTab('study')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  mainTab === 'study'
                    ? 'border-[#1B5E4A] dark:border-[#5EC2A3] text-stone-900 dark:text-stone-100 font-semibold'
                    : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                Luyện tập
              </button>
              <button
                type="button"
                onClick={() => {
                  setMainTab('study');
                  setStudyMode('mic');
                }}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
              >
                Giám khảo AI
              </button>
              <button
                type="button"
                onClick={() => setMainTab('overview')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  mainTab === 'overview'
                    ? 'border-[#1B5E4A] dark:border-[#5EC2A3] text-stone-900 dark:text-stone-100 font-semibold'
                    : 'border-transparent hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                Tổng quan
              </button>
              <button
                type="button"
                onClick={() => setIsEditingText(true)}
                className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
              >
                Sửa văn bản
              </button>
            </nav>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {!showSetup && (
              <button
                type="button"
                onClick={() => setIsEditingText(true)}
                className="md:hidden min-h-[40px] px-2.5 rounded-lg text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-200/60 dark:hover:bg-stone-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Sửa văn bản</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={state.theme === 'dark' ? 'Chuyển sang giao diện sáng' : 'Chuyển sang giao diện tối'}
              className="min-h-[40px] min-w-[40px] rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center transition-colors shrink-0"
            >
              {state.theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-stone-700" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Nội dung chính */}
      <main className="flex-1 pb-20 md:pb-12">
        {showSetup ? (
          <TextSetupScreen
            initialRawInput={state.rawInput}
            hasExistingVerses={state.verses.length > 0}
            onSave={handleSaveVerses}
            onCancel={state.verses.length > 0 ? () => setIsEditingText(false) : undefined}
          />
        ) : (
          <div className="max-w-6xl mx-auto px-4 py-5 sm:py-8 space-y-6">
            <StudyScheduleCard
              selectedDay={state.selectedDay}
              startDate={state.startDate}
              progress={state.progress}
              totalVerses={state.verses.length}
              quickReviewCount={quickReviewNumbers.length}
              onSelectDay={handleSelectDay}
              onChangeStartDate={handleChangeStartDate}
              onQuickLaunch={handleQuickLaunch}
            />

            {mainTab === 'overview' ? (
              <OverviewDashboard
                verses={state.verses}
                progress={state.progress}
                history={state.history}
                dailyCheckIns={state.dailyCheckIns}
                onToggleCheckIn={handleToggleCheckIn}
                onPracticeVerseWithMic={(num) => {
                  setSelectedSingleVerse(num);
                  setScopeType('verse');
                  setStudyMode('mic');
                  setMicInitialMockExam(false);
                  setMainTab('study');
                }}
                onLaunchQuickReview={() => handleQuickLaunch('quick-review', 'mic', false)}
              />
            ) : (
              <div className="space-y-4">
                {/* Thanh chọn chế độ học & phạm vi câu + cỡ chữ */}
                <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-3 sm:p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {STUDY_MODES.map(({ id, label, Icon }) => {
                        const active = studyMode === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              setStudyMode(id);
                              if (id !== 'mic') setMicInitialMockExam(false);
                            }}
                            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                              active
                                ? 'bg-[#1B5E4A] dark:bg-[#4CA88B] text-white dark:text-stone-950'
                                : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Chọn cỡ chữ dễ đọc */}
                    <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400">
                      <span>Cỡ chữ:</span>
                      {(
                        [
                          { id: 'normal', label: 'Vừa' },
                          { id: 'large', label: 'Lớn' },
                          { id: 'xlarge', label: 'Rất lớn' },
                        ] as { id: FontSizeOption; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFontSize(opt.id)}
                          className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                            state.fontSize === opt.id
                              ? 'border-[#1B5E4A] dark:border-[#5EC2A3] text-[#1B5E4A] dark:text-[#5EC2A3] bg-[#1B5E4A]/8 dark:bg-[#5EC2A3]/12'
                              : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Chọn phạm vi cho các chế độ không phải Mic (Mic có bộ chọn riêng ngay trong màn hình) */}
                  {studyMode !== 'mic' && (
                    <div className="pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-stone-500 dark:text-stone-400 mr-1">
                        Đoạn học:
                      </span>
                      {(
                        [
                          { id: 'today-new', label: `Bài mới (${dayPlan.newRange[0]}–${dayPlan.newRange[1]})` },
                          ...(dayPlan.reviewRange
                            ? [
                                {
                                  id: 'today-review' as ScopeType,
                                  label: `Ôn bài cũ (${dayPlan.reviewRange[0]}–${dayPlan.reviewRange[1]})`,
                                },
                              ]
                            : []),
                          { id: 'quick-review', label: 'Ôn nhanh 5 phút' },
                          { id: 'verse', label: 'Một câu' },
                          { id: 'full', label: `Toàn bộ 1–${state.verses.length}` },
                        ] as { id: ScopeType; label: string }[]
                      ).map((sc) => {
                        const active = scopeType === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            onClick={() => setScopeType(sc.id)}
                            className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                              active
                                ? 'border-[#1B5E4A] dark:border-[#5EC2A3] bg-[#1B5E4A]/10 dark:bg-[#5EC2A3]/15 text-[#1B5E4A] dark:text-[#5EC2A3] font-semibold'
                                : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
                            }`}
                          >
                            {sc.label}
                          </button>
                        );
                      })}

                      {scopeType === 'verse' && (
                        <select
                          value={selectedSingleVerse}
                          onChange={(e) => setSelectedSingleVerse(Number(e.target.value))}
                          aria-label="Chọn câu"
                          className="min-h-[36px] px-2.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAF9F6] dark:bg-[#111315] text-xs font-mono-nums"
                        >
                          {state.verses.map((v) => (
                            <option key={v.number} value={v.number}>
                              Câu {v.number}
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  )}
                </div>

                {/* Khung nội dung từng chế độ học */}
                {studyMode === 'listen' && (
                  <ReadListenMode
                    verses={activeScope.verses}
                    progress={state.progress}
                    fontSize={state.fontSize}
                  />
                )}
                {studyMode === 'cloze' && (
                  <ClozeMode verses={activeScope.verses} fontSize={state.fontSize} />
                )}
                {studyMode === 'fill' && (
                  <FillBlankMode verses={activeScope.verses} fontSize={state.fontSize} />
                )}
                {studyMode === 'number-drill' && (
                  <NumberDrillMode verses={activeScope.verses} fontSize={state.fontSize} />
                )}
                {studyMode === 'flashcard' && (
                  <FlashcardMode
                    verses={activeScope.verses}
                    progress={state.progress}
                    fontSize={state.fontSize}
                    onSelfGrade={handleFlashcardGrade}
                  />
                )}
                {studyMode === 'mic' && (
                  <ExaminerMicMode
                    verses={activeScope.verses}
                    allVerses={state.verses}
                    scopeType={scopeType}
                    scopeLabel={activeScope.label}
                    selectedDay={state.selectedDay}
                    fontSize={state.fontSize}
                    initialMockExam={micInitialMockExam}
                    onSelectScope={handleSelectScopeFromMic}
                    selectedSingleVerse={selectedSingleVerse}
                    onRecordComplete={handleRecordComplete}
                    onAttachFeedback={handleAttachFeedback}
                  />
                )}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Thanh điều hướng dưới cùng trên di động (h-14, nằm trong vùng chạm ngón cái) */}
      {!showSetup && (
        <nav
          aria-label="Điều hướng chính trên điện thoại"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#FAF9F6]/95 dark:bg-[#111315]/95 backdrop-blur-md border-t border-stone-200 dark:border-stone-800 grid grid-cols-3"
        >
          <button
            type="button"
            onClick={() => {
              setMainTab('study');
              if (studyMode === 'mic') setStudyMode('listen');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mainTab === 'study' && studyMode !== 'mic'
                ? 'text-[#1B5E4A] dark:text-[#5EC2A3] font-semibold'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <BookOpen className="w-5 h-5" />
            <span>Luyện tập</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMainTab('study');
              setStudyMode('mic');
            }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mainTab === 'study' && studyMode === 'mic'
                ? 'text-[#1B5E4A] dark:text-[#5EC2A3] font-semibold'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <Mic className="w-5 h-5" />
            <span>Đọc Mic</span>
          </button>

          <button
            type="button"
            onClick={() => setMainTab('overview')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
              mainTab === 'overview'
                ? 'text-[#1B5E4A] dark:text-[#5EC2A3] font-semibold'
                : 'text-stone-500 dark:text-stone-400'
            }`}
          >
            <BarChart3 className="w-5 h-5" />
            <span>Tổng quan</span>
          </button>
        </nav>
      )}
    </div>
  );
}
