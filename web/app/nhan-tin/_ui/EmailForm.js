"use client";

// Form dang ky ban tin qua email (buoc 1 double opt-in) -> POST /api/subscribe. Tra loi chung, khong lo email nao da dang ky.
import { useState } from "react";
import { api } from "../../_lib/api";

export default function EmailForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState({ busy: false, ok: null, text: "" });

  async function submit(e) {
    e.preventDefault();
    if (state.busy) return;
    setState({ busy: true, ok: null, text: "" });
    try {
      const r = await api("/api/subscribe", { method: "POST", body: JSON.stringify({ channel: "email", target: email }) });
      setState({ busy: false, ok: true, text: r.message || "Đã gửi thư xác nhận." });
    } catch (err) {
      setState({ busy: false, ok: false, text: err?.message || "Chưa gửi được, vui lòng thử lại." });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2 pt-2" noValidate>
      <label htmlFor="nhan-tin-email" className="block text-sm text-stone-300">Hoặc nhận qua email</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="nhan-tin-email" type="email" inputMode="email" autoComplete="email" required maxLength={254}
          value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ban@vidu.com"
          className="min-h-11 flex-1 rounded-full border border-white/15 bg-black/40 px-4 text-[15px] text-stone-100 placeholder:text-stone-500 focus:border-white/40 focus:outline-none"
        />
        <button type="submit" disabled={state.busy || !email.trim()}
          className="inline-flex min-h-11 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] px-5 text-sm font-medium text-stone-100 transition-colors hover:bg-white/[0.14] disabled:opacity-50">
          {state.busy ? "Đang gửi…" : "Gửi thư xác nhận"}
        </button>
      </div>
      {state.text && (
        <p role="status" className={`text-sm ${state.ok ? "text-emerald-200" : "text-rose-200"}`}>{state.text}</p>
      )}
    </form>
  );
}
