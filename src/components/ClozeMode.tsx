import React, { useMemo, useState } from 'react';
import { Eye, EyeOff, Shuffle } from 'lucide-react';
import { FontSizeOption, Verse } from '../types';
import { numberToVietnameseWords } from '../utils/vietnameseDiff';

interface ClozeModeProps {
  verses: Verse[];
  fontSize: FontSizeOption;
}

type ClozeLevel = 1 | 2 | 3 | 4;

const LEVELS: { level: ClozeLevel; label: string; desc: string }[] = [
  { level: 1, label: 'Mức 1 · Hiện đủ', desc: 'Đọc thông suốt cả đoạn (kèm số câu)' },
  { level: 2, label: 'Mức 2 · Ẩn 30%', desc: 'Bấm vào chỗ trống để xem tạm' },
  { level: 3, label: 'Mức 3 · Ẩn 60%', desc: 'Gợi nhớ khung ý chính' },
  { level: 4, label: 'Mức 4 · Chữ đầu', desc: 'Chỉ hiện chữ cái đầu mỗi từ' },
];

function seededFraction(verseNum: number, wordIdx: number, seed: number): number {
  const x = Math.sin(verseNum * 97 + wordIdx * 31 + seed * 17) * 10000;
  return x - Math.floor(x);
}

function firstLetterMask(token: string): string {
  const match = token.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}])([\p{L}\p{N}]*)([^\p{L}\p{N}]*)$/u);
  if (!match) return token;
  const [, lead, first, rest, trail] = match;
  if (!rest) return `${lead}${first}${trail}`;
  return `${lead}${first}${'_'.repeat(Math.min(rest.length, 4))}${trail}`;
}

function fullMask(token: string): string {
  const match = token.match(/^([^\p{L}\p{N}]*)([\p{L}\p{N}]+)([^\p{L}\p{N}]*)$/u);
  if (!match) return token;
  const [, lead, core, trail] = match;
  return `${lead}${'_'.repeat(Math.max(2, Math.min(core.length, 6)))}${trail}`;
}

export const ClozeMode: React.FC<ClozeModeProps> = ({ verses, fontSize }) => {
  const [level, setLevel] = useState<ClozeLevel>(2);
  const [seed, setSeed] = useState<number>(1);
  const [peekedKeys, setPeekedKeys] = useState<Record<string, boolean>>({});

  const fontClass =
    fontSize === 'xlarge'
      ? 'text-xl sm:text-2xl leading-[1.9]'
      : fontSize === 'large'
        ? 'text-lg sm:text-xl leading-[1.85]'
        : 'text-base sm:text-lg leading-[1.8]';

  const tokenizedVerses = useMemo(() => {
    return verses.map((v) => ({
      number: v.number,
      tokens: v.text.trim().split(/\s+/).filter(Boolean),
    }));
  }, [verses]);

  const togglePeek = (key: string) => {
    setPeekedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleLevelChange = (newLevel: ClozeLevel) => {
    setLevel(newLevel);
    setPeekedKeys({});
  };

  const handleReshuffle = () => {
    setSeed((s) => s + 1);
    setPeekedKeys({});
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
              Chọn mức che chữ
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              {LEVELS.find((l) => l.level === level)?.desc}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {(level === 2 || level === 3) && (
              <button
                type="button"
                onClick={handleReshuffle}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Đổi vị trí ẩn</span>
              </button>
            )}
            {Object.keys(peekedKeys).length > 0 && (
              <button
                type="button"
                onClick={() => setPeekedKeys({})}
                className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <EyeOff className="w-3.5 h-3.5" />
                <span>Ẩn lại tất cả</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {LEVELS.map((item) => {
            const active = level === item.level;
            return (
              <button
                key={item.level}
                type="button"
                onClick={() => handleLevelChange(item.level)}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-semibold border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1B5E4A] dark:bg-[#4CA88B] text-white dark:text-stone-950 border-transparent'
                    : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl divide-y divide-stone-100 dark:divide-stone-800">
        {tokenizedVerses.map((v) => {
          const numWords = numberToVietnameseWords(v.number);
          const capNum = numWords.charAt(0).toUpperCase() + numWords.slice(1);
          return (
            <div key={v.number} className="p-4 sm:p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono-nums text-xs font-bold text-[#1B5E4A] dark:text-[#5EC2A3]">
                  Câu {v.number} · Đọc: &ldquo;{capNum}, ...&rdquo;
                </span>
                {level > 1 && (
                  <span className="text-xs text-stone-400 dark:text-stone-500 inline-flex items-center gap-1">
                    <Eye className="w-3 h-3" />
                    <span>Bấm từ bị che để xem</span>
                  </span>
                )}
              </div>

              <p className={`font-scripture text-stone-900 dark:text-stone-100 flex flex-wrap items-baseline gap-x-1.5 gap-y-2 ${fontClass}`}>
                <span className="font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] mr-0.5">
                  {capNum},
                </span>
              {v.tokens.map((tok, idx) => {
                const key = `${v.number}-${idx}`;
                const frac = seededFraction(v.number, idx, seed);
                let isHidden = false;
                if (level === 2) isHidden = frac < 0.3;
                else if (level === 3) isHidden = frac < 0.6;
                else if (level === 4) isHidden = true;

                if (!isHidden) {
                  return <span key={key}>{tok}</span>;
                }

                const peeked = Boolean(peekedKeys[key]);
                const maskedDisplay = level === 4 ? firstLetterMask(tok) : fullMask(tok);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => togglePeek(key)}
                    title={peeked ? 'Bấm để che lại' : 'Bấm để xem tạm'}
                    className={`px-1.5 py-0.5 rounded-lg border transition-colors font-scripture ${
                      peeked
                        ? 'border-[#1B5E4A]/40 dark:border-[#5EC2A3]/50 bg-[#1B5E4A]/10 dark:bg-[#5EC2A3]/15 text-[#1B5E4A] dark:text-[#5EC2A3]'
                        : 'border-stone-300 dark:border-stone-700 bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 hover:border-stone-400 dark:hover:border-stone-600'
                    }`}
                  >
                    {peeked ? tok : maskedDisplay}
                  </button>
                );
              })}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
