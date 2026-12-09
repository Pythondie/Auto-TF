"use client";

// Trang /quyen-gop: ung ho tu nguyen bang VietQR. So tien tuy chon (bo trong = nguoi ung ho tu nhap trong app ngan hang).
// Anh QR tai thang tu img.vietqr.io (Quick Link, khong can khoa) - khong qua may chu cua site, khong luu giao dich.
import { useMemo, useState } from "react";
import { Check, Copy, HeartHandshake } from "lucide-react";
import Link from "next/link";
import { GLASS_PANEL, GlassShellLayers } from "../../_components/glass";

const AMOUNTS = [20_000, 50_000, 100_000, 200_000];
const MEMO = "UNG HO TRONG DAI";
const MAX_AMOUNT = 50_000_000;
const vnd = (n) => `${Number(n || 0).toLocaleString("vi-VN")}đ`;

function Panel({ className = "", children, ...props }) {
  return (
    <section className={`${GLASS_PANEL} rounded-[var(--glass-radius-lg)] ${className}`} {...props}>
      <GlassShellLayers />
      <div className="relative z-10">{children}</div>
    </section>
  );
}

function CopyRow({ label, value }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(String(value));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* trinh duyet chan clipboard */ }
  }
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2">
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-[0.18em] text-stone-500">{label}</p>
        <p className="truncate font-mono text-sm text-stone-100">{value}</p>
      </div>
      <button type="button" onClick={copy} aria-label={`Sao chép ${label}`}
        className="grid size-10 shrink-0 place-items-center rounded-full border border-white/10 text-stone-400 transition hover:border-white/25 hover:text-white">
        {copied ? <Check className="size-4 text-emerald-300" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

export default function DonateView({ bank }) {
  const [amount, setAmount] = useState(0); // 0 = khong dien san
  const [custom, setCustom] = useState("");

  const qr = useMemo(() => {
    if (!bank?.configured) return "";
    const url = new URL(`https://img.vietqr.io/image/${encodeURIComponent(bank.bankId)}-${encodeURIComponent(bank.accountNo)}-compact2.png`);
    if (amount > 0) url.searchParams.set("amount", String(amount));
    url.searchParams.set("addInfo", MEMO);
    url.searchParams.set("accountName", bank.accountName);
    return url.href;
  }, [bank, amount]);

  function pick(n) {
    setCustom("");
    setAmount((a) => (a === n ? 0 : n));
  }
  function onCustom(e) {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 8);
    setCustom(digits);
    const n = Number(digits);
    setAmount(n >= 1_000 && n <= MAX_AMOUNT ? n : 0);
  }

  return (
    <div className="space-y-6">
      <Panel className="p-6 sm:p-8">
        <h2 className="flex items-center gap-2 font-display text-3xl text-stone-100"><HeartHandshake className="size-6" aria-hidden="true" /> Ủng hộ website</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-400">
          Mọi tiện ích trên website miễn phí cho tất cả. Nếu thấy hữu ích, bạn có thể góp một chút để duy trì máy chủ và phát triển thêm tính năng – hoàn toàn tự nguyện, số tiền tuỳ tâm. Cảm ơn bạn!
        </p>
      </Panel>

      {bank?.configured ? (
        <Panel className="p-5 sm:p-7" data-testid="donate-box">
          <div className="grid gap-6 md:grid-cols-[minmax(0,300px)_1fr]">
            <div className="mx-auto w-full max-w-[300px]">
              <div className="rounded-3xl border border-white/10 bg-white p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt={`Mã VietQR quyên góp tới ${bank.bankName} ${bank.accountNo}${amount ? `, số tiền ${vnd(amount)}` : ""}`}
                  width={300} height={300} className="aspect-square w-full rounded-2xl object-contain" referrerPolicy="no-referrer" data-testid="donate-qr" />
              </div>
            </div>
            <div className="space-y-4">
              <fieldset>
                <legend className="mb-2 text-sm font-medium text-stone-200">Số tiền (không bắt buộc)</legend>
                <div className="flex flex-wrap gap-2">
                  {AMOUNTS.map((n) => (
                    <button key={n} type="button" onClick={() => pick(n)} aria-pressed={amount === n && !custom} data-testid={`donate-amount-${n}`}
                      className={`min-h-10 rounded-full border px-4 text-sm tabular-nums transition ${amount === n && !custom ? "border-white/50 bg-white/15 text-white" : "border-white/10 bg-white/[0.03] text-stone-300 hover:border-white/25"}`}>
                      {vnd(n)}
                    </button>
                  ))}
                  <label className="sr-only" htmlFor="donate-custom">Số tiền khác</label>
                  <input id="donate-custom" inputMode="numeric" placeholder="Số khác" value={custom ? Number(custom).toLocaleString("vi-VN") : ""} onChange={onCustom}
                    className="min-h-10 w-32 rounded-full border border-white/10 bg-black/30 px-4 text-sm tabular-nums text-stone-100 placeholder:text-stone-500 focus:border-white/40 focus:outline-none" />
                </div>
              </fieldset>
              <div className="space-y-2.5">
                <CopyRow label="Ngân hàng" value={bank.bankName} />
                <CopyRow label="Số tài khoản" value={bank.accountNo} />
                <CopyRow label="Chủ tài khoản" value={bank.accountName} />
                <CopyRow label="Nội dung" value={MEMO} />
              </div>
            </div>
          </div>
        </Panel>
      ) : (
        <Panel className="p-6 sm:p-8">
          <p className="text-sm text-stone-300">Kênh quyên góp đang được chuẩn bị – cảm ơn bạn đã quan tâm.</p>
        </Panel>
      )}

      <Panel className="p-6 sm:p-8">
        <h2 className="font-display text-2xl text-stone-100">Lưu dữ liệu lên Cloud?</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-stone-400">
          Quyên góp không mở khoá tính năng nào. Muốn lưu dữ liệu và dùng lại trên mọi thiết bị, hãy{" "}
          <Link href="/tai-khoan" prefetch={false} className="text-stone-100 underline underline-offset-4 hover:text-white">đăng ký tài khoản bằng Telegram</Link> – admin sẽ duyệt.
        </p>
      </Panel>
    </div>
  );
}
