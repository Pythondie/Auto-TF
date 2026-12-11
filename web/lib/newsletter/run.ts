// Vong gui ban tin hang ngay (spec v5 Phase 4.1) - module thuan, nhan DB + ham gui tu ngoai (cron / nghiem thu / test).
//   - Chi nguoi 'active' chua nhan ban tin hom nay (last_sent_day <> ngay VN).
//   - Moi nguoi: GIU CHO "da gui hom nay" (UPDATE co dieu kien) roi moi gui -> toi da 1 tin / ngay / nguoi ke ca khi
//     2 lan cron chay chong nhau; gui loi thi hom nay KHONG thu lai (thieu 1 tin con hon gui trung).
//   - Batch 25 / lan, nghi 1 giay giua 2 batch (Telegram gioi han ~30 tin / giay).
//   - Nguoi nhan chan bot / email bi tra ve vinh vien -> 'unsubscribed' (khong gui tiep).
import type { SqlExecutor } from "@/lib/data/snapshot";
import { claimToday, countActive, listDue, unsubscribe, type Channel, type Subscriber } from "./subscriber";

export type SendOutcome = "ok" | "gone" | "error";
export type Sender = (sub: Subscriber) => Promise<SendOutcome>;

export interface PushOptions {
  exec: SqlExecutor;
  day: string; // YYYY-MM-DD gio VN
  now?: number;
  senders: Partial<Record<Channel, Sender>>;
  /** Tran so tin / kenh / lan chay (vd email free tier ~100 / ngay). */
  caps?: Partial<Record<Channel, number>>;
  batchSize?: number;
  delayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface PushResult {
  day: string;
  active: number;
  due: number;
  sent: number;
  failed: number;
  gone: number;
  skipped: number; // kenh chua cau hinh / vuot tran / da duoc lan chay khac gui
  alreadySent: boolean; // true = moi nguoi active da nhan hom nay -> "skip: already sent"
  log: string[];
}

export const BATCH_SIZE = 25;
export const BATCH_DELAY_MS = 1000;

export async function runPush(o: PushOptions): Promise<PushResult> {
  const now = o.now ?? Date.now();
  const batchSize = o.batchSize ?? BATCH_SIZE;
  const delayMs = o.delayMs ?? BATCH_DELAY_MS;
  const sleep = o.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const due = await listDue(o.exec, o.day);
  const r: PushResult = { day: o.day, active: 0, due: due.length, sent: 0, failed: 0, gone: 0, skipped: 0, alreadySent: false, log: [] };

  if (!due.length) {
    const c = await countActive(o.exec, o.day);
    r.active = c.active;
    r.alreadySent = c.active > 0 && c.sentToday >= c.active;
    r.log.push(r.alreadySent ? `skip: already sent (${c.sentToday}/${c.active} người đã nhận ngày ${o.day})` : "skip: chưa có người đăng ký active");
    return r;
  }

  const used: Partial<Record<Channel, number>> = {};
  for (let i = 0; i < due.length; i += batchSize) {
    if (i > 0) await sleep(delayMs);
    const batch = due.slice(i, i + batchSize);
    await Promise.all(
      batch.map(async (sub) => {
        const send = o.senders[sub.channel];
        const cap = o.caps?.[sub.channel];
        if (!send || (cap !== undefined && (used[sub.channel] ?? 0) >= cap)) {
          r.skipped++;
          return;
        }
        used[sub.channel] = (used[sub.channel] ?? 0) + 1;
        if (!(await claimToday(o.exec, sub.id, o.day, now))) {
          r.skipped++;
          return;
        }
        let out: SendOutcome;
        try {
          out = await send(sub);
        } catch {
          out = "error";
        }
        if (out === "ok") r.sent++;
        else if (out === "gone") {
          r.gone++;
          await unsubscribe(o.exec, { channel: sub.channel, externalId: sub.externalId });
        } else r.failed++;
      }),
    );
  }
  r.active = (await countActive(o.exec, o.day)).active;
  r.log.push(`sent ${r.sent} · failed ${r.failed} · gone ${r.gone} · skipped ${r.skipped} / due ${r.due}`);
  return r;
}
