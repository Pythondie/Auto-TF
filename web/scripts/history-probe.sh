#!/usr/bin/env bash
# Khao sat nguon LICH SU cong khai (spec v5 Phase 2.5 - backfill chi khi nguon co endpoint lich su).
# Goi tu may chu nuoc ngoai (GitHub runner): moi endpoint x vai moc ngay, 1 request / moc, nghi 1s giua cac lan.
# UA ro rang, KHONG Referer gia, KHONG xoay UA. Body luu nguyen van lam mau cho parser / bang chung.
set -u
OUT="${1:-history-out}"
mkdir -p "$OUT"
UA="diejj-bot/1.0 (+https://diejj.vercel.app)"
printf "name\thttp\tcontent_type\tbytes\tseconds\tcloudflare_challenge\turl\n" > "$OUT/report.tsv"
probe() { # $1=ten $2=url
  local name="$1" url="$2" meta code ctype size secs cf
  meta=$(curl -sS -L --max-time 20 -A "$UA" -H "Accept: application/json, */*" -D "$OUT/$name.headers" -o "$OUT/$name.body" \
    -w '%{http_code}\t%{content_type}\t%{size_download}\t%{time_total}' "$url" 2>"$OUT/$name.err" || true)
  [ -z "$meta" ] && meta="000\t-\t0\t-"
  cf=no; grep -qiE "cf-chl|challenge-platform|Just a moment|cf_chl_opt|Attention Required" "$OUT/$name.body" 2>/dev/null && cf=yes
  IFS=$'\t' read -r code ctype size secs <<< "$(printf "%b" "$meta")"
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$name" "$code" "${ctype:--}" "$size" "$secs" "$cf" "$url" >> "$OUT/report.tsv"
  sleep 1
}
for ago in 1 30 180 365 730; do
  d=$(TZ=Asia/Ho_Chi_Minh date -d "-$ago day" +%Y-%m-%d); c=${d//-/}
  probe "vcb-exchangerates-$ago" "https://www.vietcombank.com.vn/api/exchangerates?date=$d"
  probe "pnj-history-edge-$ago" "https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price-history?date=$c"
  probe "pnj-history-edgecf-$ago" "https://edge-cf-api.pnj.io/ecom-frontend/v1/get-gold-price-history?date=$c"
done
date -u +%Y-%m-%dT%H:%M:%SZ > "$OUT/probed-at.txt"
cat "$OUT/report.tsv"
