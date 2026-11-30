import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Eye, RotateCw, X } from 'lucide-react';
import { FontSizeOption, Verse, VerseProgress } from '../types';
import { numberToVietnameseWords } from '../utils/vietnameseDiff';

interface FlashcardModeProps {
  verses: Verse[];
  progress: Record<number, VerseProgress>;
  fontSize: FontSizeOption;
  onSelfGrade: (verseNumber: number, mastered: boolean) => void;
}

export const FlashcardMode: React.FC<FlashcardModeProps> = ({
  verses,
  progress,
  fontSize,
  onSelfGrade,
}) => {
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [showOpeningWords, setShowOpeningWords] = useState(true);

  useEffect(() => {
    if (index >= verses.length) {
      setIndex(0);
      setFlipped(false);
    }
  }, [verses.length, index]);

  if (verses.length === 0) return null;

  const currentVerse = verses[Math.min(index, verses.length - 1)];
  const currentProgress = progress[currentVerse.number];
  const openingSnippet = currentVerse.text.trim().split(/\s+/).slice(0, 4).join(' ');
  const numWord = numberToVietnameseWords(currentVerse.number);
  const capNumWord = numWord.charAt(0).toUpperCase() + numWord.slice(1);

  const fontClass =
    fontSize === 'xlarge'
      ? 'text-2xl sm:text-3xl leading-[1.7]'
      : fontSize === 'large'
        ? 'text-xl sm:text-2xl leading-[1.7]'
        : 'text-lg sm:text-xl leading-[1.65]';

  const goTo = (nextIdx: number) => {
    setIndex((nextIdx + verses.length) % verses.length);
    setFlipped(false);
  };

  const handleGrade = (mastered: boolean) => {
    onSelfGrade(currentVerse.number, mastered);
    if (index < verses.length - 1) {
      goTo(index + 1);
    } else {
      setFlipped(false);
    }
  };

  const statusLabel =
    currentProgress?.status === 'mastered'
      ? 'Đã thuộc'
      : currentProgress?.status === 'learning'
        ? 'Đang học'
        : 'Mới';

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 font-mono-nums">
          Thẻ {index + 1} / {verses.length} · Câu {currentVerse.number} · {statusLabel}
        </div>

        <button
          type="button"
          onClick={() => setShowOpeningWords((s) => !s)}
          className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Eye className="w-3.5 h-3.5" />
          <span>{showOpeningWords ? 'Ẩn gợi ý 4 từ đầu' : 'Hiện 4 từ đầu'}</span>
        </button>
      </div>

      {/* Mặt thẻ Flashcard */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setFlipped((f) => !f)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setFlipped((f) => !f);
          }
        }}
        className="min-h-[280px] sm:min-h-[320px] bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-6 sm:p-10 flex flex-col justify-between cursor-pointer select-none hover:border-stone-300 dark:hover:border-stone-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B5E4A]"
      >
        <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
          <span className="font-mono-nums font-semibold text-[#1B5E4A] dark:text-[#5EC2A3]">
            Lu-ca 2:{currentVerse.number}
          </span>
          <span className="inline-flex items-center gap-1">
            <RotateCw className="w-3.5 h-3.5" />
            <span>{flipped ? 'Đáp án đầy đủ (kèm số câu)' : 'Bấm để lật xem đáp án'}</span>
          </span>
        </div>

        <div className="my-auto py-6 text-center">
          {!flipped ? (
            <div className="space-y-4">
              <div className="text-3xl sm:text-4xl font-bold font-mono-nums text-stone-900 dark:text-stone-100">
                Câu {currentVerse.number}
              </div>
              <div className="text-sm sm:text-base font-medium text-[#1B5E4A] dark:text-[#5EC2A3]">
                Bắt đầu đọc: &ldquo;{capNumWord}, ...&rdquo;
              </div>
              {showOpeningWords ? (
                <p className={`font-scripture text-stone-700 dark:text-stone-200 ${fontClass}`}>
                  &ldquo;{capNumWord}, {openingSnippet} ...&rdquo;
                </p>
              ) : (
                <p className="text-sm text-stone-500 dark:text-stone-400">
                  Hãy đọc cả số câu ({capNumWord}) và trọn vẹn câu {currentVerse.number} rồi bấm vào thẻ.
                </p>
              )}
            </div>
          ) : (
            <p className={`font-scripture text-stone-900 dark:text-stone-100 text-left sm:text-center ${fontClass}`}>
              <span className="font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] mr-2">
                {capNumWord},
              </span>
              {currentVerse.text}
            </p>
          )}
        </div>

        <div className="text-center text-xs text-stone-400 dark:text-stone-500">
          {flipped ? 'Tự đánh giá mức độ nhớ bên dưới' : 'Chạm vào thẻ để lật'}
        </div>
      </div>

      {/* Điều hướng & Tự chấm */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            className="min-h-[48px] flex-1 sm:flex-none px-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Câu trước</span>
          </button>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            className="min-h-[48px] flex-1 sm:flex-none px-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Câu sau</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleGrade(false)}
            className="min-h-[48px] flex-1 sm:flex-none px-5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/30 hover:bg-red-100/70 dark:hover:bg-red-950/50 text-red-800 dark:text-red-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>Chưa thuộc</span>
          </button>

          <button
            type="button"
            onClick={() => handleGrade(true)}
            className="min-h-[48px] flex-1 sm:flex-none px-5 rounded-xl bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] text-white dark:text-stone-950 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>Thuộc</span>
          </button>
        </div>
      </div>
    </div>
  );
};
