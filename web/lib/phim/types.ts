// Kieu du lieu chung cua module Phim (shape chuan, khong phu thuoc nguon).
// Nguon that chi duoc biet o lib/phim/normalize.ts.

// MAINTENANCE: chua cau hinh nguon (ENV trong / sai) -> 503 + giao dien "Nguon dang bao tri".
export type PhimErrorCode = "UPSTREAM_TIMEOUT" | "NOT_FOUND" | "UPSTREAM_ERROR" | "MAINTENANCE";

export interface PhimListItem {
  slug: string;
  title: string;
  originalTitle: string;
  poster: string;
  year: number | null;
  quality: string;
  lang: string;
  episodeCount: number | null;
}

export interface PhimPagination {
  page: number;
  totalPages: number;
  totalItems: number;
}

export interface PhimList {
  items: PhimListItem[];
  pagination: PhimPagination;
}

export interface PhimEpisode {
  /** Ma bam on dinh cua embedUrl (dung cho health-check, khong lo URL nguon metadata). */
  id: string;
  name: string;
  embedUrl: string;
}

export interface PhimServer {
  name: string;
  episodes: PhimEpisode[];
}

export interface PhimDetail {
  slug: string;
  title: string;
  originalTitle: string;
  poster: string;
  backdrop: string;
  description: string;
  year: number | null;
  duration: string;
  quality: string;
  cast: string[];
  director: string;
  genres: string[];
  countries: string[];
  /** Tap cua server dau tien (giu dung shape yeu cau); day du theo server o `servers`. */
  episodes: PhimEpisode[];
  servers: PhimServer[];
}

export interface PhimListParams {
  page: number;
  cat: string;
  country: string;
  year: number | null;
  q: string;
}

export interface FilterOption {
  value: string;
  label: string;
}

export interface PhimFilters {
  categories: FilterOption[];
  countries: FilterOption[];
  years: FilterOption[];
}

export type HealthState = "ok" | "dead";
export type HealthMap = Record<string, HealthState>;

export interface PhimApiError {
  error: PhimErrorCode | "BAD_REQUEST";
  message: string;
}
