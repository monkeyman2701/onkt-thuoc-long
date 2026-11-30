import React from 'react';
import { Calendar, CheckCircle2, Clock, Flame, Mic, Sparkles } from 'lucide-react';
import { VerseProgress } from '../types';
import { FOUR_DAY_PLAN, getRangeNumbers } from '../utils/schedule';

interface StudyScheduleCardProps {
  selectedDay: number;
  startDate: string;
  progress: Record<number, VerseProgress>;
  totalVerses: number;
  quickReviewCount: number;
  onSelectDay: (day: number) => void;
  onChangeStartDate: (newDate: string) => void;
  onQuickLaunch: (scope: 'today-new' | 'today-review' | 'quick-review' | 'full', mode: 'listen' | 'mic', isMockExam?: boolean) => void;
}

export const StudyScheduleCard: React.FC<StudyScheduleCardProps> = ({
  selectedDay,
  startDate,
  progress,
  totalVerses,
  quickReviewCount,
  onSelectDay,
  onChangeStartDate,
  onQuickLaunch,
}) => {
  const plan = FOUR_DAY_PLAN.find((p) => p.day === selectedDay) ?? FOUR_DAY_PLAN[0];

  const masteredCount = Object.values(progress).filter((p) => p.status === 'mastered').length;
  const learningCount = Object.values(progress).filter((p) => p.status === 'learning').length;
  const targetDenom = Math.max(totalVerses, 21);
  const pct = Math.round((masteredCount / targetDenom) * 100);

  const reviewNums = getRangeNumbers(plan.reviewRange);
  const newNums = getRangeNumbers(plan.newRange);

  return (
    <section className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-stone-100 dark:border-stone-800">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400 mb-1">
            <span className="font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] font-mono-nums">
              Ngày {selectedDay}/4
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">{masteredCount}/{targetDenom} câu đã thuộc</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-nums">{learningCount} đang học</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
            {plan.title}
          </h2>
          <p className="text-sm text-stone-600 dark:text-stone-300 mt-1">
            {plan.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <label className="flex items-center gap-2 text-xs sm:text-sm text-stone-600 dark:text-stone-300">
            <Calendar className="w-4 h-4 text-stone-400" />
            <span>Ngày bắt đầu:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onChangeStartDate(e.target.value)}
              className="min-h-[40px] rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAF9F6] dark:bg-[#111315] px-2.5 py-1 text-xs sm:text-sm font-mono-nums text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#1B5E4A]"
            />
          </label>
        </div>
      </div>

      {/* Thanh tiến độ */}
      <div className="mt-4">
        <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400 mb-1.5">
          <span>Tiến độ thuộc lòng (đạt ≥ 90% và đúng số câu 2 lần liên tiếp)</span>
          <span className="font-mono-nums font-semibold text-stone-800 dark:text-stone-200">{pct}%</span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#1B5E4A] dark:bg-[#5EC2A3] transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* Chuyển ngày thủ công 1-4 */}
      <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {FOUR_DAY_PLAN.map((d) => {
          const active = d.day === selectedDay;
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => onSelectDay(d.day)}
              className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors ${
                active
                  ? 'border-[#1B5E4A] dark:border-[#5EC2A3] bg-[#1B5E4A]/8 dark:bg-[#5EC2A3]/12 text-stone-900 dark:text-stone-100'
                  : 'border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800/50 text-stone-600 dark:text-stone-300'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`text-xs font-semibold font-mono-nums ${active ? 'text-[#1B5E4A] dark:text-[#5EC2A3]' : ''}`}>
                  Ngày {d.day}
                </span>
                {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#1B5E4A] dark:text-[#5EC2A3]" />}
              </div>
              <div className="text-xs truncate mt-0.5 font-medium">{d.shortLabel}</div>
            </button>
          );
        })}
      </div>

      {/* Lối tắt nhiệm vụ trong ngày */}
      <div className="mt-4 pt-4 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center gap-2.5">
        {reviewNums.length > 0 && (
          <button
            type="button"
            onClick={() => onQuickLaunch('today-review', 'mic', false)}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <span>Ôn bài cũ ({reviewNums[0]}–{reviewNums[reviewNums.length - 1]})</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onQuickLaunch('today-new', 'listen', false)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] text-white dark:text-stone-950 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Sparkles className="w-4 h-4" />
          <span>Học mới ({newNums[0]}–{newNums[newNums.length - 1]})</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickLaunch('quick-review', 'mic', false)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Flame className="w-4 h-4 text-orange-600 dark:text-orange-400" />
          <span>Ôn nhanh 5 phút ({quickReviewCount} câu)</span>
        </button>

        <button
          type="button"
          onClick={() => onQuickLaunch('full', 'mic', true)}
          className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap"
        >
          <Mic className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
          <span>{plan.hasFullExamGoal ? 'Thi thử toàn bài 1–21' : 'Thử đọc 1–21'}</span>
        </button>
      </div>
    </section>
  );
};
