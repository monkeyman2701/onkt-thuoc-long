import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/ogg",
  "audio/aac",
  "audio/x-m4a",
]);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    const err = new Error("Chưa cấu hình khóa Gemini API trên máy chủ (Settings > Secrets).");
    (err as Error & { statusCode?: number }).statusCode = 503;
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function handleGeminiError(err: unknown, res: express.Response) {
  const statusCode =
    typeof err === "object" && err !== null && "statusCode" in err
      ? Number((err as { statusCode?: number }).statusCode)
      : typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: number }).status)
        : 500;

  const message = err instanceof Error ? err.message : "Đã xảy ra lỗi khi kết nối Giám khảo AI.";

  if (message.includes("API_KEY_INVALID") || statusCode === 403 || statusCode === 400) {
    return res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 400).json({
      error: "Khóa Gemini API chưa hợp lệ hoặc thiếu quyền truy cập. Vui lòng kiểm tra trong mục Settings > Secrets.",
    });
  }

  if (statusCode === 429 || message.includes("RESOURCE_EXHAUSTED")) {
    return res.status(429).json({
      error: "Hệ thống AI đang bận hoặc vượt giới hạn lượt gọi. Vui lòng thử lại sau ít giây.",
    });
  }

  return res.status(statusCode >= 400 && statusCode < 600 ? statusCode : 500).json({
    error: message,
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/examiner/evaluate", async (req, res) => {
    try {
      const body = req.body ?? {};
      const originalText = typeof body.originalText === "string" ? body.originalText.trim() : "";
      const spokenText = typeof body.spokenText === "string" ? body.spokenText.trim() : "";
      const scopeLabel = typeof body.scopeLabel === "string" ? body.scopeLabel.trim() : "Đoạn Kinh Thánh";
      const accuracy = typeof body.accuracy === "number" ? Math.round(body.accuracy) : 0;
      const verseNumberScore = typeof body.verseNumberScore === "number" ? Math.round(body.verseNumberScore) : accuracy;
      const contentScore = typeof body.contentScore === "number" ? Math.round(body.contentScore) : accuracy;
      const orderScore = typeof body.orderScore === "number" ? Math.round(body.orderScore) : 100;
      const isMockExam = Boolean(body.isMockExam);

      if (!originalText || originalText.length > 10000) {
        return res.status(400).json({ error: "Văn bản gốc không hợp lệ." });
      }
      if (spokenText.length > 10000) {
        return res.status(400).json({ error: "Đoạn đọc quá dài." });
      }

      const missingWords: string[] = Array.isArray(body.missingWords)
        ? body.missingWords.filter((w: unknown): w is string => typeof w === "string").slice(0, 20)
        : [];
      const extraWords: string[] = Array.isArray(body.extraWords)
        ? body.extraWords.filter((w: unknown): w is string => typeof w === "string").slice(0, 20)
        : [];
      const wrongWords: { expected: string; spoken: string }[] = Array.isArray(body.wrongWords)
        ? body.wrongWords
            .filter(
              (item: unknown): item is { expected: string; spoken: string } =>
                typeof item === "object" &&
                item !== null &&
                typeof (item as { expected?: unknown }).expected === "string" &&
                typeof (item as { spoken?: unknown }).spoken === "string"
            )
            .slice(0, 20)
        : [];
      const skippedVerses: number[] = Array.isArray(body.skippedVerses)
        ? body.skippedVerses.filter((n: unknown): n is number => typeof n === "number").slice(0, 21)
        : [];
      const numberErrors: string[] = Array.isArray(body.numberErrors)
        ? body.numberErrors.filter((s: unknown): s is string => typeof s === "string").slice(0, 21)
        : [];
      const spellingNotes: string[] = Array.isArray(body.spellingNotes)
        ? body.spellingNotes.filter((s: unknown): s is string => typeof s === "string").slice(0, 15)
        : [];

      const ai = getGeminiClient();

      const prompt = `
Phạm vi kiểm tra: ${scopeLabel}
Chế độ: ${isMockExam ? "Thi thử (không gợi ý)" : "Luyện đọc có nhắc bài"}
Quy tắc thi bắt buộc: Thí sinh PHẢI đọc cả SỐ CÂU trước mỗi câu (ví dụ: "Một, Lúc ấy...", "Mười bốn, Sáng danh Chúa...").
Điểm tổng hợp: ${accuracy}% (Số câu: ${verseNumberScore}%, Nội dung: ${contentScore}%, Thứ tự: ${orderScore}%)

Văn bản gốc (bản dịch tiếng Việt 1925):
"""
${originalText}
"""

Bản người học đã đọc (chuyển từ giọng nói):
"""
${spokenText || "(Chưa ghi nhận được lời đọc rõ ràng)"}
"""

Tổng hợp lỗi đối chiếu sơ bộ:
- Lỗi đọc số câu: ${numberErrors.length > 0 ? numberErrors.join("; ") : "Đọc đủ và đúng tất cả số câu"}
- Từ bỏ sót: ${missingWords.length > 0 ? missingWords.join(", ") : "Không đáng kể"}
- Từ nhầm/sai: ${wrongWords.length > 0 ? wrongWords.map((w) => `"${w.spoken}" thay vì "${w.expected}"`).join("; ") : "Không có"}
- Từ đọc dư: ${extraWords.length > 0 ? extraWords.join(", ") : "Không có"}
- Câu có dấu hiệu bị bỏ sót: ${skippedVerses.length > 0 ? skippedVerses.map((v) => `Câu ${v}`).join(", ") : "Không"}
- Lưu ý chính tả 1925 (lỗi nhẹ): ${spellingNotes.length > 0 ? spellingNotes.join("; ") : "Không"}

Hãy nhận xét ngắn gọn, thân thiện, khích lệ và thực tế bằng tiếng Việt:
1) Nhận xét cả việc đọc số câu (có quên số hoặc nhầm số câu nào không) lẫn nội dung câu.
2) Chỉ ra 2-3 chỗ hay sai hoặc sót nhất cần ôn.
3) Nếu có từ đọc theo chính tả hiện đại ("này"/"nầy", "sinh"/"sanh"), nhắc nhẹ cho thí sinh nhớ bản 1925.
4) Gợi ý mẹo nhớ nhanh (ví dụ gắn số câu với ý chính mở đầu của câu đó).
`.trim();

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            "Bạn là Giám khảo AI thân thiện, điềm đạm, chuyên chấm thi đọc thuộc lòng Kinh Thánh tiếng Việt (Lu-ca 2:1-21, bản dịch 1925). Trong kỳ thi này thí sinh bắt buộc phải đọc cả số câu trước mỗi câu. Hãy nhận xét ngắn gọn, ấm áp, chỉ dựa trên văn bản gốc người dùng cung cấp.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              praise: {
                type: Type.STRING,
                description: "1-2 câu khen điểm làm tốt cụ thể.",
              },
              topMistakes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "2-3 chỗ cần chú ý nhất (từ thiếu, nhầm từ, hoặc bỏ sót câu).",
              },
              memoryTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "2-3 mẹo ghi nhớ cụ thể (chia cụm nhịp điệu, hình ảnh hóa bối cảnh, từ nối).",
              },
              closingNote: {
                type: Type.STRING,
                description: "1 câu động viên ngắn gọn.",
              },
            },
            required: ["praise", "topMistakes", "memoryTips", "closingNote"],
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      return res.json(parsed);
    } catch (err) {
      return handleGeminiError(err, res);
    }
  });

  app.post("/api/speech/transcribe", async (req, res) => {
    try {
      const body = req.body ?? {};
      const audioBase64 = typeof body.audioBase64 === "string" ? body.audioBase64.trim() : "";
      const rawMime = typeof body.mimeType === "string" ? body.mimeType.split(";")[0].trim().toLowerCase() : "audio/webm";
      const mimeType = ALLOWED_AUDIO_MIMES.has(rawMime) ? rawMime : "audio/webm";

      if (!audioBase64) {
        return res.status(400).json({ error: "Không nhận được dữ liệu âm thanh." });
      }
      if (audioBase64.length > 14_000_000) {
        return res.status(413).json({ error: "Đoạn ghi âm quá lớn. Vui lòng đọc từng đoạn ngắn hơn." });
      }

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text: "Hãy chép lại chính xác từng chữ tiếng Việt được đọc trong đoạn ghi âm này (đây là bài thi đọc thuộc lòng Phúc Âm Lu-ca 2). Chỉ trả về đúng lời đọc, không thêm giải thích.",
            },
          ],
        },
      });

      return res.json({ transcript: (response.text ?? "").trim() });
    } catch (err) {
      return handleGeminiError(err, res);
    }
  });

  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer();
