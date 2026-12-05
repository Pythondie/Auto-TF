// Thong tin dung chung cho trang Chinh sach bao mat / Dieu khoan su dung (chi server).
import "server-only";
import { botUsername } from "./telegram";
import { publicPlan } from "./payments";
import { maxMinutes, vipDaily, vipParallel } from "./cloud-phone";

/** Ngay cap nhat noi dung phap ly - doi khi sua van ban (hien tren ca 2 trang). */
export const LEGAL_UPDATED = "28/11/2026";

/** Duong dan cong khai (footer, sitemap, link o trang thanh toan). */
export const LEGAL_LINKS = { privacy: "/chinh-sach-bao-mat", terms: "/dieu-khoan" };

/**
 * Lien he: bot Telegram (TELEGRAM_BOT_USERNAME hoac getMe - cache 1 gio).
 * Toi da 800ms - Telegram cham / chua cau hinh -> null, trang van hien ngay (chi bo link).
 */
export async function legalContact() {
  try {
    const name = await Promise.race([botUsername(), new Promise((r) => setTimeout(() => r(""), 800))]);
    return /^[A-Za-z0-9_]{4,64}$/.test(name || "") ? { telegram: name, url: `https://t.me/${name}` } : null;
  } catch {
    return null;
  }
}

/** Han muc Cloud Phone cua VIP (theo bien moi truong) + gia VIP -> van ban luon khop cau hinh dang chay. */
export function serviceFacts() {
  const plan = publicPlan();
  return { daily: vipDaily(), minutes: maxMinutes(), parallel: vipParallel(), amount: plan.amount, days: plan.days };
}

export const vnd = (n) => `${Number(n || 0).toLocaleString("vi-VN")}đ`;
