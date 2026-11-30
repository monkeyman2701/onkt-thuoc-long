import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Mic, Moon, Sun, Sunrise } from 'lucide-react';
import {
  DailyCheckIn,
  MicAttempt,
  ReminderSlot,
  Verse,
  VerseProgress,
} from '../types';
import { getQuickReviewVerseNumbers, getTodayDateString } from '../utils/schedule';

interface OverviewDashboardProps {
  verses: Verse[];
  progress: Record<number, VerseProgress>;
  history: MicAttempt[];
  dailyCheckIns: DailyCheckIn;
  onToggleCheckIn: (dateKey: string, slot: ReminderSlot) => void;
  onPracticeVerseWithMic: (verseNumber: number) => void;
  onLaunchQuickReview: () => void;
}

const REMINDER_SLOTS: {
  slot: ReminderSlot;
  label: string;
  timeHint: string;
  goal: string;
  Icon: React.FC<{ className?: string }>;
}[] = [
  {
    slot: 'morning',
    label: 'Buổi sáng',
    timeHint: '06:30 – 07:00',
    goal: 'Đọc nghe & nạp câu mới khi đầu óc tỉnh táo',
    Icon: Sunrise,
  },
  {
    slot: 'noon',
    label: 'Buổi trưa',
    timeHint: '12:15 – 12:30',
    goal: 'Ôn nhanh 5 phút bằng Flashcard hoặc Che chữ',
    Icon: Sun,
  },
  {
    slot: 'evening',
    label: 'Buổi tối',
    timeHint: '21:00 – 21:30',
    goal: 'Đọc thuộc qua mic & nhờ Giám khảo AI chấm điểm',
    Icon: Moon,
  },
];

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  verses,
  progress,
  history,
  dailyCheckIns,
  onToggleCheckIn,
  onPracticeVerseWithMic,
  onLaunchQuickReview,
}) => {
  const [expandedAttemptId, setExpandedAttemptId] = useState<string | null>(null);
  const todayKey = getTodayDateString();
  const todayCheck = dailyCheckIns[todayKey] ?? {};

  // Dữ liệu biểu đồ tiến độ 4 ngày
  const dayStats = useMemo(() => {
    return [1, 2, 3, 4].map((dayNum) => {
      const attempts = history.filter((h) => h.dayNumber === dayNum);
      const avg =
        attempts.length > 0
          ? Math.round(attempts.reduce((sum, a) => sum + a.accuracy, 0) / attempts.length)
          : 0;
      const best =
        attempts.length > 0
          ? Math.max(...attempts.map((a) => a.accuracy))
          : 0;
      return {
        dayNum,
        count: attempts.length,
        avg,
        best,
      };
    });
  }, [history]);

  // Danh sách câu yếu nhất
  const weakVerses = useMemo(() => {
    const priorityNums = getQuickReviewVerseNumbers(verses, progress, 6);
    return priorityNums
      .map((num) => ({
        verse: verses.find((v) => v.number === num),
        prog: progress[num],
      }))
      .filter((item): item is { verse: Verse; prog: VerseProgress } => Boolean(item.verse && item.prog));
  }, [verses, progress]);

  const statusCounts = useMemo(() => {
    const values = Object.values(progress);
    return {
      mastered: values.filter((v) => v.status === 'mastered').length,
      learning: values.filter((v) => v.status === 'learning').length,
      fresh: values.filter((v) => v.status === 'new').length,
    };
  }, [progress]);

  return (
    <div className="space-y-6">
      {/* Hàng 1: Gợi ý nhắc giờ học Sáng - Trưa - Tối */}
      <section className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
              Nhịp ôn tập gợi ý hôm nay
            </h2>
            <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Chia nhỏ 3 khung giờ Sáng · Trưa · Tối giúp nhớ sâu và không bị ngợp.
            </p>
          </div>
          <span className="font-mono-nums text-xs text-stone-500 dark:text-stone-400">
            {[todayCheck.morning, todayCheck.noon, todayCheck.evening].filter(Boolean).length}/3 buổi
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {REMINDER_SLOTS.map(({ slot, label, timeHint, goal, Icon }) => {
            const done = Boolean(todayCheck[slot]);
            return (
              <button
                key={slot}
                type="button"
                onClick={() => onToggleCheckIn(todayKey, slot)}
                className={`min-h-[76px] p-3.5 rounded-xl border text-left transition-colors flex items-start justify-between gap-3 ${
                  done
                    ? 'border-[#1B5E4A] dark:border-[#5EC2A3] bg-[#1B5E4A]/8 dark:bg-[#5EC2A3]/12'
                    : 'border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800/50'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
                    <Icon className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
                    <span>{label}</span>
                    <span className="font-mono-nums text-xs font-normal text-stone-500 dark:text-stone-400">
                      {timeHint}
                    </span>
                  </div>
                  <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                    {goal}
                  </p>
                </div>

                <span
                  className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                    done
                      ? 'bg-[#1B5E4A] dark:bg-[#5EC2A3] border-transparent text-white dark:text-stone-950'
                      : 'border-stone-300 dark:border-stone-600'
                  }`}
                >
                  {done && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hàng 2: Biểu đồ tiến độ theo ngày + Trạng thái 21 câu */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Biểu đồ điểm đọc mic theo ngày
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Điểm trung bình và điểm cao nhất qua 4 ngày học
              </p>
            </div>
            <span className="font-mono-nums text-xs text-stone-500 dark:text-stone-400">
              {history.length} lượt đọc
            </span>
          </div>

          <div className="h-48 flex items-end justify-around gap-4 pt-6 pb-2 border-b border-stone-100 dark:border-stone-800">
            {dayStats.map((d) => {
              const barHeight = d.count > 0 ? Math.max(14, d.avg) : 4;
              return (
                <div key={d.dayNum} className="flex-1 flex flex-col items-center h-full justify-end">
                  <div className="font-mono-nums text-xs font-semibold text-stone-700 dark:text-stone-200 mb-1.5">
                    {d.count > 0 ? `${d.avg}%` : '—'}
                  </div>
                  <div className="w-full max-w-[44px] h-32 bg-stone-100 dark:bg-stone-800 rounded-t-lg flex items-end overflow-hidden">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-300 ${
                        d.avg >= 90
                          ? 'bg-[#1B5E4A] dark:bg-[#5EC2A3]'
                          : d.count > 0
                            ? 'bg-[#1B5E4A]/70 dark:bg-[#5EC2A3]/70'
                            : 'bg-stone-200 dark:bg-stone-700'
                      }`}
                      style={{ height: `${barHeight}%` }}
                    />
                  </div>
                  <div className="mt-2 text-xs font-medium text-stone-700 dark:text-stone-300">
                    Ngày {d.dayNum}
                  </div>
                  <div className="font-mono-nums text-[11px] text-stone-400 dark:text-stone-500">
                    {d.count} lượt
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-600 dark:text-stone-300">
            <span className="font-mono-nums">Thuộc: {statusCounts.mastered} câu</span>
            <span className="font-mono-nums">Đang học: {statusCounts.learning} câu</span>
            <span className="font-mono-nums">Mới: {statusCounts.fresh} câu</span>
          </div>
        </section>

        {/* Bản đồ trạng thái 21 câu */}
        <section className="lg:col-span-6 bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Trạng thái 21 câu Lu-ca 2:1-21
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Bấm vào một câu để luyện đọc mic ngay
              </p>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 21 }, (_, i) => i + 1).map((num) => {
              const p = progress[num];
              const st = p?.status ?? 'new';
              const style =
                st === 'mastered'
                  ? 'border-[#1B5E4A] dark:border-[#5EC2A3] bg-[#1B5E4A] dark:bg-[#5EC2A3] text-white dark:text-stone-950'
                  : st === 'learning'
                    ? 'border-amber-400 dark:border-amber-600 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
                    : 'border-stone-200 dark:border-stone-700 bg-[#FAF9F6] dark:bg-[#111315] text-stone-600 dark:text-stone-400';

              return (
                <button
                  key={num}
                  type="button"
                  onClick={() => onPracticeVerseWithMic(num)}
                  title={`Câu ${num}: ${st === 'mastered' ? 'Thuộc' : st === 'learning' ? 'Đang học' : 'Mới'}${
                    p?.lastScore !== null ? ` (${p.lastScore}%)` : ''
                  }`}
                  className={`min-h-[48px] rounded-xl border font-mono-nums text-sm font-bold flex flex-col items-center justify-center transition-transform active:scale-95 ${style}`}
                >
                  <span>{num}</span>
                  {p?.lastScore !== null && (
                    <span className="text-[10px] font-normal opacity-85">{p.lastScore}%</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-stone-600 dark:text-stone-300">
            <span>Xanh đậm: Thuộc (≥90% × 2)</span>
            <span>Vàng: Đang học</span>
            <span>Xám: Mới</span>
          </div>
        </section>
      </div>

      {/* Hàng 3: Câu yếu nhất & Lịch sử các lần đọc mic */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Danh sách câu yếu nhất
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Ưu tiên vào gói &quot;Ôn nhanh 5 phút&quot;
              </p>
            </div>
            <button
              type="button"
              onClick={onLaunchQuickReview}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#1B5E4A] dark:bg-[#4CA88B] text-white dark:text-stone-950 text-xs font-semibold whitespace-nowrap"
            >
              Ôn nhanh ngay
            </button>
          </div>

          {weakVerses.length === 0 ? (
            <p className="text-sm text-stone-500 dark:text-stone-400">
              Chưa có dữ liệu các câu.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100 dark:divide-stone-800">
              {weakVerses.map(({ verse, prog }) => (
                <li key={verse.number} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                      <span className="font-mono-nums font-bold text-stone-900 dark:text-stone-100">
                        Câu {verse.number}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-nums">
                        {prog.lastScore !== null ? `Gần nhất ${prog.lastScore}%` : 'Chưa đọc mic'}
                      </span>
                      {prog.errorCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-nums text-red-600 dark:text-red-400">
                            {prog.errorCount} lần dưới 90%
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-scripture text-sm text-stone-700 dark:text-stone-300 truncate mt-1">
                      {verse.text}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onPracticeVerseWithMic(verse.number)}
                    aria-label={`Luyện mic câu ${verse.number}`}
                    className="min-h-[40px] min-w-[40px] rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 flex items-center justify-center shrink-0"
                  >
                    <Mic className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="lg:col-span-7 bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-4">
            Lịch sử các lần đọc mic
          </h2>

          {history.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-500 dark:text-stone-400">
              Chưa có lượt đọc mic nào. Hãy chọn tab &quot;Đọc Mic AI&quot; để Giám khảo AI chấm điểm lần đầu.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {history.slice(0, 15).map((item) => {
                const isOpen = expandedAttemptId === item.id;
                const dateStr = new Date(item.timestamp).toLocaleString('vi-VN', {
                  day: '2-digit',
                  month: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                });

                return (
                  <div key={item.id} className="py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedAttemptId(isOpen ? null : item.id)}
                      className="w-full text-left flex items-center justify-between gap-3 min-h-[44px]"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {item.scopeLabel} · {item.isMockExam ? 'Thi thử' : 'Nhắc bài'}
                        </div>
                        <div className="text-xs text-stone-500 dark:text-stone-400 font-mono-nums mt-0.5">
                          {dateStr} · Ngày {item.dayNumber}/4 · {item.durationSeconds}s · Số câu {item.verseNumberScore}% · Nội dung {item.contentScore}%
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono-nums text-base font-bold ${
                            item.accuracy >= 90
                              ? 'text-[#1B5E4A] dark:text-[#5EC2A3]'
                              : item.accuracy >= 70
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {item.accuracy}%
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 text-stone-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-stone-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="mt-2.5 rounded-xl bg-[#FAF9F6] dark:bg-[#111315] border border-stone-200/80 dark:border-stone-800 p-3.5 text-xs sm:text-sm space-y-2">
                        <div className="font-mono-nums text-xs text-stone-600 dark:text-stone-300">
                          Số câu: {item.verseNumberScore}% · Nội dung: {item.contentScore}% · Thứ tự: {item.orderScore}%
                        </div>
                        {item.numberErrors.length > 0 && (
                          <div className="text-xs text-red-700 dark:text-red-300">
                            {item.numberErrors.join(' · ')}
                          </div>
                        )}
                        <div>
                          <span className="font-semibold text-stone-600 dark:text-stone-300">
                            Đoạn đã đọc:
                          </span>
                          <p className="font-scripture text-stone-800 dark:text-stone-200 mt-1">
                            {item.spokenText || '(Không có nội dung)'}
                          </p>
                        </div>
                        {item.aiFeedback && (
                          <div className="pt-2 border-t border-stone-200 dark:border-stone-800">
                            <span className="font-semibold text-[#1B5E4A] dark:text-[#5EC2A3]">
                              Giám khảo AI:
                            </span>
                            <p className="text-stone-700 dark:text-stone-300 mt-1">
                              {item.aiFeedback.praise}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
