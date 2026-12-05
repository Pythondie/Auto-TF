// Thong tin dung chung cho trang Chinh sach bao mat / Dieu khoan su dung (chi server).
import "server-only";
import { peekBotUsername } from "./telegram";
import { publicPlan } from "./payments";
import { maxMinutes, vipDaily, vipParallel } from "./cloud-phone";

/** Ngay cap nhat noi dung phap ly - doi khi sua van ban (hien tren ca 2 trang). */
export const LEGAL_UPDATED = "28/11/2026";

/** Duong dan cong khai (footer, sitemap, link o trang thanh toan). */
export const LEGAL_LINKS = { privacy: "/chinh-sach-bao-mat", terms: "/dieu-khoan" };

/**
 * Lien he: bot Telegram (TELEGRAM_BOT_USERNAME hoac ten da cache tu getMe). Khong cho mang -> trang tra HTML ngay;
 * lan dau instance chua co ten -> chi hien huong dan chung (getMe chay nen, luot sau co link).
 */
export function legalContact() {
  const name = peekBotUsername();
  return /^[A-Za-z0-9_]{4,64}$/.test(name || "") ? { telegram: name, url: `https://t.me/${name}` } : null;
}

/** Han muc Cloud Phone cua VIP (theo bien moi truong) + gia VIP -> van ban luon khop cau hinh dang chay. */
export function serviceFacts() {
  const plan = publicPlan();
  return { daily: vipDaily(), minutes: maxMinutes(), parallel: vipParallel(), amount: plan.amount, days: plan.days };
}

export const vnd = (n) => `${Number(n || 0).toLocaleString("vi-VN")}đ`;
