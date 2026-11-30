import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Pause, Play, SkipBack, SkipForward, Square, Volume2 } from 'lucide-react';
import { FontSizeOption, Verse, VerseProgress } from '../types';
import { numberToVietnameseWords } from '../utils/vietnameseDiff';

interface ReadListenModeProps {
  verses: Verse[];
  progress: Record<number, VerseProgress>;
  fontSize: FontSizeOption;
}

type SpeedPreset = {
  label: string;
  rate: number;
};

const SPEED_PRESETS: SpeedPreset[] = [
  { label: 'Chậm', rate: 0.78 },
  { label: 'Vừa', rate: 1.0 },
  { label: 'Nhanh', rate: 1.25 },
];

export const ReadListenMode: React.FC<ReadListenModeProps> = ({
  verses,
  progress,
  fontSize,
}) => {
  const [speed, setSpeed] = useState<number>(1.0);
  const [includeNumbers, setIncludeNumbers] = useState<boolean>(true);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const [hasViVoice, setHasViVoice] = useState<boolean>(true);
  const cancelledRef = useRef<boolean>(false);

  const fontClass =
    fontSize === 'xlarge'
      ? 'text-xl sm:text-2xl leading-[1.8]'
      : fontSize === 'large'
        ? 'text-lg sm:text-xl leading-[1.75]'
        : 'text-base sm:text-lg leading-[1.7]';

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsError('Trình duyệt hiện tại không hỗ trợ đọc thành tiếng (SpeechSynthesis).');
      return;
    }

    const checkVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        const vi = voices.some((v) => v.lang.toLowerCase().startsWith('vi'));
        setHasViVoice(vi);
      }
    };
    checkVoices();
    window.speechSynthesis.onvoiceschanged = checkVoices;

    return () => {
      cancelledRef.current = true;
      window.speechSynthesis.cancel();
    };
  }, []);

  const stopSpeech = () => {
    cancelledRef.current = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsPlaying(false);
    setIsPaused(false);
    setActiveIndex(null);
  };

  const speakFromIndex = (startIdx: number, rateOverride?: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsError('Trình duyệt không hỗ trợ tính năng đọc giọng nói.');
      return;
    }
    if (startIdx < 0 || startIdx >= verses.length) {
      stopSpeech();
      return;
    }

    setTtsError(null);
    cancelledRef.current = false;
    window.speechSynthesis.cancel();

    const speakNext = (idx: number) => {
      if (cancelledRef.current || idx >= verses.length) {
        if (!cancelledRef.current) {
          setIsPlaying(false);
          setIsPaused(false);
          setActiveIndex(null);
        }
        return;
      }

      const verse = verses[idx];
      const textToSpeak = includeNumbers
        ? `${numberToVietnameseWords(verse.number)}, ${verse.text}`
        : verse.text;
      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      utterance.lang = 'vi-VN';
      utterance.rate = rateOverride ?? speed;

      const voices = window.speechSynthesis.getVoices();
      const viVoice = voices.find((v) => v.lang.toLowerCase().startsWith('vi'));
      if (viVoice) {
        utterance.voice = viVoice;
      }

      utterance.onstart = () => {
        setActiveIndex(idx);
        setIsPlaying(true);
        setIsPaused(false);
      };

      utterance.onend = () => {
        if (!cancelledRef.current) {
          speakNext(idx + 1);
        }
      };

      utterance.onerror = (e) => {
        if (e.error !== 'interrupted' && e.error !== 'canceled') {
          setTtsError('Không thể phát giọng đọc tiếng Việt trên thiết bị này.');
        }
        setIsPlaying(false);
        setIsPaused(false);
      };

      window.speechSynthesis.speak(utterance);
    };

    speakNext(startIdx);
  };

  const togglePlayPause = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (!isPlaying) {
      speakFromIndex(activeIndex ?? 0);
      return;
    }
    if (isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } else {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  };

  const handleSpeedChange = (newRate: number) => {
    setSpeed(newRate);
    if (isPlaying && activeIndex !== null) {
      speakFromIndex(activeIndex, newRate);
    }
  };

  const statusText = (num: number) => {
    const st = progress[num]?.status ?? 'new';
    if (st === 'mastered') return 'Đã thuộc';
    if (st === 'learning') return 'Đang học';
    return 'Mới';
  };

  return (
    <div className="space-y-4">
      {/* Thanh điều khiển đọc mẫu */}
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={togglePlayPause}
            className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] text-white dark:text-stone-950 font-semibold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
          >
            {isPlaying && !isPaused ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>
              {!isPlaying ? 'Nghe cả đoạn' : isPaused ? 'Tiếp tục' : 'Tạm dừng'}
            </span>
          </button>

          {isPlaying && (
            <>
              <button
                type="button"
                onClick={() => speakFromIndex(Math.max(0, (activeIndex ?? 0) - 1))}
                disabled={activeIndex === 0}
                aria-label="Câu trước"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center transition-colors"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => speakFromIndex(Math.min(verses.length - 1, (activeIndex ?? 0) + 1))}
                disabled={activeIndex === verses.length - 1}
                aria-label="Câu tiếp theo"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 disabled:opacity-40 flex items-center justify-center transition-colors"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={stopSpeech}
                aria-label="Dừng đọc"
                className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
              >
                <Square className="w-3.5 h-3.5" />
                <span>Dừng</span>
              </button>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-600 dark:text-stone-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeNumbers}
              onChange={(e) => setIncludeNumbers(e.target.checked)}
              className="w-4 h-4 rounded border-stone-300 text-[#1B5E4A] focus:ring-[#1B5E4A]"
            />
            <span>Đọc kèm số câu</span>
          </label>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-stone-500 dark:text-stone-400 mr-1">Tốc độ:</span>
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800/80">
              {SPEED_PRESETS.map((preset) => {
                const active = Math.abs(speed - preset.rate) < 0.02;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleSpeedChange(preset.rate)}
                    className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-white dark:bg-[#191C1F] text-stone-900 dark:text-stone-100 shadow-xs'
                        : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {!hasViVoice && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>
            Thiết bị chưa cài gói giọng tiếng Việt cho trình duyệt. Bạn có thể dùng Chrome trên điện thoại/máy tính hoặc bật gói giọng tiếng Việt trong phần cài đặt hệ thống.
          </span>
        </div>
      )}

      {ttsError && (
        <div className="rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50/70 dark:bg-red-950/30 px-4 py-3 text-sm text-red-800 dark:text-red-200">
          {ttsError}
        </div>
      )}

      {/* Danh sách các câu để đọc và nghe */}
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl divide-y divide-stone-100 dark:divide-stone-800">
        {verses.map((v, idx) => {
          const isActive = activeIndex === idx;
          return (
            <div
              key={v.number}
              className={`p-4 sm:p-6 transition-colors ${
                isActive ? 'bg-[#1B5E4A]/6 dark:bg-[#5EC2A3]/10' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
                  <span className="font-mono-nums font-bold text-sm text-[#1B5E4A] dark:text-[#5EC2A3]">
                    Câu {v.number}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{statusText(v.number)}</span>
                </div>

                <button
                  type="button"
                  onClick={() => speakFromIndex(idx)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#1B5E4A] dark:text-[#5EC2A3]" />
                  <span>Nghe câu {v.number}</span>
                </button>
              </div>

              <p className={`font-scripture text-stone-900 dark:text-stone-100 ${fontClass}`}>
                {v.text}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
};
