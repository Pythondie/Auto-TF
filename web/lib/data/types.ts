// Kieu chung cua tang du lieu v5 (dung duoc ca client: chi co kieu + lop loi, khong import server).

export type Resource = "gold" | "fx" | "interest" | "fxbank";
export type DataSource = "live" | "cache" | "last-good";

/** Hop dong API noi bo (spec v5 1.2 / 1.4). */
export interface DataResult<T> {
  data: T;
  fetchedAt: string; // ISO - thoi diem lay tu nguon (khong phai thoi diem phuc vu)
  source: DataSource;
  stale: boolean; // true = dang dung ban du phong (last-good), UI phai hien banner gio cu
}

export interface GoldItem {
  id: string; // vd "pnj:SJC", "sjc:Vàng SJC 1L", "world:XAU"
  brand: string; // "PNJ" | "SJC" | "Thế giới"
  name: string;
  buy: number; // > 0, don vi theo `unit`
  sell: number;
  unit: "VND/lượng" | "USD/oz";
  updatedAt: string; // ISO - gio nguon cong bo (neu nguon co), khong thi = gio lay
}

export interface FxItem {
  code: string; // ISO 4217
  name: string;
  buy: number | null; // mua tien mat (VND / 1 don vi); null = ngan hang khong mua tien mat
  transfer: number | null; // mua chuyen khoan
  sell: number | null;
  mid: number | null; // ty gia trung binh thi truong (open.er-api)
  source: string; // "Vietcombank" | "open.er-api"
  updatedAt: string;
}

/** Ngan hang co ty gia rieng (ngoai Vietcombank o resource fx) - lib/data/adapters/fxbank.ts. */
export type FxBankId = "bidv" | "techcombank" | "vietinbank";

export interface FxBankItem {
  bank: FxBankId;
  bankName: string; // "BIDV" | "Techcombank" | "VietinBank"
  code: string; // ISO 4217
  buyCash: number | null; // mua tien mat (VND / 1 don vi); null = ngan hang khong mua tien mat ma nay
  buyTransfer: number | null; // mua chuyen khoan
  sell: number | null; // ban ra
  updatedAt: string;
}

export interface InterestItem {
  bank: string; // slug: "vietinbank" | "agribank"
  bankName: string;
  term: string; // nhan ky han dung nhu nguon ghi
  termMonths: number; // so thang ngan nhat dong nay ap dung (0 = khong ky han)
  rate: number; // %/nam, > 0
  currency: "VND";
  channel: string; // "Tại quầy"
  updatedAt: string;
}

export interface ResourceData {
  gold: GoldItem[];
  fx: FxItem[];
  interest: InterestItem[];
  fxbank: FxBankItem[];
}

/** Ket qua 1 lan lay tu nguon / ban luu last-good (file data/last-good/<resource>.json co cung shape). */
export interface Snapshot<T> {
  data: T;
  fetchedAt: string;
  sources: string[]; // nguon da dong gop du lieu (vd ["PNJ", "gold-api.com"])
}

export type SourceErrorKind = "network" | "timeout" | "http" | "parse" | "empty" | "circuit-open";

/** Loi nguon da phan loai (khong mang stack ra client). */
export class SourceError extends Error {
  readonly kind: SourceErrorKind;
  readonly status: number | undefined;
  constructor(kind: SourceErrorKind, message: string, status?: number) {
    super(message);
    this.name = "SourceError";
    this.kind = kind;
    this.status = status;
  }
}
