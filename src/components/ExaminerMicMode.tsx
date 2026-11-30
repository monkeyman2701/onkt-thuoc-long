import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Mic,
  RefreshCw,
  Square,
  Volume2,
  WifiOff,
} from 'lucide-react';
import {
  AiExaminerFeedback,
  FontSizeOption,
  MicAttempt,
  ScopeType,
  Verse,
} from '../types';
import {
  compareRecitation,
  DiffResult,
  findNextHintWords,
  numberToVietnameseWords,
  VerseScoreSummary,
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

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface ExaminerMicModeProps {
  verses: Verse[];
  allVerses: Verse[];
  scopeType: ScopeType;
  scopeLabel: string;
  selectedDay: number;
  fontSize: FontSizeOption;
  initialMockExam?: boolean;
  onSelectScope: (scope: ScopeType, singleVerseNum?: number) => void;
  selectedSingleVerse: number;
  onRecordComplete: (
    attempt: MicAttempt,
    verseScores: Record<number, VerseScoreSummary>
  ) => void;
  onAttachFeedback: (attemptId: string, feedback: AiExaminerFeedback) => void;
}

export const ExaminerMicMode: React.FC<ExaminerMicModeProps> = ({
  verses,
  allVerses,
  scopeType,
  scopeLabel,
  selectedDay,
  fontSize,
  initialMockExam = false,
  onSelectScope,
  selectedSingleVerse,
  onRecordComplete,
  onAttachFeedback,
}) => {
  const speechCtor = useMemo(() => getSpeechRecognitionCtor(), []);
  const [engineMode, setEngineMode] = useState<'webspeech' | 'gemini-audio'>(
    speechCtor ? 'webspeech' : 'gemini-audio'
  );
  const [isMockExam, setIsMockExam] = useState<boolean>(initialMockExam);

  useEffect(() => {
    setIsMockExam(initialMockExam);
  }, [initialMockExam]);

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribingAudio, setIsTranscribingAudio] = useState<boolean>(false);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);

  const [finalTranscript, setFinalTranscript] = useState<string>('');
  const [interimTranscript, setInterimTranscript] = useState<string>('');
  const [micError, setMicError] = useState<string | null>(null);
  const [hintBanner, setHintBanner] = useState<{
    hintText: string;
    speakText: string;
    verseNumber: number;
  } | null>(null);

  const [lastAttempt, setLastAttempt] = useState<MicAttempt | null>(null);
  const [lastDiff, setLastDiff] = useState<DiffResult | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiFeedback, setAiFeedback] = useState<AiExaminerFeedback | null>(null);

  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const shouldKeepListeningRef = useRef<boolean>(false);
  const finalTranscriptRef = useRef<string>('');
  const interimTranscriptRef = useRef<string>('');
  const lastSpeechActivityRef = useRef<number>(Date.now());
  const elapsedRef = useRef<number>(0);

  const fontClass =
    fontSize === 'xlarge'
      ? 'text-xl sm:text-2xl leading-[1.85]'
      : fontSize === 'large'
        ? 'text-lg sm:text-xl leading-[1.8]'
        : 'text-base sm:text-lg leading-[1.75]';

  useEffect(() => {
    if (!isRecording) return;

    const timer = window.setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);

      if (!isMockExam && engineMode === 'webspeech') {
        const silentMs = Date.now() - lastSpeechActivityRef.current;
        if (silentMs >= 5000) {
          const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
          const hint = findNextHintWords(verses, combined, 3);
          if (hint) {
            setHintBanner(hint);
            lastSpeechActivityRef.current = Date.now();
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isRecording, isMockExam, engineMode, verses]);

  useEffect(() => {
    return () => {
      shouldKeepListeningRef.current = false;
      recognitionRef.current?.abort();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const speakHintSoftly = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'vi-VN';
    u.rate = 0.92;
    u.volume = 0.85;
    window.speechSynthesis.speak(u);
  };

  const triggerManualHint = () => {
    if (isMockExam) return;
    const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
    const hint = findNextHintWords(verses, combined, 3);
    if (hint) {
      setHintBanner(hint);
      speakHintSoftly(hint.speakText);
      lastSpeechActivityRef.current = Date.now();
    }
  };

  const fetchAiExaminerFeedback = async (attempt: MicAttempt, diff: DiffResult) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setAiError('Thiết bị đang ngoại tuyến. Bạn vẫn xem được điểm đối chiếu từng từ bên dưới.');
      return;
    }

    setAiLoading(true);
    setAiError(null);

    try {
      const originalText = verses
        .map((v) => `${v.number}. (${numberToVietnameseWords(v.number)}) ${v.text}`)
        .join('\n');
      const res = await fetch('/api/examiner/evaluate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          originalText,
          spokenText: attempt.spokenText,
          scopeLabel: attempt.scopeLabel,
          accuracy: diff.accuracy,
          verseNumberScore: diff.verseNumberScore,
          contentScore: diff.contentScore,
          orderScore: diff.orderScore,
          missingWords: diff.missingWords.slice(0, 15),
          wrongWords: diff.wrongWords.slice(0, 15),
          extraWords: diff.extraWordStrings.slice(0, 15),
          skippedVerses: diff.skippedVerses,
          numberErrors: diff.numberErrors,
          spellingNotes: diff.spellingNotes,
          isMockExam: attempt.isMockExam,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể lấy nhận xét từ Giám khảo AI.');
      }

      setAiFeedback(data as AiExaminerFeedback);
      onAttachFeedback(attempt.id, data as AiExaminerFeedback);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Lỗi kết nối Giám khảo AI.');
    } finally {
      setAiLoading(false);
    }
  };

  const finalizeEvaluation = (spokenText: string, durationSec: number) => {
    const cleanSpoken = spokenText.trim();
    const diff = compareRecitation(verses, cleanSpoken);
    const attempt: MicAttempt = {
      id: `mic-${Date.now()}`,
      timestamp: new Date().toISOString(),
      dayNumber: selectedDay,
      scopeType,
      scopeLabel,
      verseNumbers: verses.map((v) => v.number),
      isMockExam,
      durationSeconds: durationSec,
      accuracy: diff.accuracy,
      verseNumberScore: diff.verseNumberScore,
      contentScore: diff.contentScore,
      orderScore: diff.orderScore,
      spokenText: cleanSpoken,
      missingCount: diff.missingWords.length,
      wrongCount: diff.wrongWords.length,
      extraCount: diff.extraWordStrings.length,
      skippedVerses: diff.skippedVerses,
      numberErrors: diff.numberErrors,
    };

    setLastAttempt(attempt);
    setLastDiff(diff);
    setAiFeedback(null);
    onRecordComplete(attempt, diff.verseScores);
    void fetchAiExaminerFeedback(attempt, diff);
  };

  const startWebSpeech = async () => {
    if (!speechCtor) {
      setEngineMode('gemini-audio');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicError('Bạn đã từ chối quyền sử dụng micro. Hãy bật lại quyền Micro trong cài đặt trình duyệt.');
      } else if (name === 'NotFoundError') {
        setMicError('Không tìm thấy micro trên thiết bị của bạn.');
      } else {
        setMicError('Không thể truy cập micro. Hãy kiểm tra kết nối micro và thử lại.');
      }
      return;
    }

    setMicError(null);
    setHintBanner(null);
    setLastAttempt(null);
    setLastDiff(null);
    setAiFeedback(null);
    setAiError(null);

    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    setFinalTranscript('');
    setInterimTranscript('');
    elapsedRef.current = 0;
    setElapsedSeconds(0);
    lastSpeechActivityRef.current = Date.now();
    shouldKeepListeningRef.current = true;
    setIsRecording(true);

    const launchRecognition = () => {
      if (!shouldKeepListeningRef.current) return;
      const rec = new speechCtor();
      rec.lang = 'vi-VN';
      rec.continuous = true;
      rec.interimResults = true;

      rec.onresult = (event) => {
        let addedFinal = '';
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const txt = result[0]?.transcript ?? '';
          if (result.isFinal) {
            addedFinal += (addedFinal ? ' ' : '') + txt.trim();
          } else {
            currentInterim += (currentInterim ? ' ' : '') + txt.trim();
          }
        }

        if (addedFinal) {
          finalTranscriptRef.current = `${finalTranscriptRef.current} ${addedFinal}`.trim();
          setFinalTranscript(finalTranscriptRef.current);
        }
        interimTranscriptRef.current = currentInterim;
        setInterimTranscript(currentInterim);
        lastSpeechActivityRef.current = Date.now();
      };

      rec.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          shouldKeepListeningRef.current = false;
          setIsRecording(false);
          setMicError('Quyền micro bị chặn. Vui lòng cấp quyền micro cho trang web này.');
        } else if (event.error === 'network') {
          setMicError('Mất kết nối mạng khi nhận dạng giọng nói. Vui lòng kiểm tra Wi-Fi/4G.');
        } else if (event.error === 'audio-capture') {
          shouldKeepListeningRef.current = false;
          setIsRecording(false);
          setMicError('Không thu được âm thanh từ micro.');
        }
      };

      rec.onend = () => {
        if (shouldKeepListeningRef.current) {
          try {
            launchRecognition();
          } catch {
            // ignore restart error
          }
        }
      };

      recognitionRef.current = rec;
      rec.start();
    };

    try {
      launchRecognition();
    } catch {
      shouldKeepListeningRef.current = false;
      setIsRecording(false);
      setMicError('Không thể khởi động nhận dạng giọng nói. Bạn có thể chuyển sang chế độ Ghi âm gửi AI.');
    }
  };

  const stopWebSpeech = () => {
    shouldKeepListeningRef.current = false;
    setIsRecording(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    const combined = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
    finalizeEvaluation(combined, Math.max(1, elapsedRef.current));
  };

  const startAudioRecording = async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setMicError('Trình duyệt không hỗ trợ ghi âm micro.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;

        const mimeType = recorder.mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: mimeType });
        if (blob.size === 0) {
          setMicError('Không thu được âm thanh. Vui lòng thử đọc lại.');
          return;
        }

        setIsTranscribingAudio(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const res = typeof reader.result === 'string' ? reader.result : '';
              const parts = res.split(',');
              resolve(parts[1] ?? '');
            };
            reader.onerror = () => reject(new Error('Không đọc được tệp âm thanh.'));
            reader.readAsDataURL(blob);
          });

          const resp = await fetch('/api/speech/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: base64, mimeType }),
          });
          const data = await resp.json();
          if (!resp.ok) {
            throw new Error(data.error || 'Không thể chuyển giọng nói thành chữ.');
          }
          const text = typeof data.transcript === 'string' ? data.transcript : '';
          setFinalTranscript(text);
          finalizeEvaluation(text, Math.max(1, elapsedRef.current));
        } catch (err) {
          setMicError(err instanceof Error ? err.message : 'Lỗi chuyển giọng nói thành chữ.');
        } finally {
          setIsTranscribingAudio(false);
        }
      };

      setMicError(null);
      setHintBanner(null);
      setLastAttempt(null);
      setLastDiff(null);
      setAiFeedback(null);
      setAiError(null);
      setFinalTranscript('');
      setInterimTranscript('');
      elapsedRef.current = 0;
      setElapsedSeconds(0);
      setIsRecording(true);

      mediaRecorderRef.current = recorder;
      recorder.start();
    } catch (err) {
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setMicError('Bạn đã từ chối quyền micro. Hãy cấp quyền Micro trong cài đặt trình duyệt.');
      } else {
        setMicError('Không thể bật micro trên thiết bị này.');
      }
    }
  };

  const stopAudioRecording = () => {
    setIsRecording(false);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleToggleMic = () => {
    if (isRecording) {
      if (engineMode === 'webspeech') stopWebSpeech();
      else stopAudioRecording();
    } else {
      if (engineMode === 'webspeech') void startWebSpeech();
      else void startAudioRecording();
    }
  };

  const liveTranscript = `${finalTranscript} ${interimTranscript}`.trim();

  return (
    <div className="space-y-5">
      {/* Cài đặt phạm vi và chế độ đọc */}
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
              Chọn phạm vi kiểm tra
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Đang chọn: {scopeLabel} ({verses.length} câu) · Đọc cả số câu trước mỗi câu
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-100 dark:bg-stone-800/90 self-start">
            <button
              type="button"
              disabled={isRecording}
              onClick={() => setIsMockExam(false)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                !isMockExam
                  ? 'bg-white dark:bg-[#191C1F] text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Nhắc bài (gợi ý)
            </button>
            <button
              type="button"
              disabled={isRecording}
              onClick={() => setIsMockExam(true)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap ${
                isMockExam
                  ? 'bg-white dark:bg-[#191C1F] text-stone-900 dark:text-stone-100 shadow-xs'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Thi thử (bấm giờ)
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'verse', label: 'Một câu' },
              { id: 'today-new', label: 'Bài mới hôm nay' },
              { id: 'today-review', label: 'Ôn bài cũ' },
              { id: 'quick-review', label: 'Ôn nhanh 5 phút' },
              { id: 'full', label: 'Toàn bộ 1–21' },
            ] as { id: ScopeType; label: string }[]
          ).map((item) => {
            const active = scopeType === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={isRecording}
                onClick={() => onSelectScope(item.id, selectedSingleVerse)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#1B5E4A] dark:border-[#5EC2A3] bg-[#1B5E4A]/10 dark:bg-[#5EC2A3]/15 text-[#1B5E4A] dark:text-[#5EC2A3] font-semibold'
                    : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          {scopeType === 'verse' && (
            <select
              disabled={isRecording}
              value={selectedSingleVerse}
              onChange={(e) => onSelectScope('verse', Number(e.target.value))}
              aria-label="Chọn số câu"
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-[#FAF9F6] dark:bg-[#111315] text-sm font-mono-nums text-stone-800 dark:text-stone-100"
            >
              {allVerses.map((v) => (
                <option key={v.number} value={v.number}>
                  Câu {v.number}
                </option>
              ))}
            </select>
          )}
        </div>

        {!speechCtor ? (
          <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 p-3 text-xs sm:text-sm text-amber-900 dark:text-amber-200">
            Trình duyệt này chưa hỗ trợ Web Speech API thời gian thực. Khuyên dùng <strong>Google Chrome</strong> để hiện chữ trực tiếp khi đọc, hoặc dùng luôn chế độ <strong>Ghi âm gửi Gemini AI</strong> đã bật sẵn bên dưới.
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-stone-500 dark:text-stone-400">
            <span>Nhận dạng giọng nói:</span>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={isRecording}
                onClick={() => setEngineMode('webspeech')}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  engineMode === 'webspeech'
                    ? 'bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-stone-100 font-semibold'
                    : 'hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                Trực tiếp (Chrome vi-VN)
              </button>
              <button
                type="button"
                disabled={isRecording}
                onClick={() => setEngineMode('gemini-audio')}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  engineMode === 'gemini-audio'
                    ? 'bg-stone-200 dark:bg-stone-700 text-stone-900 dark:text-stone-100 font-semibold'
                    : 'hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                Ghi âm gửi Gemini
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Khu vực Micro chính — lúc đọc KHÔNG hiện văn bản gốc */}
      <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center">
        <div className="flex items-center gap-3 text-xs sm:text-sm text-stone-500 dark:text-stone-400 mb-5">
          <span>{isMockExam ? 'Chế độ Thi thử' : 'Chế độ Nhắc bài'}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-nums inline-flex items-center gap-1 font-semibold text-stone-700 dark:text-stone-200">
            <Clock className="w-3.5 h-3.5" />
            {formatTimer(elapsedSeconds)}
          </span>
        </div>

        <button
          type="button"
          disabled={isTranscribingAudio}
          onClick={handleToggleMic}
          className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1B5E4A]/30 ${
            isRecording
              ? 'bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/25'
              : 'bg-[#1B5E4A] hover:bg-[#154A3A] dark:bg-[#4CA88B] dark:hover:bg-[#3D9377] text-white dark:text-stone-950 shadow-lg shadow-[#1B5E4A]/20'
          }`}
          aria-label={isRecording ? 'Dừng đọc và chấm điểm' : 'Bắt đầu đọc thuộc lòng'}
        >
          {isTranscribingAudio ? (
            <Loader2 className="w-10 h-10 animate-spin" />
          ) : isRecording ? (
            <Square className="w-9 h-9 fill-current" />
          ) : (
            <Mic className="w-10 h-10" />
          )}
        </button>

        <p className="mt-4 text-base font-semibold text-stone-900 dark:text-stone-100">
          {isTranscribingAudio
            ? 'Đang chuyển đoạn ghi âm thành chữ...'
            : isRecording
              ? 'Đang nghe... Bấm nút đỏ để dừng và chấm điểm'
              : 'Bấm micro và đọc cả SỐ CÂU + nội dung câu'}
        </p>

        {!isRecording && !isTranscribingAudio && (
          <p className="mt-1 text-xs sm:text-sm text-stone-500 dark:text-stone-400 max-w-lg">
            Ví dụ: &ldquo;{numberToVietnameseWords(verses[0]?.number ?? 1)}, {verses[0]?.text.split(' ').slice(0, 4).join(' ')}...&rdquo;. Văn bản gốc ẩn hoàn toàn khi bạn đọc.
          </p>
        )}

        {isRecording && !isMockExam && (
          <div className="mt-4 flex flex-col items-center gap-3 w-full max-w-xl">
            <button
              type="button"
              onClick={triggerManualHint}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-sm font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-2 transition-colors"
            >
              <HelpCircle className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
              <span>Gợi ý số câu / 3 từ tiếp theo</span>
            </button>

            {hintBanner && (
              <div className="w-full rounded-xl border border-[#1B5E4A]/30 dark:border-[#5EC2A3]/40 bg-[#1B5E4A]/8 dark:bg-[#5EC2A3]/12 px-4 py-3 text-sm text-stone-900 dark:text-stone-100 flex items-center justify-between gap-3">
                <div className="text-left">
                  <span className="text-xs font-semibold text-[#1B5E4A] dark:text-[#5EC2A3] block">
                    Nhắc bài (Câu {hintBanner.verseNumber}):
                  </span>
                  <span className="font-scripture text-base sm:text-lg font-medium">
                    &ldquo;{hintBanner.hintText}...&rdquo;
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => speakHintSoftly(hintBanner.speakText)}
                  aria-label="Đọc lại gợi ý"
                  className="min-h-[40px] min-w-[40px] rounded-lg border border-stone-200 dark:border-stone-700 flex items-center justify-center"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {(isRecording || liveTranscript) && !lastDiff && (
          <div className="mt-6 w-full max-w-2xl text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#111315] p-4">
            <div className="text-xs font-medium text-stone-500 dark:text-stone-400 mb-1.5">
              {isRecording ? 'Lời bạn đang đọc (thời gian thực):' : 'Lời đã ghi nhận:'}
            </div>
            <p className={`font-scripture text-stone-800 dark:text-stone-200 min-h-[3rem] ${fontClass}`}>
              {liveTranscript || (
                <span className="text-stone-400 dark:text-stone-500 italic text-sm font-sans">
                  {engineMode === 'gemini-audio'
                    ? 'Đang thu âm... Khi bấm dừng, hệ thống sẽ chuyển giọng nói thành văn bản.'
                    : 'Hãy cất tiếng đọc số câu và nội dung...'}
                </span>
              )}
            </p>
          </div>
        )}

        {micError && (
          <div className="mt-4 w-full max-w-xl rounded-xl border border-red-200 dark:border-red-800/60 bg-red-50/80 dark:bg-red-950/30 p-3.5 text-sm text-red-800 dark:text-red-200 flex items-start gap-2.5 text-left">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{micError}</span>
          </div>
        )}
      </div>

      {/* Kết quả đối chiếu & Giám khảo AI */}
      {lastDiff && lastAttempt && (
        <div className="space-y-4">
          {/* Điểm tổng quan tách Số câu / Nội dung / Thứ tự */}
          <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-stone-100 dark:border-stone-800">
              <div>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  Kết quả {lastAttempt.isMockExam ? 'Thi thử' : 'Nhắc bài'} · {lastAttempt.scopeLabel} · Thời gian {formatTimer(lastAttempt.durationSeconds)}
                </div>
                <div className="mt-1 flex flex-wrap items-baseline gap-3">
                  <span className="text-3xl sm:text-4xl font-bold font-mono-nums text-[#1B5E4A] dark:text-[#5EC2A3]">
                    {lastDiff.accuracy}%
                  </span>
                  <span className="text-sm font-medium text-stone-700 dark:text-stone-200 inline-flex items-center gap-1.5">
                    {lastDiff.accuracy >= 90 && lastDiff.verseNumberScore === 100 ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Đạt chuẩn thuộc lòng (≥ 90% & đúng số câu)</span>
                      </>
                    ) : (
                      <span>Cần đạt ≥ 90% nội dung và đọc đúng số câu</span>
                    )}
                  </span>
                </div>
              </div>

              {/* Điểm thành phần: Số câu, Nội dung, Thứ tự */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center">
                <div className="px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-[#111315] border border-stone-200/80 dark:border-stone-800">
                  <div className="font-mono-nums text-lg font-bold text-stone-900 dark:text-stone-100">
                    {lastDiff.verseNumberScore}%
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">Số câu</div>
                </div>
                <div className="px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-[#111315] border border-stone-200/80 dark:border-stone-800">
                  <div className="font-mono-nums text-lg font-bold text-stone-900 dark:text-stone-100">
                    {lastDiff.contentScore}%
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">Nội dung</div>
                </div>
                <div className="px-3 py-2 rounded-xl bg-[#FAF9F6] dark:bg-[#111315] border border-stone-200/80 dark:border-stone-800">
                  <div className="font-mono-nums text-lg font-bold text-stone-900 dark:text-stone-100">
                    {lastDiff.orderScore}%
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">Thứ tự</div>
                </div>
              </div>
            </div>

            {/* Báo lỗi số câu rõ ràng */}
            {lastDiff.numberErrors.length > 0 && (
              <div className="mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50/60 dark:bg-red-950/25 p-3.5 text-xs sm:text-sm text-red-900 dark:text-red-200 space-y-1">
                <div className="font-semibold">Lỗi đọc số câu:</div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {lastDiff.numberErrors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Ghi chú chính tả cũ 1925 */}
            {lastDiff.spellingNotes.length > 0 && (
              <div className="mt-3 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/25 p-3.5 text-xs sm:text-sm text-amber-900 dark:text-amber-200 space-y-1">
                <div className="font-semibold">Ghi chú chính tả bản 1925 (chỉ tính lỗi nhẹ):</div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {lastDiff.spellingNotes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Chú thích màu sắc */}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-stone-600 dark:text-stone-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">✓ Xanh lá:</span>
                <span>Đúng số / Đúng từ</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-amber-700 dark:text-amber-300">~ Vàng:</span>
                <span>Gần đúng (này/nầy, sinh/sanh, lỗi mic nhẹ)</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-red-700 dark:text-red-300">✕ Đỏ:</span>
                <span>Sai số / Sai từ</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-semibold text-red-700 dark:text-red-300 line-through">Gạch ngang đỏ:</span>
                <span>Quên số / Bỏ sót</span>
              </span>
            </div>

            {/* Văn bản gốc tô màu đối chiếu — số câu tô màu riêng */}
            <div className="mt-4 space-y-4">
              {verses.map((v) => {
                const wordsOfVerse = lastDiff.alignedWords.filter(
                  (w) => w.verseNumber === v.number
                );
                const vScore = lastDiff.verseScores[v.number];
                const numWords = numberToVietnameseWords(v.number);
                const capNum = numWords.charAt(0).toUpperCase() + numWords.slice(1);

                return (
                  <div
                    key={v.number}
                    className="rounded-xl border border-stone-100 dark:border-stone-800 bg-[#FAF9F6] dark:bg-[#111315] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs mb-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {vScore?.numberStatus === 'correct' ? (
                          <span className="font-mono-nums font-bold text-emerald-700 dark:text-emerald-300">
                            ✓ Số {v.number} ({capNum})
                          </span>
                        ) : vScore?.numberStatus === 'wrong' ? (
                          <span className="font-mono-nums font-bold text-red-700 dark:text-red-300">
                            ✕ Câu {v.number}: đọc thành số {vScore.spokenNumber}
                          </span>
                        ) : (
                          <span className="font-mono-nums font-bold text-red-700 dark:text-red-300">
                            ✕ Quên đọc số câu {v.number} ({capNum})
                          </span>
                        )}
                      </div>

                      <span className="font-mono-nums font-semibold text-stone-500 dark:text-stone-400">
                        {vScore?.skipped ? 'Bỏ sót nội dung' : `Nội dung ${vScore?.contentAccuracy ?? 0}%`}
                      </span>
                    </div>

                    <p className={`font-scripture flex flex-wrap gap-x-1.5 gap-y-1 ${fontClass}`}>
                      <span
                        className={`font-semibold mr-1 ${
                          vScore?.numberStatus === 'correct'
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : 'text-red-600 dark:text-red-400 line-through'
                        }`}
                      >
                        {capNum},
                      </span>

                      {wordsOfVerse.map((w, idx) => {
                        if (w.status === 'correct') {
                          return (
                            <span
                              key={idx}
                              className="text-emerald-800 dark:text-emerald-300"
                            >
                              {w.expectedOriginal}
                            </span>
                          );
                        }
                        if (w.status === 'near') {
                          return (
                            <span
                              key={idx}
                              title={w.spellingNote ?? `Nghe được: "${w.spoken}"`}
                              className="text-amber-800 dark:text-amber-300 underline decoration-amber-400/70 decoration-dotted underline-offset-4"
                            >
                              {w.expectedOriginal}
                            </span>
                          );
                        }
                        if (w.status === 'wrong') {
                          return (
                            <span
                              key={idx}
                              title={`Bạn đọc: "${w.spoken}"`}
                              className="text-red-700 dark:text-red-300 font-semibold"
                            >
                              {w.expectedOriginal}
                              <span className="text-xs font-sans font-normal text-red-500 dark:text-red-400 ml-0.5">
                                ({w.spoken})
                              </span>
                            </span>
                          );
                        }
                        return (
                          <span
                            key={idx}
                            className="text-red-600 dark:text-red-400 line-through decoration-2"
                          >
                            {w.expectedOriginal}
                          </span>
                        );
                      })}
                    </p>
                  </div>
                );
              })}
            </div>

            {lastDiff.orderWarnings.length > 0 && (
              <div className="mt-3 text-xs sm:text-sm text-amber-800 dark:text-amber-200 space-y-0.5">
                {lastDiff.orderWarnings.map((w, i) => (
                  <p key={i}>Lưu ý thứ tự: {w}</p>
                ))}
              </div>
            )}
          </div>

          {/* Hai cột: Những chỗ cần ôn lại & Giám khảo AI */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-5">
              <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 mb-3">
                Những chỗ cần ôn lại
              </h4>
              {lastDiff.reviewSpots.length === 0 ? (
                <p className="text-sm text-emerald-700 dark:text-emerald-300">
                  Tuyệt vời! Tất cả các câu đều đúng số câu và đạt nội dung từ 90% trở lên.
                </p>
              ) : (
                <ul className="divide-y divide-stone-100 dark:divide-stone-800">
                  {lastDiff.reviewSpots.map((spot) => (
                    <li key={spot.verseNumber} className="py-2.5 first:pt-0 last:pb-0">
                      <div className="text-xs font-semibold font-mono-nums text-[#1B5E4A] dark:text-[#5EC2A3]">
                        Câu {spot.verseNumber}
                      </div>
                      <p className="text-sm text-stone-800 dark:text-stone-200 mt-0.5">
                        {spot.description}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-white dark:bg-[#191C1F] border border-stone-200 dark:border-stone-800 rounded-2xl p-5">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h4 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#1B5E4A] dark:text-[#5EC2A3]" />
                  <span>Nhận xét của Giám khảo AI</span>
                </h4>
                {aiError && (
                  <button
                    type="button"
                    onClick={() => void fetchAiExaminerFeedback(lastAttempt, lastDiff)}
                    className="text-xs font-medium text-[#1B5E4A] dark:text-[#5EC2A3] inline-flex items-center gap-1 hover:underline"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Thử lại</span>
                  </button>
                )}
              </div>

              {aiLoading ? (
                <div className="py-6 flex items-center gap-2.5 text-sm text-stone-500 dark:text-stone-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1B5E4A] dark:text-[#5EC2A3]" />
                  <span>Giám khảo đang đối chiếu số câu và nguyên văn...</span>
                </div>
              ) : aiError ? (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/30 p-3 text-sm text-amber-900 dark:text-amber-200 flex items-start gap-2">
                  <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{aiError}</span>
                </div>
              ) : aiFeedback ? (
                <div className="space-y-3 text-sm text-stone-700 dark:text-stone-200 leading-relaxed">
                  <p className="font-medium text-stone-900 dark:text-stone-100">
                    {aiFeedback.praise}
                  </p>

                  {aiFeedback.topMistakes.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1">
                        Chỗ hay nhầm cần chú ý:
                      </div>
                      <ul className="list-disc pl-5 space-y-1">
                        {aiFeedback.topMistakes.map((m, i) => (
                          <li key={i}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {aiFeedback.memoryTips.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-stone-500 dark:text-stone-400 mb-1">
                        Mẹo ghi nhớ nhanh:
                      </div>
                      <ul className="list-disc pl-5 space-y-1">
                        {aiFeedback.memoryTips.map((tip, i) => (
                          <li key={i}>{tip}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p className="text-xs sm:text-sm text-[#1B5E4A] dark:text-[#5EC2A3] font-medium pt-1">
                    {aiFeedback.closingNote}
                  </p>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
