import { NextResponse } from "next/server";
import {
  CODE_TTL_SECONDS, clientIp, codeDigest, configStatus, newLoginCode, randomNonce,
  sameOrigin, sendTelegram, sign,
} from "@/lib/server";

export const dynamic = "force-dynamic";
const COOLDOWN_MS = 60_000; // chong spam ma ve Telegram (theo tung instance serverless)

export async function POST(request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: "Origin không hợp lệ" }, { status: 403 });
  const cfg = configStatus();
  if (!cfg.github || !cfg.telegram) {
    return NextResponse.json({ error: "Server chưa cấu hình GH_PAT / Telegram." }, { status: 503 });
  }
  const now = Date.now();
  const last = globalThis.__atfLastCodeAt || 0;
  if (now - last < COOLDOWN_MS) {
    const wait = Math.ceil((COOLDOWN_MS - (now - last)) / 1000);
    return NextResponse.json({ error: `Vừa gửi mã, thử lại sau ${wait} giây.` }, { status: 429 });
  }
  globalThis.__atfLastCodeAt = now;

  const code = newLoginCode();
  const nonce = randomNonce();
  try {
    await sendTelegram(
      `🔐 Mã đăng nhập Auto-TF Dashboard: ${code}\n` +
      `Hết hạn sau ${CODE_TTL_SECONDS / 60} phút. IP: ${clientIp(request)}\n` +
      `Không phải bạn? Bỏ qua tin nhắn này.`,
    );
  } catch (err) {
    globalThis.__atfLastCodeAt = 0;
    return NextResponse.json({ error: `Không gửi được Telegram: ${err.message}` }, { status: 502 });
  }
  const challenge = sign({
    t: "challenge", n: nonce, d: codeDigest(code, nonce),
    exp: Math.floor(now / 1000) + CODE_TTL_SECONDS,
  });
  return NextResponse.json({ challenge });
}
