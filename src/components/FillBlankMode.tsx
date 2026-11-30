import React, { useMemo, useState } from 'react';
import { Check, Eye, RotateCcw, Shuffle } from 'lucide-react';
import { FontSizeOption, Verse } from '../types';
import { normalizeVietnameseText, numberToVietnameseWords } from '../utils/vietnameseDiff';

interface FillBlankModeProps {
  verses: Verse[];
  fontSize: FontSizeOption;
}

interface BlankToken {
  key: string;
  original: string;
  cleanWord: string;
  leadPunct: string;
  trailPunct: string;
  isBlank: boolean;
}

function splitTokenPunctuation(token: string): { lead: string; core: string; trail: string } {
  const match = token.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}\-]+)([^\p{L}\p{N}]*)$/u);
  if (!match) {
    return { lead: '', core: token, trail: '' };
  }
  return { lead: match[1], core: match[2], trail: match[3] };
}

function seededRand(verseNum: number, idx: number, seed: number): number {
  const x = Math.sin(verseNum * 73 + idx * 41 + seed * 29) * 10000;
  return x - Math.floor(x);
}

export const FillBlankMode: React.FC<FillBlankModeProps> = ({ verses, fontSize }) => {
  const [seed, setSeed] = useState<number>(1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<boolean>(false);
  const [showAnswers, setShowAnswers] = useState<boolean>(false);

  const fontClass =
    fontSize === 'xlarge'
      ? 'text-xl sm:text-2xl leading-[2.1]'
      : fontSize === 'large'
        ? 'text-lg sm:text-xl leading-[2.0]'
        : 'text-base sm:text-lg leading-[1.95]';

  const parsedVerses = useMemo(() => {
    return verses.map((v) => {
      const rawTokens = v.text.trim().split(/\s+/).filter(Boolean);
      const tokens: BlankToken[] = rawTokens.map((raw, idx) => {
        const { lead, core, trail } = splitTokenPunctuation(raw);
        const cleanWord = normalizeVietnameseText(core);
        const canHide = cleanWord.length >= 2;
        const isBlank = canHide && seededRand(v.number, idx, seed) < 0.28;
        return {
          key: `${v.number}-${idx}`,
          original: raw,
          cleanWord,
          leadPunct: lead,
          trailPunct: trail,
          isBlank,
        };
      });
      if (!tokens.some((t) => t.isBlank) && tokens.length >= 3) {
        const target = tokens[Math.floor(tokens.length / 2)];
        if (target.cleanWord.length > 0) target.isBlank = true;
      }
      return { number: v.number, tokens };
    });
  }, [verses, seed]);

  const allBlanks = useMemo(
    () => parsedVerses.flatMap((v) => v.tokens.filter((t) => t.isBlank)),
    [parsedVerses]
  );

  const correctCount = useMemo(() => {
    if (!checked) return 0;
    return allBlanks.filter(
      (b) => normalizeVietnameseText(answers[b.key] ?? '') === b.cleanWord
    ).length;
  }, [checked, allBlanks, answers]);

  const handleReset = (newSeed?: number) => {
    if (typeof newSeed === 'number') setSeed(newSeed);
    setAnswers({});
    setChecked(false);
    setShowAnswers(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            Điền từ còn thiếu ({allBlanks.length} ô trống)
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Gõ từ tiếng Việt có dấu vào từng ô rồi bấm Kiểm tra.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleReset(seed + 1)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Đổi từ ẩn</span>
          </button>

          <button
            type="button"
            onClick={() => handleReset()}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Làm lại</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAnswers((s) => !s)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{showAnswers ? 'Ẩn đáp án' : 'Xem đáp án'}</span>
          </button>

          <button
            type="button"
            onClick={() => setChecked(true)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] text-white dark:text-stone-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>Kiểm tra</span>
          </button>
        </div>
      </div>

      {checked && (
        <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium text-stone-800 dark:text-stone-200">
            Kết quả:{' '}
            <span className="font-mono-nums font-bold text-[#1B5E4A] dark:text-[#5EC2A3]">
              {correctCount}/{allBlanks.length} từ đúng (
              {allBlanks.length > 0 ? Math.round((correctCount / allBlanks.length) * 100) : 0}%)
            </span>
          </div>
          <div className="text-xs text-stone-500 dark:text-stone-400">
            Xanh lá: đúng · Đỏ: chưa khớp
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl divide-y divide-stone-100 dark:divide-stone-800">
        {parsedVerses.map((v) => {
          const numWords = numberToVietnameseWords(v.number);
          const capNum = numWords.charAt(0).toUpperCase() + numWords.slice(1);
          return (
            <div key={v.number} className="p-4 sm:p-6">
              <div className="font-mono-nums text-xs font-bold text-[#1B5E4A] dark:text-[#5EC2A3] mb-2">
                Câu {v.number} · Đọc: &ldquo;{capNum}, ...&rdquo;
              </div>

              <div className={`font-scripture text-stone-900 dark:text-stone-100 flex flex-wrap items-baseline gap-x-1.5 gap-y-2.5 ${fontClass}`}>
                <span className="font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] mr-0.5">
                  {capNum},
                </span>
              {v.tokens.map((tok) => {
                if (!tok.isBlank) {
                  return <span key={tok.key}>{tok.original}</span>;
                }

                const userVal = answers[tok.key] ?? '';
                const isRight = checked && normalizeVietnameseText(userVal) === tok.cleanWord;
                const isWrong = checked && !isRight;
                const widthCh = Math.max(tok.cleanWord.length + 2, 5);

                return (
                  <span key={tok.key} className="inline-flex items-baseline gap-0.5">
                    {tok.leadPunct && <span>{tok.leadPunct}</span>}
                    <span className="inline-flex flex-col items-start">
                      <input
                        type="text"
                        value={userVal}
                        onChange={(e) => {
                          setAnswers((prev) => ({ ...prev, [tok.key]: e.target.value }));
                          if (checked) setChecked(false);
                        }}
                        aria-label={`Điền từ ở câu ${v.number}`}
                        style={{ width: `${widthCh}ch` }}
                        className={`min-h-[38px] px-2 py-0.5 rounded-lg border text-center font-scripture focus:outline-none focus:ring-2 transition-colors ${
                          isRight
                            ? 'border-emerald-500 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 focus:ring-emerald-500'
                            : isWrong
                              ? 'border-red-400 bg-red-50/80 dark:bg-red-950/40 text-red-900 dark:text-red-200 focus:ring-red-400'
                              : 'border-stone-300 dark:border-stone-600 bg-[#FAF9F6] dark:bg-[#111315] text-stone-900 dark:text-stone-100 focus:ring-[#1B5E4A] dark:focus:ring-[#5EC2A3]'
                        }`}
                      />
                      {(showAnswers || isWrong) && (
                        <span className="text-xs font-sans font-medium text-[#1B5E4A] dark:text-[#5EC2A3] mt-0.5">
                          → {tok.cleanWord}
                        </span>
                      )}
                    </span>
                    {tok.trailPunct && <span>{tok.trailPunct}</span>}
                  </span>
                );
              })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
