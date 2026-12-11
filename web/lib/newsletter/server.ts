// Phan server cua kenh push (spec v5 Phase 4): doc du lieu tu cache Phase 1 (KHONG goi nguon truc tiep ngoai TTL),
// gia hom truoc tu DB lich su, ham gui Telegram (Bot API) / email (Resend free tier - tuy chon qua ENV).
import "server-only";
import { getData } from "@/lib/data/cache";
import { readSeries, slug, vnDay } from "@/lib/data/snapshot";
import { snapshotDb } from "@/lib/data/snapshot-db";
import { SITE_NAME, SITE_URL } from "@/lib/seo";
import { TelegramError, tg } from "@/lib/telegram";
import { buildDigest, emailContent, pickSjc, telegramText, type Digest } from "./digest";
import type { SendOutcome, Sender } from "./run";
import type { Subscriber } from "./subscriber";

export const pushDb = snapshotDb;

const site = () => SITE_URL.replace(/\/+$/, "");
export const confirmUrl = (token: string) => `${site()}/api/subscribe/confirm?token=${token}`;
export const unsubUrl = (token: string) => `${site()}/api/subscribe/huy?token=${token}`;

/** Ban tin cua ngay `now` tu Data Cache + DB lich su. Khong co du lieu nao -> null. */
export async function loadDigest(now: number = Date.now()): Promise<Digest | null> {
  const [gold, fx, interest] = await Promise.all([getData("gold"), getData("fx"), getData("interest")]);
  let sjcPrevSell: { day: string; value: number } | null = null;
  const sjc = pickSjc(gold?.data);
  const exec = snapshotDb();
  if (sjc && exec) {
    try {
      const today = vnDay(now);
      const prev = (await readSeries(exec, "gold", slug(sjc.id), 8, now)).filter((p) => p.date < today).at(-1);
      if (prev) sjcPrevSell = { day: prev.date, value: prev.value };
    } catch (err) {
      console.error(`[push] không đọc được giá hôm trước – ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return buildDigest({ gold, fx, interest, sjcPrevSell, now, siteUrl: site() });
}

// ---------------------------------------------------------------- Telegram
/** 403 (bi chan / bot bi kick), 400 chat not found / deactivated -> nguoi nhan khong con -> 'gone'. */
function tgOutcome(err: unknown): SendOutcome {
  if (err instanceof TelegramError && (err.status === 403 || (err.status === 400 && /chat not found|deactivated|blocked/i.test(err.description)))) return "gone";
  return "error";
}

export function telegramSender(d: Digest, ownerChannel: string | null): Sender {
  return async (sub: Subscriber) => {
    try {
      await tg("sendMessage", {
        chat_id: sub.externalId,
        // Kenh cong khai cua chu site: khong lo token huy, nguoi xem tu roi kenh
        text: sub.externalId === ownerChannel ? telegramText(d, null, false) : telegramText(d, unsubUrl(sub.token)),
        parse_mode: "HTML",
        disable_web_page_preview: true,
      });
      return "ok";
    } catch (err) {
      return tgOutcome(err);
    }
  };
}

export const ownerChannelId = (): string | null => String(process.env.TELEGRAM_CHANNEL_ID || "").trim() || null;

// ---------------------------------------------------------------- Email (Resend)
const RESEND_URL = (process.env.RESEND_API_URL || "https://api.resend.com").replace(/\/+$/, "");

export const emailConfigured = (): boolean => Boolean(String(process.env.RESEND_API_KEY || "").trim() && String(process.env.EMAIL_FROM || "").trim());
/** Free tier Resend: 100 thu / ngay -> mac dinh 90 thu digest / lan chay (chua tinh thu xac nhan). */
export const emailCap = (): number => {
  const n = Number(process.env.EMAIL_DAILY_CAP || 90);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 90;
};

async function sendEmail(to: string, subject: string, text: string, html: string, unsub: string | null): Promise<SendOutcome> {
  if (!emailConfigured()) return "error";
  let res: Response;
  try {
    res = await fetch(`${RESEND_URL}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${String(process.env.RESEND_API_KEY).trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: String(process.env.EMAIL_FROM).trim(),
        to: [to],
        subject,
        text,
        html,
        ...(unsub ? { headers: { "List-Unsubscribe": `<${unsub}>` } } : {}),
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return "error";
  }
  if (res.ok) return "ok";
  // 422 = dia chi khong hop le (vinh vien) -> ngung gui
  return res.status === 422 ? "gone" : "error";
}

export function emailSender(d: Digest): Sender {
  return (sub: Subscriber) => {
    const u = unsubUrl(sub.token);
    const c = emailContent(d, u, SITE_NAME);
    return sendEmail(sub.externalId, c.subject, c.text, c.html, u);
  };
}

/** Thu xac nhan (buoc 1 double opt-in). Khong co link huy vi chua dang ky; khong bam = khong bao gio nhan thu. */
export function sendConfirmEmail(to: string, token: string): Promise<SendOutcome> {
  const url = confirmUrl(token);
  const text = [
    `Có người (hy vọng là bạn) vừa đăng ký nhận bản tin sáng của ${SITE_NAME} bằng địa chỉ này.`,
    "",
    `Bấm để xác nhận: ${url}`,
    "",
    "Không phải bạn? Bỏ qua thư này – bạn sẽ không nhận thêm thư nào.",
  ].join("\n");
  const html = `<p>Có người (hy vọng là bạn) vừa đăng ký nhận bản tin sáng của ${SITE_NAME} bằng địa chỉ này.</p><p><a href="${url}">Xác nhận nhận bản tin</a></p><p style="font-size:12px;color:#666">Không phải bạn? Bỏ qua thư này – bạn sẽ không nhận thêm thư nào.</p>`;
  return sendEmail(to, `Xác nhận nhận bản tin – ${SITE_NAME}`, text, html, null);
}
