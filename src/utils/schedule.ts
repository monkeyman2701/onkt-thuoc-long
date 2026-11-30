import { Verse, VerseProgress } from '../types';

export interface DayPlan {
  day: number;
  title: string;
  shortLabel: string;
  reviewRange: [number, number] | null;
  newRange: [number, number];
  hasFullExamGoal: boolean;
  description: string;
}

export const FOUR_DAY_PLAN: DayPlan[] = [
  {
    day: 1,
    title: 'Ngày 1: Học mới câu 1–5',
    shortLabel: 'Câu 1–5',
    reviewRange: null,
    newRange: [1, 5],
    hasFullExamGoal: false,
    description: 'Làm quen nhịp điệu, chia cụm và thuộc lòng 5 câu mở đầu.',
  },
  {
    day: 2,
    title: 'Ngày 2: Ôn 1–5, học mới 6–10',
    shortLabel: 'Ôn 1–5 · Mới 6–10',
    reviewRange: [1, 5],
    newRange: [6, 10],
    hasFullExamGoal: false,
    description: 'Củng cố chắc đoạn 1–5 vào buổi sáng, sau đó học nối tiếp 6–10.',
  },
  {
    day: 3,
    title: 'Ngày 3: Ôn 1–10, học mới 11–15',
    shortLabel: 'Ôn 1–10 · Mới 11–15',
    reviewRange: [1, 10],
    newRange: [11, 15],
    hasFullExamGoal: false,
    description: 'Ôn liền mạch 10 câu đầu rồi nạp thêm lời thiên sứ và các mục đồng (11–15).',
  },
  {
    day: 4,
    title: 'Ngày 4: Ôn 1–15, học 16–21 & Thi thử',
    shortLabel: 'Ôn 1–15 · Mới 16–21 · Thi 1–21',
    reviewRange: [1, 15],
    newRange: [16, 21],
    hasFullExamGoal: true,
    description: 'Hoàn tất 6 câu cuối (16–21) và đọc thử trọn vẹn Lu-ca 2:1-21 như thi thật.',
  },
];

export function getRangeNumbers(range: [number, number] | null): number[] {
  if (!range) return [];
  const res: number[] = [];
  for (let i = range[0]; i <= range[1]; i++) {
    res.push(i);
  }
  return res;
}

export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function calculateDayFromStartDate(startDate: string): number {
  if (!startDate) return 1;
  const start = new Date(`${startDate}T00:00:00`);
  const todayStr = getTodayDateString();
  const today = new Date(`${todayStr}T00:00:00`);
  const diffMs = today.getTime() - start.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1;
  if (Number.isNaN(diffDays)) return 1;
  return Math.max(1, Math.min(4, diffDays));
}

/**
 * Lựa chọn tối đa 5-6 câu ưu tiên cho chế độ "Ôn nhanh 5 phút" (lặp lại ngắt quãng).
 * Ưu tiên: câu hay sai nhất -> điểm gần nhất thấp -> đang học -> mới -> chưa ôn lâu.
 */
export function getQuickReviewVerseNumbers(
  verses: Verse[],
  progress: Record<number, VerseProgress>,
  limit = 6
): number[] {
  const scored = verses.map((v) => {
    const p = progress[v.number];
    if (!p) {
      return { verseNumber: v.number, priority: 50 };
    }
    let priority = 0;
    if (p.status === 'learning') priority += 40;
    else if (p.status === 'new') priority += 25;
    else priority += 5;

    priority += p.errorCount * 12;
    if (p.lastScore !== null) {
      priority += Math.max(0, 100 - p.lastScore) * 0.8;
    } else {
      priority += 20;
    }

    if (p.lastPracticedAt) {
      const hoursAgo = (Date.now() - new Date(p.lastPracticedAt).getTime()) / (1000 * 60 * 60);
      priority += Math.min(30, hoursAgo * 0.6);
    }

    return { verseNumber: v.number, priority };
  });

  scored.sort((a, b) => b.priority - a.priority || a.verseNumber - b.verseNumber);
  return scored
    .slice(0, limit)
    .map((s) => s.verseNumber)
    .sort((a, b) => a - b);
}
