import { Verse } from '../types';

export type WordMatchStatus = 'correct' | 'near' | 'wrong' | 'missing';
export type NumberMatchStatus = 'correct' | 'wrong' | 'missing';

export interface ExpectedToken {
  original: string;
  clean: string;
  verseNumber: number;
  indexInVerse: number;
}

export interface AlignedWord {
  expectedOriginal: string;
  expectedClean: string;
  verseNumber: number;
  status: WordMatchStatus;
  spoken?: string;
  spellingNote?: string;
}

export interface ExtraSpokenWord {
  spoken: string;
  nearVerse: number;
}

export interface VerseScoreSummary {
  verseNumber: number;
  expectedNumberWords: string;
  numberStatus: NumberMatchStatus;
  spokenNumber?: number;
  spokenNumberRaw?: string;
  total: number;
  correct: number;
  near: number;
  wrong: number;
  missing: number;
  contentAccuracy: number;
  accuracy: number;
  skipped: boolean;
}

export interface ReviewSpot {
  verseNumber: number;
  description: string;
  expectedSnippet: string;
}

export interface DiffResult {
  accuracy: number;
  verseNumberScore: number;
  contentScore: number;
  orderScore: number;
  alignedWords: AlignedWord[];
  extraWords: ExtraSpokenWord[];
  verseScores: Record<number, VerseScoreSummary>;
  missingWords: string[];
  wrongWords: { expected: string; spoken: string }[];
  extraWordStrings: string[];
  skippedVerses: number[];
  numberErrors: string[];
  orderWarnings: string[];
  spellingNotes: string[];
  reviewSpots: ReviewSpot[];
}

const NUMBER_WORDS_1_TO_21: Record<number, string> = {
  1: 'một',
  2: 'hai',
  3: 'ba',
  4: 'bốn',
  5: 'năm',
  6: 'sáu',
  7: 'bảy',
  8: 'tám',
  9: 'chín',
  10: 'mười',
  11: 'mười một',
  12: 'mười hai',
  13: 'mười ba',
  14: 'mười bốn',
  15: 'mười lăm',
  16: 'mười sáu',
  17: 'mười bảy',
  18: 'mười tám',
  19: 'mười chín',
  20: 'hai mươi',
  21: 'hai mươi mốt',
};

/**
 * Chuyển số câu 1-21 sang chữ tiếng Việt chuẩn.
 */
export function numberToVietnameseWords(n: number): string {
  return NUMBER_WORDS_1_TO_21[n] ?? String(n);
}

/**
 * Chuẩn hóa Unicode NFC tiếng Việt, chữ thường, bỏ dấu câu và bỏ dấu gạch nối (tách từ ghép thành từ riêng lẻ).
 */
export function normalizeVietnameseText(input: string): string {
  return input
    .normalize('NFC')
    .toLowerCase()
    .replace(/[“”"‘’'`.,;:!?()[\]{}<>—–\-_/\\…«»]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeCleanWords(input: string): string[] {
  const norm = normalizeVietnameseText(input);
  if (!norm) return [];
  return norm.split(' ').filter(Boolean);
}

export function stripVietnameseDiacritics(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFC');
}

function phoneticSkeleton(word: string): string {
  let s = stripVietnameseDiacritics(word.toLowerCase());
  s = s.replace(/^gi/, 'd').replace(/^r/, 'd');
  s = s.replace(/^tr/, 'ch').replace(/^x/, 's');
  s = s.replace(/y/g, 'i');
  return s;
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = temp;
    }
  }
  return dp[n];
}

function charSimilarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshteinDistance(a, b) / maxLen;
}

const SINGLE_WORD_NUMBERS: Record<string, number> = {
  một: 1,
  mốt: 1,
  hai: 2,
  ba: 3,
  bốn: 4,
  tư: 4,
  năm: 5,
  sáu: 6,
  bảy: 7,
  bẩy: 7,
  tám: 8,
  chín: 9,
  mười: 10,
};

const TWO_WORD_NUMBERS: Record<string, number> = {
  'mười một': 11,
  'mười hai': 12,
  'mười ba': 13,
  'mười bốn': 14,
  'mười tư': 14,
  'mười lăm': 15,
  'mười năm': 15,
  'mười sáu': 16,
  'mười bảy': 17,
  'mười bẩy': 17,
  'mười tám': 18,
  'mười chín': 19,
  'hai mươi': 20,
  'hai chục': 20,
  'hai mốt': 21,
};

const THREE_WORD_NUMBERS: Record<string, number> = {
  'hai mươi mốt': 21,
  'hai mươi một': 21,
};

export interface ParsedSpokenNumber {
  value: number;
  length: number;
  raw: string;
  hasCauPrefix: boolean;
}

/**
 * Nhận dạng số câu tiếng Việt (1-21) từ chữ số ("11"), chữ ("mười một"), hoặc biến thể ("mười năm", "hai mốt", "hai chục", "mốt").
 */
export function parseSpokenNumberAt(tokens: string[], idx: number): ParsedSpokenNumber | null {
  if (idx < 0 || idx >= tokens.length) return null;

  let offset = 0;
  let hasCauPrefix = false;
  if (tokens[idx] === 'câu' && idx + 1 < tokens.length) {
    hasCauPrefix = true;
    offset = 1;
  }

  const pos = idx + offset;
  if (pos >= tokens.length) return null;

  // Dạng chữ số 1..21
  if (/^\d{1,2}$/.test(tokens[pos])) {
    const val = parseInt(tokens[pos], 10);
    if (val >= 1 && val <= 21) {
      return {
        value: val,
        length: offset + 1,
        raw: tokens.slice(idx, pos + 1).join(' '),
        hasCauPrefix,
      };
    }
  }

  // 3 từ: "hai mươi mốt"
  if (pos + 2 < tokens.length) {
    const three = `${tokens[pos]} ${tokens[pos + 1]} ${tokens[pos + 2]}`;
    if (THREE_WORD_NUMBERS[three] !== undefined) {
      return {
        value: THREE_WORD_NUMBERS[three],
        length: offset + 3,
        raw: tokens.slice(idx, pos + 3).join(' '),
        hasCauPrefix,
      };
    }
  }

  // 2 từ: "mười lăm", "mười năm", "hai mốt", "hai chục"...
  if (pos + 1 < tokens.length) {
    const two = `${tokens[pos]} ${tokens[pos + 1]}`;
    if (TWO_WORD_NUMBERS[two] !== undefined) {
      return {
        value: TWO_WORD_NUMBERS[two],
        length: offset + 2,
        raw: tokens.slice(idx, pos + 2).join(' '),
        hasCauPrefix,
      };
    }
  }

  // 1 từ: "một", "mốt", "hai"...
  const one = tokens[pos];
  if (SINGLE_WORD_NUMBERS[one] !== undefined) {
    return {
      value: SINGLE_WORD_NUMBERS[one],
      length: offset + 1,
      raw: tokens.slice(idx, pos + 1).join(' '),
      hasCauPrefix,
    };
  }

  return null;
}

function wordPairScore(
  expected: string,
  spoken: string
): { status: 'correct' | 'near' | 'wrong'; sim: number; spellingNote?: string } {
  if (expected === spoken) {
    return { status: 'correct', sim: 1 };
  }

  // Mục C: Chấp nhận chính tả cũ 1925 ở mức lỗi nhẹ (tô vàng) kèm ghi chú
  if (expected === 'nầy' && spoken === 'này') {
    return {
      status: 'near',
      sim: 0.9,
      spellingNote: 'Bản thi 1925 viết "nầy" (bạn đọc "này")',
    };
  }
  if (expected === 'sanh' && spoken === 'sinh') {
    return {
      status: 'near',
      sim: 0.9,
      spellingNote: 'Bản thi 1925 viết "sanh" (bạn đọc "sinh")',
    };
  }
  if (expected === 'đương' && spoken === 'đang') {
    return {
      status: 'near',
      sim: 0.88,
      spellingNote: 'Bản thi 1925 viết "đương" (bạn đọc "đang")',
    };
  }
  if (expected === 'chúc' && spoken === 'chốc') {
    return {
      status: 'near',
      sim: 0.88,
      spellingNote: 'Bản thi 1925 viết "bỗng-chúc" (bạn đọc "chốc")',
    };
  }

  // Tên riêng Kinh Thánh hay bị SpeechRecognition chuyển dạng khác nhẹ
  if (
    expected === 'jêsus' &&
    ['jesus', 'giêsu', 'giê', 'dêsu'].includes(spoken)
  ) {
    return { status: 'near', sim: 0.88 };
  }
  if (expected === 'christ' && ['crít', 'cơ', 'đốc', 'kít'].includes(spoken)) {
    return { status: 'near', sim: 0.85 };
  }

  const expNoTone = stripVietnameseDiacritics(expected);
  const spkNoTone = stripVietnameseDiacritics(spoken);
  if (expNoTone === spkNoTone) {
    return { status: 'near', sim: 0.88 };
  }

  const expPhon = phoneticSkeleton(expected);
  const spkPhon = phoneticSkeleton(spoken);
  if (expPhon === spkPhon) {
    return { status: 'near', sim: 0.84 };
  }

  const rawSim = charSimilarity(expected, spoken);
  const noToneSim = charSimilarity(expNoTone, spkNoTone);
  const bestSim = Math.max(rawSim, noToneSim * 0.92);

  if (bestSim >= 0.72) {
    return { status: 'near', sim: bestSim };
  }

  return { status: 'wrong', sim: bestSim };
}

/**
 * Tách văn bản gốc của danh sách câu thành từng từ (bỏ dấu gạch nối để từ ghép thành các từ riêng lẻ).
 */
export function buildExpectedTokens(verses: Verse[]): ExpectedToken[] {
  const tokens: ExpectedToken[] = [];
  for (const verse of verses) {
    // Tách theo khoảng trắng hoặc dấu gạch nối theo quy tắc Mục C
    const rawParts = verse.text
      .trim()
      .split(/[\s\-—–]+/)
      .filter(Boolean);
    let idx = 0;
    for (const part of rawParts) {
      const clean = normalizeVietnameseText(part);
      if (!clean) continue;
      const subClean = clean.split(' ').filter(Boolean);
      for (const sc of subClean) {
        const display = part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || sc;
        tokens.push({
          original: subClean.length === 1 ? part : display,
          clean: sc,
          verseNumber: verse.number,
          indexInVerse: idx++,
        });
      }
    }
  }
  return tokens;
}

/**
 * Kiểm tra xem cụm số tại vị trí idx có phải là số nội dung bên trong câu (ví dụ "hai người", "thứ tám", "một thiên sứ", "một tin lành") hay không.
 */
function isLikelyContentNumber(
  tokens: string[],
  idx: number,
  parsed: ParsedSpokenNumber,
  expectedVerseNums: Set<number>
): boolean {
  if (parsed.hasCauPrefix) return false;
  if (!expectedVerseNums.has(parsed.value)) {
    // Có thể là người dùng đọc nhầm số câu, nhưng chỉ xét nếu không nằm giữa cụm nội dung quen thuộc
  }

  const prev = idx > 0 ? tokens[idx - 1] : '';
  const next = idx + parsed.length < tokens.length ? tokens[idx + parsed.length] : '';

  // "ngày thứ tám"
  if (prev === 'thứ' && parsed.value === 8) return true;
  // "hai người" (câu 6)
  if (parsed.value === 2 && next === 'người') return true;
  // "một thiên sứ", "một tin lành", "một sự", "một đấng", "một con trẻ"
  if (
    parsed.value === 1 &&
    ['thiên', 'tin', 'sự', 'đấng', 'con'].includes(next)
  ) {
    return true;
  }
  // Các từ chỉ rõ "một" là mạo từ trong câu
  if (parsed.value === 1 && ['là', 'cho', 'gặp', 'báo', 'có'].includes(prev)) {
    return true;
  }

  return false;
}

interface VerseAnchor {
  verseNumber: number;
  tokenIndex: number;
  numberLength: number;
  spokenNumber: number;
  spokenRaw: string;
  numberStatus: NumberMatchStatus;
}

/**
 * Căn chỉnh từng từ cấp câu, dùng số câu làm mốc căn chỉnh và tách riêng điểm Số câu / Nội dung / Thứ tự.
 */
export function compareRecitation(verses: Verse[], spokenText: string): DiffResult {
  const spoken = tokenizeCleanWords(spokenText);
  const expectedByVerse = new Map<number, ExpectedToken[]>();
  const expectedVerseNums = new Set<number>(verses.map((v) => v.number));

  for (const v of verses) {
    expectedByVerse.set(v.number, buildExpectedTokens([v]));
  }

  const allExpected = verses.flatMap((v) => expectedByVerse.get(v.number) ?? []);
  const totalExpectedWords = allExpected.length;

  if (totalExpectedWords === 0) {
    return {
      accuracy: 0,
      verseNumberScore: 0,
      contentScore: 0,
      orderScore: 0,
      alignedWords: [],
      extraWords: [],
      verseScores: {},
      missingWords: [],
      wrongWords: [],
      extraWordStrings: [],
      skippedVerses: [],
      numberErrors: [],
      orderWarnings: [],
      spellingNotes: [],
      reviewSpots: [],
    };
  }

  if (spoken.length === 0) {
    const alignedWords: AlignedWord[] = allExpected.map((tok) => ({
      expectedOriginal: tok.original,
      expectedClean: tok.clean,
      verseNumber: tok.verseNumber,
      status: 'missing',
    }));
    const verseScores: Record<number, VerseScoreSummary> = {};
    const numberErrors: string[] = [];
    for (const v of verses) {
      const count = (expectedByVerse.get(v.number) ?? []).length;
      verseScores[v.number] = {
        verseNumber: v.number,
        expectedNumberWords: numberToVietnameseWords(v.number),
        numberStatus: 'missing',
        total: count,
        correct: 0,
        near: 0,
        wrong: 0,
        missing: count,
        contentAccuracy: 0,
        accuracy: 0,
        skipped: true,
      };
      numberErrors.push(`Quên đọc số câu ở câu ${v.number}`);
    }

    return {
      accuracy: 0,
      verseNumberScore: 0,
      contentScore: 0,
      orderScore: 0,
      alignedWords,
      extraWords: [],
      verseScores,
      missingWords: allExpected.map((t) => t.original),
      wrongWords: [],
      extraWordStrings: [],
      skippedVerses: verses.map((v) => v.number),
      numberErrors,
      orderWarnings: [],
      spellingNotes: [],
      reviewSpots: verses.map((v) => ({
        verseNumber: v.number,
        description: `Chưa ghi nhận phần đọc và số câu ${v.number}.`,
        expectedSnippet: v.text,
      })),
    };
  }

  // Bước 1: Tìm tất cả ứng viên số câu trong đoạn đọc
  interface CandidateNumber {
    idx: number;
    parsed: ParsedSpokenNumber;
  }
  const candidates: CandidateNumber[] = [];
  for (let i = 0; i < spoken.length; i++) {
    const p = parseSpokenNumberAt(spoken, i);
    if (p && !isLikelyContentNumber(spoken, i, p, expectedVerseNums)) {
      candidates.push({ idx: i, parsed: p });
      i += p.length - 1;
    }
  }

  // Bước 2: Dùng số câu làm mốc căn chỉnh — ghép từng câu trong phạm vi với đoạn nói phù hợp
  // Hàm chấm độ khớp mở đầu câu v tại vị trí startIdx trong spoken
  const openingMatchScore = (vNum: number, startIdx: number): number => {
    const exp = expectedByVerse.get(vNum) ?? [];
    const checkLen = Math.min(5, exp.length);
    if (checkLen === 0 || startIdx >= spoken.length) return 0;
    let hits = 0;
    const windowEnd = Math.min(spoken.length, startIdx + 8);
    for (let e = 0; e < checkLen; e++) {
      for (let s = startIdx; s < windowEnd; s++) {
        const pair = wordPairScore(exp[e].clean, spoken[s]);
        if (pair.status === 'correct') {
          hits += 1;
          break;
        } else if (pair.status === 'near') {
          hits += 0.7;
          break;
        }
      }
    }
    return hits / checkLen;
  };

  // Nếu chỉ đọc 1 câu
  const anchorsByVerse = new Map<number, VerseAnchor>();

  if (verses.length === 1) {
    const targetV = verses[0];
    const firstCand = candidates[0];
    if (firstCand && firstCand.idx <= 2) {
      anchorsByVerse.set(targetV.number, {
        verseNumber: targetV.number,
        tokenIndex: firstCand.idx,
        numberLength: firstCand.parsed.length,
        spokenNumber: firstCand.parsed.value,
        spokenRaw: firstCand.parsed.raw,
        numberStatus: firstCand.parsed.value === targetV.number ? 'correct' : 'wrong',
      });
    }
  } else {
    // Nhiều câu: ưu tiên khớp số câu đúng trùng với expectedVerseNums
    const usedCandIdx = new Set<number>();
    for (const v of verses) {
      let bestCandIdx = -1;
      let bestScore = -1;
      for (let c = 0; c < candidates.length; c++) {
        if (usedCandIdx.has(c)) continue;
        const cand = candidates[c];
        if (cand.parsed.value === v.number) {
          const contentSim = openingMatchScore(v.number, cand.idx + cand.parsed.length);
          const score = 1.0 + contentSim;
          if (score > bestScore) {
            bestScore = score;
            bestCandIdx = c;
          }
        }
      }
      if (bestCandIdx >= 0) {
        const cand = candidates[bestCandIdx];
        usedCandIdx.add(bestCandIdx);
        anchorsByVerse.set(v.number, {
          verseNumber: v.number,
          tokenIndex: cand.idx,
          numberLength: cand.parsed.length,
          spokenNumber: cand.parsed.value,
          spokenRaw: cand.parsed.raw,
          numberStatus: 'correct',
        });
      }
    }

    // Kiểm tra xem có ứng viên số còn dư đứng ngay trước đoạn mở đầu của câu chưa có số không (bắt lỗi đọc nhầm số, ví dụ câu 7 đọc thành 8)
    for (const v of verses) {
      if (anchorsByVerse.has(v.number)) continue;
      for (let c = 0; c < candidates.length; c++) {
        if (usedCandIdx.has(c)) continue;
        const cand = candidates[c];
        const contentSim = openingMatchScore(v.number, cand.idx + cand.parsed.length);
        if (contentSim >= 0.4) {
          usedCandIdx.add(c);
          anchorsByVerse.set(v.number, {
            verseNumber: v.number,
            tokenIndex: cand.idx,
            numberLength: cand.parsed.length,
            spokenNumber: cand.parsed.value,
            spokenRaw: cand.parsed.raw,
            numberStatus: 'wrong',
          });
          break;
        }
      }
    }
  }

  // Bước 3: Phân đoạn văn bản nói theo các mốc số câu đã tìm được
  // Sắp xếp các mốc theo thứ tự xuất hiện trong spoken
  const orderedAnchors = Array.from(anchorsByVerse.values()).sort(
    (a, b) => a.tokenIndex - b.tokenIndex
  );

  const alignedWords: AlignedWord[] = [];
  const extraWords: ExtraSpokenWord[] = [];
  const verseScores: Record<number, VerseScoreSummary> = {};
  const numberErrors: string[] = [];
  const orderWarnings: string[] = [];
  const spellingNotesSet = new Set<string>();

  // Kiểm tra thứ tự số câu đọc có tăng dần không
  let outOfOrderPairs = 0;
  for (let k = 1; k < orderedAnchors.length; k++) {
    if (orderedAnchors[k].verseNumber < orderedAnchors[k - 1].verseNumber) {
      outOfOrderPairs++;
      orderWarnings.push(
        `Đọc lệch thứ tự: câu ${orderedAnchors[k].verseNumber} được đọc sau câu ${orderedAnchors[k - 1].verseNumber}.`
      );
    }
  }

  // Nếu có đủ mốc câu (>= 1), dùng mốc để cắt đoạn nói riêng cho từng câu; nếu không có mốc nào ở giữa thì chạy DP toàn đoạn
  const useAnchoredSegmentation = orderedAnchors.length > 0;

  // Map từ verseNumber -> đoạn spoken tokens của riêng câu đó
  const verseSpokenSegments = new Map<number, string[]>();

  if (useAnchoredSegmentation) {
    // Với mỗi anchor, lấy phần spoken từ (tokenIndex + numberLength) đến trước anchor kế tiếp
    for (let k = 0; k < orderedAnchors.length; k++) {
      const cur = orderedAnchors[k];
      const next = orderedAnchors[k + 1];
      const start = cur.tokenIndex + cur.numberLength;
      const end = next ? next.tokenIndex : spoken.length;
      verseSpokenSegments.set(cur.verseNumber, spoken.slice(start, end));
    }

    // Nếu câu đầu tiên trong phạm vi không có anchor ở đầu (người dùng quên đọc số câu đầu tiên),
    // lấy phần spoken trước anchor đầu tiên (nếu có) gán cho câu đầu tiên chưa có anchor
    const firstAnchorIdx = orderedAnchors[0].tokenIndex;
    if (firstAnchorIdx > 0) {
      const prefixTokens = spoken.slice(0, firstAnchorIdx);
      const unanchored = verses.filter((v) => !anchorsByVerse.has(v.number));
      if (unanchored.length === 1) {
        verseSpokenSegments.set(unanchored[0].number, prefixTokens);
      } else if (unanchored.length > 1) {
        // Căn chỉnh phần prefix cho nhóm câu trước anchor đầu tiên
        verseSpokenSegments.set(unanchored[0].number, prefixTokens);
      }
    }
  } else {
    // Không đọc bất kỳ số câu nào trong toàn đoạn -> căn chỉnh DP toàn đoạn
    if (verses.length === 1) {
      verseSpokenSegments.set(verses[0].number, spoken);
    }
  }

  // Helper căn chỉnh 1 đoạn expected tokens với 1 đoạn spoken tokens bằng Needleman-Wunsch
  const alignSegment = (
    expTokens: ExpectedToken[],
    spkTokens: string[],
    fallbackVerseNum: number
  ): { aligned: AlignedWord[]; extras: ExtraSpokenWord[] } => {
    const m = expTokens.length;
    const n = spkTokens.length;
    if (n === 0) {
      return {
        aligned: expTokens.map((t) => ({
          expectedOriginal: t.original,
          expectedClean: t.clean,
          verseNumber: t.verseNumber,
          status: 'missing',
        })),
        extras: [],
      };
    }

    const GAP = -1.0;
    const dp = new Float32Array((m + 1) * (n + 1));
    const trace = new Uint8Array((m + 1) * (n + 1));
    const stride = n + 1;

    for (let i = 1; i <= m; i++) {
      dp[i * stride] = i * GAP;
      trace[i * stride] = 2;
    }
    for (let j = 1; j <= n; j++) {
      dp[j] = j * GAP;
      trace[j] = 3;
    }

    for (let i = 1; i <= m; i++) {
      const ew = expTokens[i - 1].clean;
      for (let j = 1; j <= n; j++) {
        const sw = spkTokens[j - 1];
        const pair = wordPairScore(ew, sw);
        const subScore =
          pair.status === 'correct' ? 2.2 : pair.status === 'near' ? 1.4 : -1.1;
        const diag = dp[(i - 1) * stride + (j - 1)] + subScore;
        const up = dp[(i - 1) * stride + j] + GAP;
        const left = dp[i * stride + (j - 1)] + GAP;

        if (diag >= up && diag >= left) {
          dp[i * stride + j] = diag;
          trace[i * stride + j] = 1;
        } else if (up >= left) {
          dp[i * stride + j] = up;
          trace[i * stride + j] = 2;
        } else {
          dp[i * stride + j] = left;
          trace[i * stride + j] = 3;
        }
      }
    }

    const aligned: AlignedWord[] = [];
    const extras: ExtraSpokenWord[] = [];
    let i = m;
    let j = n;
    while (i > 0 || j > 0) {
      const dir = trace[i * stride + j];
      if (i > 0 && j > 0 && dir === 1) {
        const tok = expTokens[i - 1];
        const sw = spkTokens[j - 1];
        const pair = wordPairScore(tok.clean, sw);
        if (pair.spellingNote) {
          spellingNotesSet.add(`Câu ${tok.verseNumber}: ${pair.spellingNote}`);
        }
        aligned.push({
          expectedOriginal: tok.original,
          expectedClean: tok.clean,
          verseNumber: tok.verseNumber,
          status: pair.status,
          spoken: sw,
          spellingNote: pair.spellingNote,
        });
        i--;
        j--;
      } else if (i > 0 && (j === 0 || dir === 2)) {
        const tok = expTokens[i - 1];
        aligned.push({
          expectedOriginal: tok.original,
          expectedClean: tok.clean,
          verseNumber: tok.verseNumber,
          status: 'missing',
        });
        i--;
      } else {
        const nearV =
          i > 0 ? expTokens[Math.min(i, m - 1)].verseNumber : fallbackVerseNum;
        extras.push({ spoken: spkTokens[j - 1], nearVerse: nearV });
        j--;
      }
    }

    aligned.reverse();
    extras.reverse();
    return { aligned, extras };
  };

  if (!useAnchoredSegmentation && verses.length > 1) {
    // Người dùng không đọc số câu nào trong toàn đoạn -> căn chỉnh cả đoạn rồi tách từng câu
    const whole = alignSegment(allExpected, spoken, verses[0].number);
    alignedWords.push(...whole.aligned);
    extraWords.push(...whole.extras);
  } else {
    // Căn chỉnh từng câu theo phân đoạn mốc số câu
    for (const v of verses) {
      const expOfVerse = expectedByVerse.get(v.number) ?? [];
      const spkOfVerse = verseSpokenSegments.get(v.number) ?? [];
      const res = alignSegment(expOfVerse, spkOfVerse, v.number);
      alignedWords.push(...res.aligned);
      extraWords.push(...res.extras);
    }
  }

  // Bước 4: Tổng hợp điểm Số câu, Nội dung, Thứ tự và Điểm tổng
  let numberPoints = 0;

  for (const v of verses) {
    const wordsOfVerse = alignedWords.filter((w) => w.verseNumber === v.number);
    const total = wordsOfVerse.length;
    const correct = wordsOfVerse.filter((w) => w.status === 'correct').length;
    const near = wordsOfVerse.filter((w) => w.status === 'near').length;
    const wrong = wordsOfVerse.filter((w) => w.status === 'wrong').length;
    const missing = wordsOfVerse.filter((w) => w.status === 'missing').length;

    const contentAccuracy =
      total > 0 ? Math.max(0, Math.min(100, Math.round(((correct + near * 0.85) / total) * 100))) : 0;
    const skipped = total > 0 && correct + near === 0;

    const anchor = anchorsByVerse.get(v.number);
    const numberStatus: NumberMatchStatus = anchor ? anchor.numberStatus : 'missing';

    if (numberStatus === 'correct') {
      numberPoints += 1;
    } else if (numberStatus === 'wrong' && anchor) {
      numberErrors.push(`Đọc nhầm số: câu ${v.number} đọc thành ${anchor.spokenNumber}`);
    } else {
      numberErrors.push(`Quên đọc số câu ở câu ${v.number}`);
    }

    const verseNumFactor = numberStatus === 'correct' ? 100 : 0;
    const verseOverall = Math.round(contentAccuracy * 0.8 + verseNumFactor * 0.2);

    verseScores[v.number] = {
      verseNumber: v.number,
      expectedNumberWords: numberToVietnameseWords(v.number),
      numberStatus,
      spokenNumber: anchor?.spokenNumber,
      spokenNumberRaw: anchor?.spokenRaw,
      total,
      correct,
      near,
      wrong,
      missing,
      contentAccuracy,
      accuracy: verseOverall,
      skipped,
    };
  }

  const verseNumberScore = Math.round((numberPoints / verses.length) * 100);

  const totalCorrect = alignedWords.filter((w) => w.status === 'correct').length;
  const totalNear = alignedWords.filter((w) => w.status === 'near').length;
  const extraPenalty = Math.max(0, extraWords.length - Math.ceil(totalExpectedWords * 0.05)) * 0.35;
  const contentScore = Math.max(
    0,
    Math.min(100, Math.round(((totalCorrect + totalNear * 0.85 - extraPenalty) / totalExpectedWords) * 100))
  );

  // Điểm thứ tự
  const recitedVerseOrder = orderedAnchors.map((a) => a.verseNumber);
  const expectedOrder = verses.map((v) => v.number).filter((n) => recitedVerseOrder.includes(n));
  let orderScore = 100;
  if (recitedVerseOrder.length === 0) {
    orderScore = contentScore > 20 ? 70 : 0;
  } else if (outOfOrderPairs > 0) {
    orderScore = Math.max(0, Math.round(100 - (outOfOrderPairs / Math.max(1, expectedOrder.length)) * 50));
  }

  // Điểm tổng kết hợp: 25% Số câu + 65% Nội dung + 10% Thứ tự
  const accuracy = Math.max(
    0,
    Math.min(100, Math.round(verseNumberScore * 0.25 + contentScore * 0.65 + orderScore * 0.1))
  );

  const missingWords = alignedWords
    .filter((w) => w.status === 'missing')
    .map((w) => w.expectedOriginal);

  const wrongWords = alignedWords
    .filter((w) => w.status === 'wrong' && w.spoken)
    .map((w) => ({ expected: w.expectedOriginal, spoken: w.spoken as string }));

  const extraWordStrings = extraWords.map((e) => e.spoken);
  const skippedVerses = verses
    .map((v) => v.number)
    .filter((num) => verseScores[num]?.skipped);

  const reviewSpots: ReviewSpot[] = [];
  for (const v of verses) {
    const summary = verseScores[v.number];
    if (!summary) continue;

    if (summary.skipped && summary.numberStatus === 'missing') {
      reviewSpots.push({
        verseNumber: v.number,
        description: `Bỏ sót cả số câu và nội dung câu ${v.number}`,
        expectedSnippet: v.text,
      });
      continue;
    }

    if (summary.contentAccuracy < 90 || summary.numberStatus !== 'correct') {
      const wordsOfVerse = alignedWords.filter((w) => w.verseNumber === v.number);
      const missed = wordsOfVerse
        .filter((w) => w.status === 'missing')
        .map((w) => w.expectedOriginal)
        .slice(0, 6);
      const wrongs = wordsOfVerse
        .filter((w) => w.status === 'wrong')
        .map((w) => `"${w.spoken}" → "${w.expectedOriginal}"`)
        .slice(0, 4);

      const parts: string[] = [];
      if (summary.numberStatus === 'missing') {
        parts.push(`Quên đọc số câu ${v.number}`);
      } else if (summary.numberStatus === 'wrong') {
        parts.push(`Nhầm số câu (${summary.spokenNumber} thay vì ${v.number})`);
      }
      if (missed.length > 0) parts.push(`Thiếu: ${missed.join(' ')}`);
      if (wrongs.length > 0) parts.push(`Nhầm: ${wrongs.join(', ')}`);
      if (parts.length === 0) parts.push(`Đạt ${summary.contentAccuracy}% (chú ý chính tả 1925 hoặc thanh điệu)`);

      reviewSpots.push({
        verseNumber: v.number,
        description: parts.join(' · '),
        expectedSnippet: v.text,
      });
    }
  }

  return {
    accuracy,
    verseNumberScore,
    contentScore,
    orderScore,
    alignedWords,
    extraWords,
    verseScores,
    missingWords,
    wrongWords,
    extraWordStrings,
    skippedVerses,
    numberErrors,
    orderWarnings,
    spellingNotes: Array.from(spellingNotesSet),
    reviewSpots,
  };
}

/**
 * Tìm gợi ý tiếp theo cho chế độ "Nhắc bài": nhắc cả số câu kế tiếp (ví dụ "Câu mười hai...") rồi mới tới 2-3 từ đầu.
 */
export function findNextHintWords(
  verses: Verse[],
  spokenSoFar: string,
  count = 3
): {
  hintText: string;
  speakText: string;
  verseNumber: number;
  includesVerseNumber: boolean;
} | null {
  if (verses.length === 0) return null;
  const spoken = tokenizeCleanWords(spokenSoFar);
  const expectedVerseNums = new Set(verses.map((v) => v.number));

  if (spoken.length === 0) {
    const firstV = verses[0];
    const words = buildExpectedTokens([firstV]).slice(0, count).map((t) => t.original).join(' ');
    const numWord = numberToVietnameseWords(firstV.number);
    return {
      hintText: `Số ${firstV.number} (${numWord}), ${words}`,
      speakText: `Câu ${numWord}, ${words}`,
      verseNumber: firstV.number,
      includesVerseNumber: true,
    };
  }

  // Tìm số câu gần nhất đã đọc trong spokenSoFar
  let currentVerseIdx = 0;
  let lastAnchorPos = 0;
  for (let i = 0; i < spoken.length; i++) {
    const p = parseSpokenNumberAt(spoken, i);
    if (p && !isLikelyContentNumber(spoken, i, p, expectedVerseNums)) {
      const vIdx = verses.findIndex((v) => v.number === p.value);
      if (vIdx >= 0) {
        currentVerseIdx = vIdx;
        lastAnchorPos = i + p.length;
      }
      i += p.length - 1;
    }
  }

  const curVerse = verses[currentVerseIdx];
  const curTokens = buildExpectedTokens([curVerse]);
  const spokenInCurVerse = spoken.slice(lastAnchorPos);

  // Nếu đã đọc gần hết câu hiện tại, nhắc sang câu kế tiếp kèm SỐ CÂU
  if (spokenInCurVerse.length >= Math.max(3, curTokens.length - 2)) {
    const nextVerse = verses[currentVerseIdx + 1];
    if (!nextVerse) return null;
    const nextWords = buildExpectedTokens([nextVerse])
      .slice(0, count)
      .map((t) => t.original)
      .join(' ');
    const numWord = numberToVietnameseWords(nextVerse.number);
    return {
      hintText: `Số ${nextVerse.number} (${numWord}), ${nextWords}`,
      speakText: `Câu ${numWord}, ${nextWords}`,
      verseNumber: nextVerse.number,
      includesVerseNumber: true,
    };
  }

  // Nếu đang ở giữa câu hiện tại, tìm vị trí tiếp theo trong câu hiện tại
  const tail = spokenInCurVerse.slice(-2);
  let pos = Math.min(spokenInCurVerse.length, Math.max(0, curTokens.length - 1));
  if (tail.length > 0) {
    let bestScore = -1;
    for (let idx = 0; idx < curTokens.length; idx++) {
      let sc = 0;
      for (let k = 0; k < tail.length; k++) {
        const ei = idx - (tail.length - 1 - k);
        if (ei >= 0 && ei < curTokens.length) {
          const p = wordPairScore(curTokens[ei].clean, tail[k]);
          if (p.status === 'correct') sc += 2;
          else if (p.status === 'near') sc += 1.2;
        }
      }
      if (sc > bestScore) {
        bestScore = sc;
        pos = idx + 1;
      }
    }
  }

  if (pos >= curTokens.length) {
    const nextVerse = verses[currentVerseIdx + 1];
    if (!nextVerse) return null;
    const nextWords = buildExpectedTokens([nextVerse])
      .slice(0, count)
      .map((t) => t.original)
      .join(' ');
    const numWord = numberToVietnameseWords(nextVerse.number);
    return {
      hintText: `Số ${nextVerse.number} (${numWord}), ${nextWords}`,
      speakText: `Câu ${numWord}, ${nextWords}`,
      verseNumber: nextVerse.number,
      includesVerseNumber: true,
    };
  }

  const sliceWords = curTokens.slice(pos, pos + count).map((t) => t.original).join(' ');
  return {
    hintText: sliceWords,
    speakText: sliceWords,
    verseNumber: curVerse.number,
    includesVerseNumber: false,
  };
}
