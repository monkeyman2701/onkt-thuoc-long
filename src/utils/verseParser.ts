import { Verse } from '../types';

export interface ParseResult {
  verses: Verse[];
  warnings: string[];
  isComplete: boolean;
}

const VERSE_PREFIX_REGEX = /^(?:câu\s*)?\[?\s*(\d{1,2})\s*\]?\s*[.:)\-]?\s+(.+)$/i;

/**
 * Tách văn bản người dùng dán vào thành danh sách câu 1..21.
 * Nếu một câu trải qua nhiều dòng (ví dụ câu 14 có 2 dòng thơ không đánh số ở dòng thứ 2),
 * các dòng tiếp theo được gộp vào cùng câu đó.
 */
export function parseLukeVerses(rawInput: string): ParseResult {
  const normalized = rawInput.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return {
      verses: [],
      warnings: ['Vui lòng dán nội dung Lu-ca 2:1-21 vào ô văn bản.'],
      isComplete: false,
    };
  }

  const rawLines = normalized
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const numberedVerses: Map<number, string> = new Map();
  let lastMatchedNumber: number | null = null;
  let hasAnyExplicitNumbers = false;

  for (const line of rawLines) {
    const match = line.match(VERSE_PREFIX_REGEX);
    if (match) {
      const num = parseInt(match[1], 10);
      const content = match[2].trim();
      if (num >= 1 && num <= 21 && content.length > 0) {
        hasAnyExplicitNumbers = true;
        lastMatchedNumber = num;
        if (numberedVerses.has(num)) {
          numberedVerses.set(num, `${numberedVerses.get(num)} ${content}`);
        } else {
          numberedVerses.set(num, content);
        }
        continue;
      }
    }

    if (hasAnyExplicitNumbers && lastMatchedNumber !== null) {
      const prev = numberedVerses.get(lastMatchedNumber) ?? '';
      numberedVerses.set(lastMatchedNumber, `${prev} ${line}`.trim());
    }
  }

  let verses: Verse[] = [];
  const warnings: string[] = [];

  if (hasAnyExplicitNumbers && numberedVerses.size >= 2) {
    for (let i = 1; i <= 21; i++) {
      const text = numberedVerses.get(i);
      if (text) {
        verses.push({ number: i, text });
      }
    }
  } else {
    verses = rawLines.slice(0, 21).map((line, idx) => {
      const stripped = line.replace(/^\d{1,2}\s*[.:)\-]?\s*/, '').trim();
      return {
        number: idx + 1,
        text: stripped || line,
      };
    });
    if (rawLines.length > 21) {
      warnings.push(`Phát hiện ${rawLines.length} dòng; ứng dụng chỉ lấy 21 câu đầu tiên.`);
    }
  }

  if (verses.length < 21) {
    const presentNums = new Set(verses.map((v) => v.number));
    const missingNums: number[] = [];
    for (let i = 1; i <= 21; i++) {
      if (!presentNums.has(i)) missingNums.push(i);
    }
    if (missingNums.length > 0 && missingNums.length <= 10) {
      warnings.push(`Hiện mới tách được ${verses.length}/21 câu (thiếu câu: ${missingNums.join(', ')}).`);
    } else {
      warnings.push(`Hiện mới tách được ${verses.length}/21 câu. Kiểm tra lại số câu ở đầu mỗi dòng.`);
    }
  }

  return {
    verses,
    warnings,
    isComplete: verses.length === 21,
  };
}
