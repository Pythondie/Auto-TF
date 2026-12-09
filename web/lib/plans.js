// Gioi han dung chung client + server (KHONG chua secret).
// Website khong con goi tra phi: moi tinh nang mo cho tat ca, gioi han luu cuc bo = gioi han toi da cua kho.
import { TABLES } from "./vault-schema";

/** Gioi han luu tru tren trinh duyet (giong nhau cho moi nguoi). */
export const LOCAL_LIMITS = { media_items: TABLES.media_items.limit, browser_bookmarks: TABLES.browser_bookmarks.limit };
