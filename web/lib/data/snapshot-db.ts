// Ket noi kho lich su (Turso) cho server: dung chung client libSQL cua lib/db.js (HTTP thuan, khong native binding).
// Chua cau hinh TURSO_DATABASE_URL / TURSO_AUTH_TOKEN -> null (cron tra 503, API lich su tra 503, last-good bo qua DB).
import "server-only";
import { db, dbConfigured } from "@/lib/db";
import type { SqlExecutor } from "./snapshot";

export function snapshotDb(): SqlExecutor | null {
  return dbConfigured() ? (db() as SqlExecutor) : null;
}
