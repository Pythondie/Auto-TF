"use client";
// Nut "Ủng hộ" trong tien ich (Monetization buoc 6): dung lai CHINH QR quyen gop cua /quyen-gop (BIDV qua VietQR,
// cau hinh ENV BANK_*). Bam -> mo QR ngay tai cho (khong modal -> khong bi Dock che o 360px). Chua cau hinh -> an han.
// Tu nguyen, khong mo khoa tinh nang, khong luu giao dich; bam mo = 1 su kien "cta:donate", sao chep = "cta:donate-copy".
// Ban app cua hang / app Tarot: an han (chinh sach thanh toan cua cua hang). Rap phim: KHONG dat (chua ro ban quyen).
import { useEffect, useId, useState } from "react";
import { Check, Copy, HeartHandshake, X } from "lucide-react";
import Link from "next/link";
import { api } from "@/app/_lib/api";
import { track, trackOnce } from "@/app/_lib/track";
import Button from "@/app/_ui/Button";
import { DONATE_MEMO, vietQrUrl } from "@/lib/vietqr";

let cached = null; // 1 lan / phien tab cho moi tien ich
function loadBank() {
  if (!cached) cached = api("/api/donate").catch(() => ({ configured: false }));
  return cached;
}

function CopyLine({ label, value }) {
  const [ok, setOk] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(String(value)); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* trinh duyet chan clipboard */ }
    trackOnce("cta", "donate-copy"); // y dinh chuyen khoan (1 lan / lan tai trang), khong ghi gia tri
  };
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-1.5">
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-[0.16em] text-stone-500">{label}</p>
        <p className="truncate font-mono text-sm text-stone-100">{value}</p>
      </div>
      <Button size="icon" variant="ghost" icon={ok ? Check : Copy} aria-label={`Sao chép ${label}`} onClick={copy} />
    </div>
  );
}

/** @param {{ from: string, className?: string }} props  from: tien ich dang dung (chi de phan biet test id). */
export default function DonateCta({ from, className = "" }) {
  const id = useId();
  const [bank, setBank] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let alive = true;
    loadBank().then((b) => { if (alive) setBank(b); });
    return () => { alive = false; };
  }, []);
  if (!bank?.configured) return null;
  const qr = vietQrUrl(bank);

  const show = () => { setOpen(true); track("cta", "donate"); };
  return (
    <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-3 ${className}`} data-testid={`donate-${from}`}
      data-store-hide="" data-ch-hide="tarot">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <HeartHandshake className="size-5 shrink-0 text-rose-200" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm text-stone-300">Thấy hữu ích? <span className="text-stone-100">Ủng hộ tuỳ tâm</span> để duy trì máy chủ – mọi tiện ích vẫn miễn phí.</p>
        {open
          ? <Button size="icon" variant="ghost" icon={X} aria-label="Đóng mã QR" onClick={() => setOpen(false)} />
          : <Button size="md" variant="secondary" onClick={show} aria-expanded={open} aria-controls={`${id}-qr`} data-testid={`donate-open-${from}`} className="max-sm:w-full">Ủng hộ</Button>}
      </div>
      {open && (
        <div id={`${id}-qr`} className="mt-3 grid gap-3 sm:grid-cols-[180px_1fr]">
          <div className="mx-auto w-full max-w-[180px] rounded-2xl bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt={`Mã VietQR quyên góp tới ${bank.bankName} ${bank.accountNo}`} width={180} height={180} loading="lazy"
              referrerPolicy="no-referrer" className="aspect-square w-full rounded-xl object-contain" data-testid={`donate-qr-${from}`} />
          </div>
          <div className="flex min-w-0 flex-col gap-2">
            <CopyLine label="Ngân hàng" value={bank.bankName} />
            <CopyLine label="Số tài khoản" value={bank.accountNo} />
            <CopyLine label="Chủ tài khoản" value={bank.accountName} />
            <CopyLine label="Nội dung" value={DONATE_MEMO} />
            <p className="text-[11px] leading-relaxed text-stone-400">
              Quét bằng app ngân hàng, số tiền tuỳ bạn. Tự nguyện, không mở khoá tính năng nào; website không lưu giao dịch.{" "}
              <Link href="/quyen-gop" prefetch={false} className="text-stone-200 underline underline-offset-4 hover:text-white">Chọn sẵn số tiền</Link>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
