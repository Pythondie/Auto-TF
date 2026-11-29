"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AUTOMATIONS } from "@/lib/automations";
import { CLIENT_HEADER, CLIENT_HEADER_VALUE, CSRF_HEADER } from "@/lib/site";

// CSRF token chi giu trong bo nho (khong localStorage) - lay tu /api/session
let csrfToken = null;

async function request(path, options) {
  const res = await fetch(path, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      [CLIENT_HEADER]: CLIENT_HEADER_VALUE,
      ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}),
      ...(options.headers || {}),
    },
  });
  let data = {};
  try {
    data = await res.json();
  } catch { /* bo qua */ }
  return { res, data };
}

async function api(path, options = {}) {
  let { res, data } = await request(path, options);
  // Token CSRF het han / chua co -> lay token moi roi thu lai 1 lan
  if (res.status === 403 && String(data.error || "").includes("CSRF") && path !== "/api/session") {
    const fresh = await request("/api/session", {});
    if (fresh.res.ok) csrfToken = fresh.data.csrfToken || null;
    ({ res, data } = await request(path, options));
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  if (path === "/api/session") csrfToken = data.csrfToken || null;
  return data;
}

function timeAgo(iso) {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.round(s / 60)} phút trước`;
  if (s < 86400) return `${Math.round(s / 3600)} giờ trước`;
  return `${Math.round(s / 86400)} ngày trước`;
}

function RunStatus({ run }) {
  if (run === undefined) return <span className="status muted">…</span>;
  if (run === null) return <span className="status muted">Chưa chạy lần nào</span>;
  if (run.error) return <span className="status bad">{run.error}</span>;
  let label = "⏳ Đang chờ";
  let cls = "running";
  if (run.status === "in_progress") label = "🔄 Đang chạy";
  if (run.status === "completed") {
    const map = {
      success: ["✅ Thành công", "good"],
      failure: ["❌ Thất bại", "bad"],
      cancelled: ["⏹️ Đã hủy", "muted"],
      skipped: ["⏭️ Bỏ qua", "muted"],
    };
    [label, cls] = map[run.conclusion] || [`• ${run.conclusion}`, "muted"];
  }
  return (
    <a className={`status ${cls}`} href={run.url} target="_blank" rel="noreferrer">
      {label} · {timeAgo(run.createdAt)}
    </a>
  );
}

function Login({ config, onDone }) {
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const ready = config?.github && config?.telegram;

  async function requestCode() {
    setBusy(true);
    setMsg("");
    try {
      const data = await api("/api/auth/request", { method: "POST" });
      setChallenge(data.challenge);
      setMsg("📨 Đã gửi mã về Telegram admin. Mã hết hạn sau 5 phút.");
    } catch (err) {
      setMsg(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(e) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      await api("/api/auth/verify", { method: "POST", body: JSON.stringify({ challenge, code }) });
      onDone();
    } catch (err) {
      setMsg(`❌ ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <div>
        <strong>🔒 Đăng nhập để chạy automation</strong>
        <p>Mã đăng nhập một lần sẽ được gửi về Telegram của admin.</p>
      </div>
      {!ready ? (
        <p className="status bad">Server chưa cấu hình GH_PAT / TELEGRAM_BOT_TOKEN / ADMIN_CHAT_ID.</p>
      ) : !challenge ? (
        <button className="btn" onClick={requestCode} disabled={busy}>
          {busy ? "Đang gửi…" : "Gửi mã qua Telegram"}
        </button>
      ) : (
        <form onSubmit={verifyCode} className="code-form">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ABCD-EFGH"
            autoFocus
            autoComplete="one-time-code"
            maxLength={12}
          />
          <button className="btn" disabled={busy || code.replace(/[^A-Za-z0-9]/g, "").length < 8}>
            {busy ? "…" : "Xác nhận"}
          </button>
          <button type="button" className="btn ghost" onClick={requestCode} disabled={busy}>
            Gửi lại
          </button>
        </form>
      )}
      {msg && <p className="msg">{msg}</p>}
    </div>
  );
}

export default function Dashboard() {
  const [session, setSession] = useState(null); // {authenticated, config}
  const [runs, setRuns] = useState({});
  const [busy, setBusy] = useState({});
  const [notice, setNotice] = useState({});
  const timer = useRef(null);

  const loadSession = useCallback(async () => {
    try {
      setSession(await api("/api/session"));
    } catch {
      setSession({ authenticated: false, config: {} });
    }
  }, []);

  const loadRuns = useCallback(async () => {
    try {
      const data = await api("/api/workflows");
      setRuns(data.runs || {});
      return data.runs || {};
    } catch (err) {
      if (err.message.includes("đăng nhập")) setSession((s) => ({ ...s, authenticated: false }));
      return {};
    }
  }, []);

  useEffect(() => { loadSession(); }, [loadSession]);

  // Tu lam moi trang thai: 10s/lan khi co workflow dang chay, 60s/lan khi khong
  useEffect(() => {
    if (!session?.authenticated) return undefined;
    let stopped = false;
    async function tick() {
      const latest = await loadRuns();
      if (stopped) return;
      const active = Object.values(latest).some((r) => r && r.status && r.status !== "completed");
      timer.current = setTimeout(tick, active ? 10_000 : 60_000);
    }
    tick();
    return () => {
      stopped = true;
      clearTimeout(timer.current);
    };
  }, [session?.authenticated, loadRuns]);

  async function runNow(a) {
    if (!window.confirm(`Chạy "${a.name}" ngay bây giờ?`)) return;
    setBusy((b) => ({ ...b, [a.id]: true }));
    setNotice((n) => ({ ...n, [a.id]: "" }));
    try {
      await api(`/api/workflows/${a.id}/run`, { method: "POST" });
      setNotice((n) => ({ ...n, [a.id]: "🚀 Đã kích hoạt! Trạng thái sẽ cập nhật sau vài giây." }));
      setTimeout(loadRuns, 4000);
      setTimeout(loadRuns, 12000);
    } catch (err) {
      setNotice((n) => ({ ...n, [a.id]: `❌ ${err.message}` }));
    } finally {
      setBusy((b) => ({ ...b, [a.id]: false }));
    }
  }

  async function logout() {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    setRuns({});
    loadSession();
  }

  const authed = Boolean(session?.authenticated);

  return (
    <section>
      <div className="section-head">
        <h2>Các automation trong repo</h2>
        {authed && (
          <button className="btn ghost small" onClick={logout}>Đăng xuất</button>
        )}
      </div>

      {session && !authed && <Login config={session.config} onDone={loadSession} />}

      <ul className="grid">
        {AUTOMATIONS.map((a) => (
          <li key={a.id} className="card">
            <span className="icon" aria-hidden="true">{a.icon}</span>
            <div className="card-body">
              <h3>{a.name}</h3>
              <p>{a.schedule}</p>
              <code>{a.source}</code>
              {authed && (
                <div className="card-actions">
                  <RunStatus run={runs[a.id]} />
                  <button className="btn" onClick={() => runNow(a)} disabled={busy[a.id]}>
                    {busy[a.id] ? "Đang gửi…" : "▶ Chạy Ngay"}
                  </button>
                  {notice[a.id] && <p className="msg">{notice[a.id]}</p>}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
