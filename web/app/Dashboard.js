"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { CalendarClock, CalendarOff, Command, HeartHandshake, History, LogOut, Play, RefreshCw, SearchX, Square } from "lucide-react";
import { AUTOMATIONS } from "@/lib/automations";
import { isActive, isFailed, isSuccess } from "@/lib/runs";
import { api, apiFresh, forgetEtag } from "./_lib/api";
import { useDesktop } from "./_desktop/DesktopContext";
import LoginPanel from "./_components/LoginPanel";
import { refreshPlan } from "./_lib/plan";
import { forgetCloud } from "./_lib/vault";
import { purgePrivateCache } from "./_lib/pwa";
import OverviewBar from "./_components/OverviewBar";
import RunDrawer from "./_components/RunDrawer";
import Toolbar from "./_components/Toolbar";
import WorkflowCard from "./_components/WorkflowCard";
import AutopilotPanel from "./_components/AutopilotPanel";
import InstaBoxPanel from "./_components/InstaBoxPanel";
import dynamic from "next/dynamic";
import { GlassButton } from "./_components/LiquidButton";
import { popVariants } from "./_components/motion";
import Button from "./_ui/Button";
import { EmptyState, ErrorState } from "./_ui/States";

// Trinh gia lap: tai rieng chi khi phien admin (khach khong tai JS nay)
const SandboxEmulator = dynamic(() => import("./_components/SandboxEmulator"), { ssr: false });
// Quan ly Affiliate (Goc Deal): cung chi tai khi phien admin
const AffiliatePanel = dynamic(() => import("./_components/AffiliatePanel"), { ssr: false });

const POLL_MS = 10_000; // tu lam moi khi co run queued / in_progress
const ARM_TIMEOUT_MS = 3500; // bam lan 1 = "xac nhan", lan 2 = thuc hien
const PENDING_TTL_MS = 90_000; // giu run "lac quan" toi da 90s cho GitHub liet ke run moi
const STALE_MS = 60_000;

const fold = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

export default function Dashboard() {
  const [session, setSession] = useState(null); // {authenticated, config} - null = dang kiem tra (SSR)
  const [runs, setRuns] = useState({});
  const [fetchedAt, setFetchedAt] = useState(null);
  const [loading, setLoading] = useState(false);
  const [runsError, setRunsError] = useState(null); // loi tai trang thai run (hien thong bao + Thu lai)
  const [ui, setUi] = useState({}); // {id: {run, cancel, notice}}
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState(null);
  const [now, setNow] = useState(null); // null tren server -> tranh lech hydrate
  const [states, setStates] = useState({}); // {id: "active" | "disabled_manually" | ...}
  const [rate, setRate] = useState(null); // {success, failure, total, rate}
  // Danh sach workflow: server tu kham pha MOI file trong .github/workflows (khong hardcode).
  // Truoc khi dang nhap / tai xong -> hien danh sach quen thuoc (lib/automations.js) lam khung.
  const [automations, setAutomations] = useState(AUTOMATIONS);
  const [catalog, setCatalog] = useState(null); // { fallback, error }
  const [autopilot, setAutopilot] = useState(null); // { settings, schedules, state } | { error }
  const desktop = useDesktop();

  const pending = useRef({}); // {id: {run, at}} run vua dispatch, GitHub co the chua liet ke
  const cancelling = useRef({}); // {id: runId}
  const armTimers = useRef({});
  const noticeTimers = useRef({});
  const inFlight = useRef(false);
  const lastFetch = useRef(0);

  // Quyen admin do server quyet dinh (cookie HttpOnly sau OTP Telegram); giao dien chi phan anh lai
  const authed = session?.role === "admin" || Boolean(session?.authenticated);

  const patchUi = useCallback((id, patch) => {
    setUi((s) => ({ ...s, [id]: { ...s[id], ...patch } }));
  }, []);

  const notify = useCallback((id, ok, text) => {
    patchUi(id, { notice: { ok, text } });
    clearTimeout(noticeTimers.current[id]);
    noticeTimers.current[id] = setTimeout(() => patchUi(id, { notice: null }), 9000);
  }, [patchUi]);

  // ---------------------------------------------------------------- data
  const loadSession = useCallback(async () => {
    try {
      setSession(await api("/api/session"));
    } catch {
      setSession({ authenticated: false, config: {} });
    }
  }, []);

  const loadRuns = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    try {
      // ETag: du lieu khong doi -> 304 rong (khong tai JSON, khong ve lai the workflow)
      const data = await apiFresh("/api/workflows");
      if (!data) {
        setFetchedAt(new Date().toISOString());
        lastFetch.current = Date.now();
        setRunsError(null);
        return;
      }
      if (Array.isArray(data.automations) && data.automations.length) setAutomations(data.automations);
      setCatalog(data.catalog || null);
      setAutopilot(data.autopilot || null);
      const merged = { ...(data.runs || {}) };
      const t = Date.now();

      // Gop run "lac quan" (vua dispatch) cho toi khi GitHub tra ve run that
      for (const [id, p] of Object.entries(pending.current)) {
        const got = merged[id];
        const caughtUp = got && !got.error
          && ((p.run.id && got.id === p.run.id) || (!p.run.id && Date.parse(got.createdAt) >= p.at - 15_000));
        if (caughtUp || t - p.at > PENDING_TTL_MS) delete pending.current[id];
        else merged[id] = p.run;
      }
      // Danh dau run dang bi huy (GitHub can vai giay de chuyen sang completed)
      for (const [id, runId] of Object.entries(cancelling.current)) {
        const got = merged[id];
        if (got?.id === runId && isActive(got)) merged[id] = { ...got, cancelling: true };
        else delete cancelling.current[id];
      }

      setRuns(merged);
      setStates((prev) => ({ ...prev, ...(data.states || {}) }));
      if (data.stats) setRate(data.stats);
      setFetchedAt(data.fetchedAt || new Date().toISOString());
      lastFetch.current = t;
      setRunsError(null);
    } catch (err) {
      if (err.status === 401) setSession((s) => ({ ...s, authenticated: false }));
      else setRunsError(err);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadSession(); }, [loadSession]);
  // Bao cho cac ung dung tren desktop (trinh duyet proxy, short feed) biet da dang nhap chua
  const { setAuthed } = desktop;
  useEffect(() => { setAuthed(authed); }, [authed, setAuthed]);
  useEffect(() => { if (authed) loadRuns(); }, [authed, loadRuns]);

  // ---------------------------------------------------------------- smart polling
  // Chi poll khi: da dang nhap + co run queued/in_progress + tab DANG HIEN (Page Visibility API).
  // An tab -> huy interval ngay (0 request); hien lai -> lam moi 1 lan roi poll tiep neu can.
  const [tabVisible, setTabVisible] = useState(true);
  const polling = authed && Object.values(runs).some(isActive);

  useEffect(() => {
    const update = () => setTabVisible(!document.hidden);
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (!polling || !tabVisible) return undefined;
    const t = setInterval(loadRuns, POLL_MS);
    return () => clearInterval(t);
  }, [polling, tabVisible, loadRuns]);

  // Lich hen den han trong luc Sanh dang mo (tab hien): lam moi DUNG luc do -> server "tick" va kich hoat ngay,
  // khong phai cho nhip GitHub Actions moi gio. Chi dat 1 timer cho lich gan nhat (trong 1 gio toi).
  const nextDue = useMemo(() => {
    const due = (autopilot?.schedules || []).filter((x) => x.status === "pending").map((x) => x.runAt);
    return due.length ? Math.min(...due) : null;
  }, [autopilot]);
  useEffect(() => {
    if (!authed || !tabVisible || !nextDue) return undefined;
    const wait = nextDue - Date.now() + 65_000; // +65s: qua moc 1 phut / instance cua lazy tick
    if (wait > 60 * 60_000) return undefined;
    const t = setTimeout(() => { forgetEtag("/api/workflows"); loadRuns(); }, Math.max(5_000, wait));
    return () => clearTimeout(t);
  }, [authed, tabVisible, nextDue, loadRuns]);

  // Quay lai tab: lam moi ngay neu dang co run chay hoac du lieu da cu
  const wasVisible = useRef(true);
  useEffect(() => {
    if (authed && tabVisible && !wasVisible.current && (polling || Date.now() - lastFetch.current > STALE_MS)) loadRuns();
    wasVisible.current = tabVisible;
  }, [authed, tabVisible, polling, loadRuns]);

  // Dong ho cho "x phut truoc" / thoi luong run dang chay
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), polling ? 1000 : 30_000);
    return () => clearInterval(t);
  }, [polling]);

  useEffect(() => () => {
    Object.values(armTimers.current).forEach(clearTimeout);
    Object.values(noticeTimers.current).forEach(clearTimeout);
  }, []);

  // ---------------------------------------------------------------- auth
  async function requestCode() {
    return api("/api/auth/request", { method: "POST" }); // { challenge, expiresIn, cooldown }
  }

  async function verifyCode(challenge, code) {
    await api("/api/auth/verify", { method: "POST", body: JSON.stringify({ challenge, code }) });
    await loadSession();
    refreshPlan().catch(() => {}); // quyen admin -> mo khoa trinh phat / Dock ngay
  }

  async function logout(all = false) {
    // all = true: thu hoi MOI phien admin (may khac / cookie bi sao chep) tren server
    await api("/api/auth/logout", { method: "POST", body: JSON.stringify({ all }) }).catch(() => {});
    forgetCloud(); // xoa ban sao Turso tren may, quay ve che do khach
    purgePrivateCache(); // trang HTML luu offline co the chua du lieu admin
    refreshPlan().catch(() => {});
    setRuns({});
    setStates({});
    setRate(null);
    setFetchedAt(null);
    setAutopilot(null);
    forgetEtag("/api/workflows");
    setUi({});
    pending.current = {};
    cancelling.current = {};
    loadSession();
  }

  // ---------------------------------------------------------------- actions
  const disarm = useCallback((id, kind) => {
    clearTimeout(armTimers.current[`${id}:${kind}`]);
    setUi((s) => (s[id]?.[kind] === "armed" ? { ...s, [id]: { ...s[id], [kind]: "idle" } } : s));
  }, []);

  /** true neu vua "len co" (lan bam 1), false neu da xac nhan (lan bam 2). */
  function arm(id, kind) {
    if (ui[id]?.[kind] === "armed") {
      disarm(id, kind);
      return false;
    }
    patchUi(id, { [kind]: "armed" });
    clearTimeout(armTimers.current[`${id}:${kind}`]);
    armTimers.current[`${id}:${kind}`] = setTimeout(() => disarm(id, kind), ARM_TIMEOUT_MS);
    return true;
  }

  async function runNow(a, confirmed = false) {
    if (ui[a.id]?.run === "sending" || isActive(runs[a.id])) return;
    if (states[a.id] && states[a.id] !== "active") {
      notify(a.id, false, "Workflow đang bị tắt trên GitHub – bật lại “Lịch tự động” để chạy.");
      return;
    }
    if (!confirmed && arm(a.id, "run")) return;
    disarm(a.id, "run");

    patchUi(a.id, { run: "sending", notice: null });
    try {
      const data = await api(`/api/workflows/${a.id}/run`, { method: "POST" });
      const at = Date.now();
      const optimistic = {
        ...(data.run || {}),
        status: "queued",
        conclusion: null,
        event: "workflow_dispatch",
        createdAt: new Date(at).toISOString(),
        startedAt: null,
      };
      pending.current[a.id] = { run: optimistic, at };
      setRuns((r) => ({ ...r, [a.id]: optimistic }));
      notify(a.id, true, data.run?.id
        ? "Đã gửi lệnh · run đang xếp hàng trên GitHub Actions"
        : "Đã gửi lệnh · trạng thái cập nhật sau vài giây");
      forgetEtag("/api/workflows");
      setTimeout(loadRuns, 3000);
    } catch (err) {
      notify(a.id, false, err.message);
    } finally {
      patchUi(a.id, { run: "idle" });
    }
  }

  async function cancelRun(a, run, confirmed = false) {
    if (!run?.id || ui[a.id]?.cancel === "sending") return;
    if (!confirmed && arm(a.id, "cancel")) return;
    disarm(a.id, "cancel");

    patchUi(a.id, { cancel: "sending", notice: null });
    try {
      await api(`/api/workflows/${a.id}/cancel`, { method: "POST", body: JSON.stringify({ runId: run.id }) });
      cancelling.current[a.id] = run.id;
      delete pending.current[a.id];
      setRuns((r) => ({ ...r, [a.id]: { ...run, cancelling: true } }));
      notify(a.id, true, "Đã gửi yêu cầu hủy · GitHub sẽ dừng run trong giây lát");
      setTimeout(loadRuns, 2500);
    } catch (err) {
      notify(a.id, false, err.message);
      if (err.status === 409 || err.status === 404) loadRuns();
    } finally {
      patchUi(a.id, { cancel: "idle" });
    }
  }

  /** Bat / tat lich tu dong. Tat can xac nhan (bam 2 lan) vi GitHub chan ca chay tay. */
  async function toggleSchedule(a, enabled, confirmed = false) {
    if (a.trigger !== "cron" || ui[a.id]?.toggle === "sending") return;
    if (!enabled && !confirmed && arm(a.id, "toggle")) return;
    disarm(a.id, "toggle");

    const prev = states[a.id];
    patchUi(a.id, { toggle: "sending", notice: null });
    setStates((st) => ({ ...st, [a.id]: enabled ? "active" : "disabled_manually" })); // lac quan
    try {
      const data = await api(`/api/workflows/${a.id}/toggle`, { method: "POST", body: JSON.stringify({ enabled }) });
      setStates((st) => ({ ...st, [a.id]: data.state }));
      notify(a.id, true, enabled ? "Đã bật lại lịch tự động" : "Đã tắt lịch tự động · workflow tạm vô hiệu hóa");
    } catch (err) {
      setStates((st) => ({ ...st, [a.id]: prev }));
      notify(a.id, false, err.message);
    } finally {
      patchUi(a.id, { toggle: "idle" });
    }
  }

  // ---------------------------------------------------------------- command palette
  // Ham hanh dong doi moi lan render -> giu trong ref; danh sach lenh chi tao lai khi du lieu doi
  const actions = useRef({});
  actions.current = { runNow, cancelRun, toggleSchedule, loadRuns, logout, setOpenId, setFilter };
  const { registerCommands } = desktop;

  const commands = useMemo(() => {
    const list = [];
    for (const a of automations) {
      const run = runs[a.id];
      const active = isActive(run);
      const disabled = states[a.id] && states[a.id] !== "active";
      const kw = `${a.source} ${a.file} workflow`;
      if (authed) {
        list.push({
          id: `run:${a.id}`, group: "Workflow", icon: Play, tone: "text-rose-300", confirm: true,
          title: `Chạy ngay · ${a.name}`, keywords: `chay run dispatch ${kw}`,
          subtitle: active ? "Đang có run hoạt động" : disabled ? "Workflow đang bị tắt" : a.file,
          disabled: active || disabled,
          run: () => actions.current.runNow(a, true),
        });
        if (active && run?.id && !run.cancelling) {
          list.push({
            id: `cancel:${a.id}`, group: "Workflow", icon: Square, tone: "text-blood-500", confirm: true,
            title: `Hủy run · ${a.name}`, subtitle: `Run #${run.number ?? run.id}`, keywords: `huy cancel stop ${kw}`,
            run: () => actions.current.cancelRun(a, run, true),
          });
        }
        if (a.trigger === "cron" && states[a.id]) {
          list.push({
            id: `toggle:${a.id}`, group: "Workflow",
            icon: disabled ? CalendarClock : CalendarOff, tone: disabled ? "text-emerald-400" : "text-accent-300",
            confirm: !disabled,
            title: `${disabled ? "Bật" : "Tắt"} lịch tự động · ${a.name}`,
            subtitle: disabled ? "Kích hoạt lại workflow" : "Chặn cả lịch lẫn chạy tay",
            keywords: `lich schedule cron bat tat enable disable ${kw}`,
            run: () => actions.current.toggleSchedule(a, Boolean(disabled), true),
          });
        }
      }
      list.push({
        id: `open:${a.id}`, group: "Workflow", icon: History, title: `Lịch sử run · ${a.name}`,
        subtitle: "5 lần chạy gần nhất", keywords: `lich su history drawer chi tiet ${kw}`,
        run: () => actions.current.setOpenId(a.id),
      });
    }
    if (authed) {
      list.push(
        { id: "refresh", group: "Bảng điều khiển", icon: RefreshCw, title: "Làm mới trạng thái", keywords: "refresh lam moi reload", run: () => actions.current.loadRuns() },
        { id: "failed", group: "Bảng điều khiển", icon: SearchX, title: "Lọc workflow thất bại", keywords: "loc filter that bai failed", run: () => actions.current.setFilter("failed") },
        { id: "logout", group: "Bảng điều khiển", icon: LogOut, title: "Đăng xuất", keywords: "dang xuat logout", run: () => actions.current.logout() },
        {
          id: "logout-all", group: "Bảng điều khiển", icon: LogOut, title: "Đăng xuất mọi thiết bị",
          subtitle: "Thu hồi mọi phiên admin – dùng khi nghi lộ cookie / quên đăng xuất máy lạ",
          keywords: "dang xuat moi thiet bi logout all sessions revoke thu hoi", run: () => actions.current.logout(true),
        },
      );
    }
    return list;
  }, [authed, automations, runs, states]);

  useEffect(() => { registerCommands("dashboard", commands); }, [commands, registerCommands]);

  // ---------------------------------------------------------------- derived
  const stats = useMemo(() => {
    const list = automations.map((a) => runs[a.id]);
    return {
      success: list.filter(isSuccess).length,
      failure: list.filter(isFailed).length,
      active: list.filter(isActive).length,
    };
  }, [automations, runs]);

  const counts = { all: automations.length, active: stats.active, failed: stats.failure };

  const visible = useMemo(() => {
    const q = fold(query.trim());
    return automations.filter((a) => {
      if (filter === "active" && !isActive(runs[a.id])) return false;
      if (filter === "failed" && !isFailed(runs[a.id])) return false;
      return !q || fold(`${a.name} ${a.source} ${a.file}`).includes(q);
    });
  }, [automations, filter, query, runs]);

  const closeDrawer = useCallback(() => setOpenId(null), []);
  const openAutomation = automations.find((a) => a.id === openId) || null;
  const openRun = openAutomation ? runs[openAutomation.id] : undefined;
  const drawerKey = openRun
    ? `${openRun.id}|${openRun.status}|${openRun.conclusion}|${isActive(openRun) ? fetchedAt : ""}`
    : "";

  return (
    <MotionConfig reducedMotion="user">
      <section aria-labelledby="automations-title" className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-violet-300/60">GitHub Actions</p>
            <h2 id="automations-title" className="mt-1 font-display text-3xl font-medium tracking-[-0.01em] text-stone-100 @2xl:text-4xl">
              Automation Control
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <a href="/quyen-gop" aria-label="Quyên góp"
              className="inline-flex min-w-11 shrink-0 items-center justify-center gap-2 rounded-control border border-accent-400/35 bg-accent-400/[0.08] px-3 py-2 text-sm font-medium text-accent-200 backdrop-blur-md transition hover:border-accent-400/60 hover:shadow-[0_0_24px_-8px_color-mix(in_srgb,var(--color-accent-400)_80%,transparent)] sm:px-4">
              <HeartHandshake className="size-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">Quyên góp</span>
            </a>
            <GlassButton icon={Command} onClick={desktop.openPalette} aria-keyshortcuts="Control+K" className="px-3 sm:px-4">
              <span className="sr-only sm:not-sr-only">Tìm nhanh</span>
              <span className="sr-only"> – bảng lệnh</span>
              <kbd aria-hidden="true" className="hidden rounded border border-white/10 bg-white/[0.05] px-1 font-mono text-xs text-stone-400 md:inline">Ctrl K</kbd>
            </GlassButton>
            <AnimatePresence>
              {authed && (
                <motion.div key="logout" variants={popVariants} initial="hidden" animate="show" exit="exit">
                  <GlassButton icon={LogOut} onClick={() => logout()}>Đăng xuất</GlassButton>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {session && !authed && (
            <LoginPanel key="login" config={session.config} requestCode={requestCode} verifyCode={verifyCode} />
          )}
        </AnimatePresence>

        <OverviewBar
          total={automations.length}
          stats={authed && fetchedAt ? stats : null}
          rate={rate}
          fetchedAt={fetchedAt}
          loading={loading}
          polling={polling && tabVisible}
          authed={authed}
          onRefresh={loadRuns}
        />

        {authed && fetchedAt && (
          <AutopilotPanel
            automations={automations}
            runs={runs}
            states={states}
            autopilot={autopilot}
            catalog={catalog}
            onChange={setAutopilot}
            onBatchDone={() => { forgetEtag("/api/workflows"); setTimeout(loadRuns, 3000); }}
          />
        )}

        {/* InstaBox: chi phien admin (OTP Telegram). Khach / thanh vien khong thay, API cung tra 401 */}
        {session?.role === "admin" && <InstaBoxPanel />}
        {/* Trinh gia lap (desktop tu snapshot InstaBox): chi admin; API /api/admin/sandbox/* cung tra 401 voi khach */}
        {session?.role === "admin" && <SandboxEmulator />}
        {/* Goc Deal / Shopee Affiliate: chi admin; /api/admin/affiliate tra 401 voi khach */}
        {session?.role === "admin" && <AffiliatePanel />}

        <Toolbar filter={filter} onFilter={setFilter} counts={counts} query={query} onQuery={setQuery} />

        {authed && runsError && (
          <ErrorState
            compact
            className="mb-4 rounded-panel border border-blood-500/25 bg-blood-500/[0.05]"
            title="Không đọc được trạng thái từ GitHub"
            description="Danh sách workflow vẫn dùng được; trạng thái run sẽ cập nhật khi kết nối lại."
            error={runsError}
            busy={loading}
            onRetry={loadRuns}
          />
        )}

        {visible.length > 0 ? (
          // Container query: so cot theo be rong CUA SO (khong theo man hinh)
          <ul className="grid grid-cols-1 gap-5 @3xl:grid-cols-2 @3xl:gap-6">
            {visible.map((a, i) => (
              <WorkflowCard
                key={a.id}
                automation={a}
                index={i}
                session={session}
                run={runs[a.id]}
                state={states[a.id]}
                ui={ui[a.id]}
                now={now}
                onOpen={setOpenId}
                onRun={runNow}
                onCancel={cancelRun}
                onDisarm={disarm}
                onToggle={toggleSchedule}
              />
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={SearchX}
            className="rounded-panel border border-dashed border-white/[0.08]"
            title={filter === "active" ? "Đêm nay chưa có nghi lễ nào đang chạy" : filter === "failed" ? "Không một ngọn nến nào tắt" : "Không có workflow nào khớp"}
            description={!authed && filter !== "all"
              ? "Đăng nhập để lọc theo trạng thái chạy."
              : filter === "active"
                ? "Hiện không có run nào đang chạy."
                : filter === "failed"
                  ? "Không có workflow nào thất bại ở lần chạy gần nhất."
                  : "Thử từ khóa khác."}
            action={<Button size="sm" onClick={() => { setFilter("all"); setQuery(""); }}>Xem tất cả workflow</Button>}
          />
        )}
      </section>

      <AnimatePresence>
        {openAutomation && (
          <RunDrawer
            key={openAutomation.id}
            automation={openAutomation}
            session={session}
            latestRun={openRun}
            ui={ui[openAutomation.id]}
            now={now}
            refreshKey={drawerKey}
            onClose={closeDrawer}
            onRun={runNow}
            onCancel={cancelRun}
            onDisarm={disarm}
          />
        )}
      </AnimatePresence>
    </MotionConfig>
  );
}
