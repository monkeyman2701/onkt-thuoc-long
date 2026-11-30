import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Eye,
  Mic,
  Shuffle,
  Square,
  Volume2,
} from 'lucide-react';
import { FontSizeOption, Verse } from '../types';
import {
  compareRecitation,
  DiffResult,
  numberToVietnameseWords,
} from '../utils/vietnameseDiff';

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognitionErrorEvent {
  error: string;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechCtor = new () => BrowserSpeechRecognition;

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor;
    webkitSpeechRecognition?: SpeechCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

interface NumberDrillModeProps {
  verses: Verse[];
  fontSize: FontSizeOption;
}

export const NumberDrillMode: React.FC<NumberDrillModeProps> = ({
  verses,
  fontSize,
}) => {
  const speechCtor = useMemo(() => getSpeechRecognitionCtor(), []);
  const [randomOrder, setRandomOrder] = useState<boolean>(true);
  const [seed, setSeed] = useState<number>(1);
  const [index, setIndex] = useState<number>(0);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [liveTranscript, setLiveTranscript] = useState<string>('');
  const [revealed, setRevealed] = useState<boolean>(false);
  const [drillDiff, setDrillDiff] = useState<DiffResult | null>(null);
  const [micError, setMicError] = useState<string | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const shouldKeepRef = useRef<boolean>(false);
  const finalRef = useRef<string>('');
  const interimRef = useRef<string>('');

  const orderedVerses = useMemo(() => {
    if (!randomOrder) return verses;
    const copy = [...verses];
    for (let i = copy.length - 1; i > 0; i--) {
      const rand = Math.abs(Math.sin((i + 1) * 93 + seed * 47));
      const j = Math.floor(rand * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }, [verses, randomOrder, seed]);

  useEffect(() => {
    setIndex(0);
    setRevealed(false);
    setDrillDiff(null);
    setLiveTranscript('');
  }, [verses, randomOrder, seed]);

  useEffect(() => {
    return () => {
      shouldKeepRef.current = false;
      recognitionRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  if (orderedVerses.length === 0) return null;

  const currentVerse = orderedVerses[Math.min(index, orderedVerses.length - 1)];
  const numWord = numberToVietnameseWords(currentVerse.number);
  const capNumWord = numWord.charAt(0).toUpperCase() + numWord.slice(1);

  const fontClass =
    fontSize === 'xlarge'
      ? 'text-xl sm:text-2xl leading-[1.85]'
      : fontSize === 'large'
        ? 'text-lg sm:text-xl leading-[1.8]'
        : 'text-base sm:text-lg leading-[1.75]';

  const speakPromptNumber = (verseNum: number) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(`Câu ${numberToVietnameseWords(verseNum)}`);
    u.lang = 'vi-VN';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  };

  const handleStartMic = async () => {
    if (!speechCtor) {
      setMicError('Trình duyệt không hỗ trợ nhận giọng nói trực tiếp. Bạn có thể tự nhẩm rồi bấm "Xem đáp án", hoặc dùng trình duyệt Google Chrome.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      setMicError('Không có quyền truy cập micro. Hãy cấp quyền micro trong cài đặt trình duyệt.');
      return;
    }

    setMicError(null);
    setDrillDiff(null);
    setRevealed(false);
    finalRef.current = '';
    interimRef.current = '';
    setLiveTranscript('');
    shouldKeepRef.current = true;
    setIsRecording(true);

    const launch = () => {
      if (!shouldKeepRef.current) return;
      const rec = new speechCtor();
      rec.lang = 'vi-VN';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let added = '';
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const r = event.results[i];
          const txt = r[0]?.transcript ?? '';
          if (r.isFinal) added += (added ? ' ' : '') + txt.trim();
          else interim += (interim ? ' ' : '') + txt.trim();
        }
        if (added) {
          finalRef.current = `${finalRef.current} ${added}`.trim();
        }
        interimRef.current = interim;
        setLiveTranscript(`${finalRef.current} ${interimRef.current}`.trim());
      };

      rec.onerror = (e) => {
        if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          shouldKeepRef.current = false;
          setIsRecording(false);
          setMicError('Quyền micro bị từ chối.');
        }
      };

      rec.onend = () => {
        if (shouldKeepRef.current) {
          try {
            launch();
          } catch {
            // ignore
          }
        }
      };

      recognitionRef.current = rec;
      rec.start();
    };

    launch();
  };

  const handleStopMic = () => {
    shouldKeepRef.current = false;
    setIsRecording(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }

    const spoken = `${finalRef.current} ${interimRef.current}`.trim();
    // Trong chế độ Đọc số + câu, app đã đọc số câu ra đề; nếu thí sinh đọc trực tiếp nội dung hoặc đọc lại cả số đều được kiểm tra rõ
    const diff = compareRecitation([currentVerse], spoken);
    setDrillDiff(diff);
    setRevealed(true);
  };

  const handleNext = () => {
    if (isRecording) {
      shouldKeepRef.current = false;
      setIsRecording(false);
      recognitionRef.current?.abort();
    }
    const nextIdx = (index + 1) % orderedVerses.length;
    setIndex(nextIdx);
    setRevealed(false);
    setDrillDiff(null);
    setLiveTranscript('');
    speakPromptNumber(orderedVerses[nextIdx].number);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
            Luyện phản xạ: App đọc số — Bạn đọc ngay câu đó
          </h3>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Câu {index + 1} / {orderedVerses.length} · Rèn phản xạ nghe số câu là nhớ ngay chữ đầu.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRandomOrder((r) => !r)}
            className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              randomOrder
                ? 'border-[#1B5E4A] dark:border-[#5EC2A3] bg-[#1B5E4A]/10 dark:bg-[#5EC2A3]/15 text-[#1B5E4A] dark:text-[#5EC2A3]'
                : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300'
            }`}
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>{randomOrder ? 'Trộn ngẫu nhiên' : 'Theo thứ tự'}</span>
          </button>

          {randomOrder && (
            <button
              type="button"
              onClick={() => setSeed((s) => s + 1)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-xs font-medium transition-colors"
            >
              Trộn lại
            </button>
          )}
        </div>
      </div>

      {/* Thẻ gọi số câu */}
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center">
        <div className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-2">
          Số câu được gọi:
        </div>
        <div className="text-4xl sm:text-5xl font-bold font-mono-nums text-stone-900 dark:text-stone-100">
          Câu {currentVerse.number}
        </div>
        <div className="mt-1 text-base sm:text-lg font-medium text-[#1B5E4A] dark:text-[#5EC2A3]">
          &ldquo;{capNumWord}&rdquo;
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => speakPromptNumber(currentVerse.number)}
            className="min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            <Volume2 className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
            <span>App đọc số câu</span>
          </button>

          <button
            type="button"
            onClick={() => (isRecording ? handleStopMic() : void handleStartMic())}
            className={`min-h-[48px] px-5 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
              isRecording
                ? 'bg-red-600 hover:bg-red-700 text-white'
                : 'bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] text-white dark:text-stone-950'
            }`}
          >
            {isRecording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4" />}
            <span>{isRecording ? 'Dừng & Chấm câu này' : 'Đọc câu bằng mic'}</span>
          </button>

          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            className="min-h-[48px] px-4 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-sm font-medium inline-flex items-center gap-2 transition-colors"
          >
            <Eye className="w-4 h-4" />
            <span>{revealed ? 'Ẩn đáp án' : 'Xem đáp án'}</span>
          </button>
        </div>

        {(isRecording || liveTranscript) && !drillDiff && (
          <div className="mt-5 w-full max-w-xl rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#111315] p-4 text-left">
            <div className="text-xs text-stone-500 dark:text-stone-400 mb-1">
              Đang nghe bạn đọc:
            </div>
            <p className={`font-scripture text-stone-800 dark:text-stone-200 ${fontClass}`}>
              {liveTranscript || 'Hãy đọc số câu và nội dung câu này...'}
            </p>
          </div>
        )}

        {micError && (
          <div className="mt-4 w-full max-w-xl rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50/70 dark:bg-red-950/30 p-3 text-sm text-red-800 dark:text-red-200 flex items-start gap-2 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{micError}</span>
          </div>
        )}

        {revealed && (
          <div className="mt-6 w-full max-w-2xl rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#111315] p-5 text-left space-y-3">
            {drillDiff && (
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-stone-200 dark:border-stone-800">
                <span className="text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 text-stone-800 dark:text-stone-200">
                  <CheckCircle2 className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
                  <span>
                    Nội dung: {drillDiff.contentScore}% · Số câu:{' '}
                    {drillDiff.verseScores[currentVerse.number]?.numberStatus === 'correct'
                      ? 'Đúng'
                      : 'Chưa đọc số câu'}
                  </span>
                </span>
              </div>
            )}

            <p className={`font-scripture text-stone-900 dark:text-stone-100 ${fontClass}`}>
              <span className="font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] mr-2">
                {capNumWord},
              </span>
              {currentVerse.text}
            </p>
          </div>
        )}

        <div className="mt-6">
          <button
            type="button"
            onClick={handleNext}
            className="min-h-[48px] px-6 rounded-xl bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-stone-200 text-white dark:text-stone-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors"
          >
            <span>Câu tiếp theo & Đọc số</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
