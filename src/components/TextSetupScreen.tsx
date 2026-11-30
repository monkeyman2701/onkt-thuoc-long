import React, { useMemo, useState } from 'react';
import { AlertCircle, BookOpen, Check, FileText, RotateCcw } from 'lucide-react';
import { Verse } from '../types';
import { DEFAULT_LUKE_2_1_21_RAW } from '../utils/defaultPassage';
import { parseLukeVerses } from '../utils/verseParser';

interface TextSetupScreenProps {
  initialRawInput: string;
  hasExistingVerses: boolean;
  onSave: (rawInput: string, verses: Verse[], resetProgress: boolean) => void;
  onCancel?: () => void;
}

export const TextSetupScreen: React.FC<TextSetupScreenProps> = ({
  initialRawInput,
  hasExistingVerses,
  onSave,
  onCancel,
}) => {
  const [rawText, setRawText] = useState(initialRawInput);
  const [resetProgress, setResetProgress] = useState(false);

  const parsed = useMemo(() => parseLukeVerses(rawText), [rawText]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsed.verses.length === 0) return;
    onSave(rawText, parsed.verses, resetProgress);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 sm:py-10">
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center gap-2 text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">
          <span>Quản lý văn bản</span>
          <span aria-hidden="true">·</span>
          <span>Phúc Âm Lu-ca 2:1-21</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100 text-balance">
          {hasExistingVerses ? 'Chỉnh sửa văn bản Lu-ca 2:1-21' : 'Dán bản dịch Lu-ca 2:1-21 bạn dùng để thi'}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-stone-600 dark:text-stone-300 max-w-2xl leading-relaxed">
          Ứng dụng đã nạp sẵn bản dịch tiếng Việt 1925 (đủ 21 câu). Bạn có thể chỉnh sửa theo đúng bản thi nếu cần; dữ liệu tự động tách thành 21 câu và lưu ngay trên thiết bị.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <label
              htmlFor="luke-raw-input"
              className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2"
            >
              <FileText className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
              <span>Nội dung 21 câu (mỗi câu một dòng, có đánh số câu)</span>
            </label>
            <div className="flex items-center gap-2">
              {rawText.trim() !== DEFAULT_LUKE_2_1_21_RAW.trim() && (
                <button
                  type="button"
                  onClick={() => setRawText(DEFAULT_LUKE_2_1_21_RAW)}
                  className="min-h-[36px] px-2.5 text-xs font-medium text-[#1B5E4A] dark:text-[#5EC2A3] hover:bg-[#1B5E4A]/10 rounded-lg transition-colors"
                >
                  Khôi phục bản 1925
                </button>
              )}
              {rawText.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => setRawText('')}
                  className="min-h-[36px] px-2.5 text-xs font-medium text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 inline-flex items-center gap-1 rounded-lg transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Xóa ô</span>
                </button>
              )}
            </div>
          </div>

          <textarea
            id="luke-raw-input"
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={14}
            placeholder={`Ví dụ định dạng:\n1 Trong những ngày đó...\n2 ...\n...\n21 ...`}
            className="w-full rounded-xl border border-stone-200 dark:border-stone-700 bg-[#FAF9F6] dark:bg-[#111315] px-4 py-3.5 text-base leading-relaxed text-stone-900 dark:text-stone-100 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:ring-2 focus:ring-[#1B5E4A] dark:focus:ring-[#5EC2A3] font-scripture resize-y"
          />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
            <span>Hỗ trợ đánh số: &quot;1 ...&quot;, &quot;1. ...&quot;, &quot;Câu 1: ...&quot; hoặc 21 dòng liền nhau</span>
            <span className="font-mono-nums font-medium text-stone-700 dark:text-stone-200">
              Đã tách: {parsed.verses.length}/21 câu
            </span>
          </div>

          {parsed.warnings.length > 0 && rawText.trim().length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/30 p-3.5 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div className="space-y-1">
                {parsed.warnings.map((w, i) => (
                  <p key={i}>{w}</p>
                ))}
              </div>
            </div>
          )}

          {hasExistingVerses && (
            <label className="mt-4 flex items-center gap-3 cursor-pointer select-none text-sm text-stone-700 dark:text-stone-300">
              <input
                type="checkbox"
                checked={resetProgress}
                onChange={(e) => setResetProgress(e.target.checked)}
                className="w-4 h-4 rounded border-stone-300 text-[#1B5E4A] focus:ring-[#1B5E4A]"
              />
              <span>Đặt lại tiến độ thuộc lòng các câu về trạng thái &quot;Mới&quot;</span>
            </label>
          )}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={parsed.verses.length === 0}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] disabled:opacity-40 disabled:cursor-not-allowed text-white dark:text-stone-950 font-semibold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Check className="w-4 h-4" />
              <span>
                {parsed.isComplete
                  ? 'Lưu đủ 21 câu & Bắt đầu học'
                  : `Lưu ${parsed.verses.length} câu đã tách`}
              </span>
            </button>

            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="min-h-[48px] px-5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 font-medium text-sm transition-colors whitespace-nowrap"
              >
                Quay lại
              </button>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 dark:border-stone-800">
            <h2 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
              <span>Xem trước các câu đã tách</span>
            </h2>
            <span className="font-mono-nums text-xs text-stone-500 dark:text-stone-400">
              {parsed.verses.length} / 21
            </span>
          </div>

          {parsed.verses.length === 0 ? (
            <div className="py-10 text-center text-sm text-stone-500 dark:text-stone-400">
              Dán văn bản vào khung bên cạnh để kiểm tra từng câu 1–21 trước khi lưu.
            </div>
          ) : (
            <div className="mt-3 max-h-[420px] overflow-y-auto divide-y divide-stone-100 dark:divide-stone-800/80 pr-1">
              {parsed.verses.map((v) => (
                <div key={v.number} className="py-2.5 flex items-baseline gap-3">
                  <span className="font-mono-nums text-xs font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] shrink-0 w-6">
                    {v.number}.
                  </span>
                  <p className="font-scripture text-sm sm:text-base text-stone-800 dark:text-stone-200 leading-relaxed">
                    {v.text}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </form>
    </div>
  );
};
