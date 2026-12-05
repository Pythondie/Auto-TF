// Daily Quote: 1 cau trich dan Dark Gothic moi ngay (gio Viet Nam), sinh bang lop AI (lib/ai: Gemini KEY1..KEY4 ->
// OpenRouter du phong) va cache tren Turso.
//  - CHI chay phia server: KEY1..KEY4 / OPENROUTER_API_KEY khong bao gio roi khoi server (import "server-only").
//  - Moi ngay goi AI toi da ~1 lan: doc cache Turso -> neu chua co moi sinh -> INSERT OR IGNORE
//    (UNIQUE date_string: nhieu instance sinh cung luc thi ban ghi dau tien thang, moi nguoi thay cung 1 cau).
//  - Loi API / thieu key / Turso loi -> tra quote mac dinh (khong luu, de lan sau thu lai) + nghi 10 phut
//    tren instance do de khong goi AI lien tuc khi dich vu dang loi.
import "server-only";
import { db, dbConfigured } from "./db";
import { aiText } from "./ai";

const TIMEOUT_MS = 12_000;
const RETRY_AFTER_FAIL_MS = 10 * 60 * 1000;
const MAX_WORDS = 40; // prompt yeu cau < 30 chu; chua them chut khoang an toan
const MAX_QUOTE_CHARS = 240;
const MAX_AUTHOR_CHARS = 60;
export const QUOTE_TZ = "Asia/Ho_Chi_Minh";

export const QUOTE_PROMPT = "Tạo 1 quote ngắn dưới 30 chữ phong cách Dark Gothic, trả về JSON gồm 'quote' và 'author'";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS daily_quotes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    quote_text TEXT NOT NULL,
    author TEXT NOT NULL,
    date_string TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  )`,
];

// Quote mac dinh khi OpenRouter loi (chon theo ngay -> ca ngay hien cung 1 cau)
export const FALLBACK_QUOTES = Object.freeze([
  { quote: "Bóng tối không nuốt chửng ánh sáng; nó chỉ dạy ta biết trân quý từng ngọn nến.", author: "Khúc Nguyệt Thực" },
  { quote: "Những linh hồn đẹp nhất thường được rèn từ đêm dài nhất.", author: "Sách Cấm Vô Danh" },
  { quote: "Hãy để mưa rửa trôi lời dối trá, chỉ còn lại sự thật lạnh lẽo và kiêu hãnh.", author: "Tu Viện Sương Mù" },
  { quote: "Ta không sợ bóng đêm. Ta là kẻ thắp nến giữa lòng nó.", author: "Hầu Tước Tro Tàn" },
  { quote: "Vết nứt trên kính màu là nơi ánh trăng lọt vào.", author: "Nhà Thờ Đá Đen" },
  { quote: "Im lặng là bản thánh ca cuối cùng của những kẻ đã thấu hiểu.", author: "Bia Mộ Không Tên" },
  { quote: "Hoa hồng đen vẫn nở, dù chẳng ai đứng đợi bình minh.", author: "Nữ Bá Tước Quạ" },
  { quote: "Mỗi vì sao tắt đi đều để lại một câu chuyện cho bóng tối giữ gìn.", author: "Biên Niên Sử Đêm" },
  { quote: "Đừng tìm lối ra khỏi màn đêm; hãy học cách nhìn trong nó.", author: "Người Gác Hầm Mộ" },
  { quote: "Chuông nhà thờ điểm nửa đêm, và những giấc mơ thật nhất bắt đầu thức dậy.", author: "Thi Sĩ Sương Đêm" },
  { quote: "Vương miện nặng nhất là thứ ta tự đội lên khi không ai nhìn thấy.", author: "Hoàng Tử Tro Bụi" },
  { quote: "Dưới lớp mưa bạc, thành phố thì thầm những bí mật nó chưa từng kể.", author: "Ký Ức Neon" },
]);

let schemaReady = null;
let memo = null; //         { date, value } - cache trong bo nho instance (giam truy van Turso)
let failedAt = 0; //        lan goi OpenRouter that bai gan nhat
const inflight = new Map(); // date -> Promise (gop cac request dong thoi tren cung instance)

function ensureQuoteSchema() {
  schemaReady ??= db().batch(SCHEMA, "write").catch((err) => {
    schemaReady = null;
    throw err;
  });
  return schemaReady;
}

/** Ngay hien tai theo gio Viet Nam, dang YYYY-MM-DD. */
export function todayString(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: QUOTE_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function fallbackQuote(date) {
  let h = 0;
  for (const ch of String(date)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return FALLBACK_QUOTES[h % FALLBACK_QUOTES.length];
}

const clean = (s, max) => String(s ?? "")
  .replace(/[\u0000-\u001f\u007f]/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/^["'“”‘’«»]+|["'“”‘’«»]+$/g, "")
  .trim()
  .slice(0, max);

/**
 * Lay { quote, author } tu noi dung model tra ve. Model mien phi hay boc JSON trong ```json``` hoac
 * them loi dan -> tim doi tuong JSON dau tien. Tra null neu khong hop le (rong / qua dai / khong phai JSON).
 */
export function parseQuote(content) {
  const text = String(content || "");
  const match = text.match(/\{[\s\S]*?\}/);
  if (!match) return null;
  let data;
  try {
    data = JSON.parse(match[0]);
  } catch {
    return null;
  }
  if (!data || typeof data !== "object") return null;
  const quote = clean(data.quote ?? data.text ?? data.quote_text, MAX_QUOTE_CHARS + 1);
  const author = clean(data.author ?? data.by, MAX_AUTHOR_CHARS) || "Vô danh";
  if (!quote || quote.length > MAX_QUOTE_CHARS || quote.split(" ").length > MAX_WORDS) return null;
  return { quote, author };
}

/** Sinh quote qua lop AI (Gemini KEY1..KEY4 -> OpenRouter, lib/ai). Nem loi neu that bai. */
async function generateQuote() {
  const content = await aiText({
    messages: [
      { role: "system", content: "Bạn là thi sĩ Dark Gothic. Chỉ trả về đúng một đối tượng JSON {\"quote\": \"...\", \"author\": \"...\"}, không giải thích." },
      { role: "user", content: QUOTE_PROMPT },
    ],
    temperature: 0.9,
    maxTokens: 300,
    json: true,
    timeoutMs: TIMEOUT_MS,
  });
  const parsed = parseQuote(content);
  if (!parsed) throw new Error("AI trả về nội dung không hợp lệ");
  return parsed;
}

async function readCached(date) {
  const rs = await db().execute({ sql: "SELECT quote_text, author FROM daily_quotes WHERE date_string = ? LIMIT 1", args: [date] });
  const row = rs.rows[0];
  return row ? { quote: String(row.quote_text), author: String(row.author) } : null;
}

async function resolve(date) {
  const useDb = dbConfigured();
  if (useDb) {
    try {
      await ensureQuoteSchema();
      const cached = await readCached(date);
      if (cached) return { ...cached, date, source: "cache" };
    } catch (err) {
      console.error(`[daily-quote] Turso read: ${err?.message || err}`);
    }
  }

  if (Date.now() - failedAt < RETRY_AFTER_FAIL_MS) return { ...fallbackQuote(date), date, source: "fallback" };

  let generated;
  try {
    generated = await generateQuote();
  } catch (err) {
    failedAt = Date.now();
    console.error(`[daily-quote] ${err?.message || err}${err?.hint ? ` – ${err.hint}` : ""}`);
    return { ...fallbackQuote(date), date, source: "fallback" };
  }

  if (useDb) {
    try {
      await db().execute({
        sql: "INSERT OR IGNORE INTO daily_quotes (quote_text, author, date_string, created_at) VALUES (?, ?, ?, ?)",
        args: [generated.quote, generated.author, date, Date.now()],
      });
      // Instance khac co the da ghi truoc (UNIQUE) -> tra ban ghi thang de moi nguoi thay cung 1 cau
      const winner = await readCached(date);
      if (winner) return { ...winner, date, source: "ai" };
    } catch (err) {
      console.error(`[daily-quote] Turso write: ${err?.message || err}`);
    }
  }
  return { ...generated, date, source: "ai" };
}

/** Quote cua hom nay: { quote, author, date, source: "cache" | "ai" | "fallback" }. */
export async function getDailyQuote() {
  const date = todayString();
  if (memo?.date === date) return memo.value;
  if (!inflight.has(date)) {
    inflight.set(date, resolve(date)
      .then((value) => {
        if (value.source !== "fallback") memo = { date, value: { ...value, source: "cache" } };
        return value;
      })
      .finally(() => inflight.delete(date)));
  }
  return inflight.get(date);
}

// Lop Vercel Data Cache (chung MOI instance / vung) truoc Turso: instance lanh khong phai ket noi Turso
// (200-400ms) moi co quote -> trang chu render san quote (LCP) ngay ca luot dau. Chi luu quote that cua dung ngay.
let sharedCache = null;
async function sharedQuote(date) {
  if (!sharedCache) {
    const { unstable_cache } = await import("next/cache");
    sharedCache = unstable_cache(async (day) => {
      const value = await getDailyQuote();
      if (!value?.quote || value.source === "fallback" || value.date !== day) throw new Error("khong luu quote du phong");
      return { ...value, source: "cache" };
    }, ["daily-quote-v1"], { revalidate: 3600 });
  }
  return sharedCache(date);
}

/**
 * Quote cho render phia server (trang chu): tra ngay neu instance da co trong bo nho, neu khong doi toi da
 * `waitMs` (Data Cache thuong < 50ms, Turso < 100-400ms). Qua han -> null (client tu goi /api/daily-quote nhu truoc);
 * request van chay tiep (after) va lam nong cache cho lan sau. Khong bao gio nem loi.
 */
export async function peekDailyQuote(waitMs = 250) {
  const date = todayString();
  if (memo?.date === date) return memo.value;
  let timer;
  const work = sharedQuote(date).catch(() => getDailyQuote());
  try {
    const hit = await Promise.race([work, new Promise((r) => { timer = setTimeout(() => r(null), waitMs); })]);
    if (hit?.source === "cache" && hit.date === date) memo = { date, value: hit };
    if (!hit) await keepAlive(work);
    return hit;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function keepAlive(promise) {
  try {
    const { after } = await import("next/server");
    after(() => promise.catch(() => {}));
  } catch {
    promise.catch(() => {});
  }
}
