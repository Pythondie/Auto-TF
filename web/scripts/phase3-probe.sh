#!/usr/bin/env bash
# Khao sat nguon cho Phase 3 (spec v5 3.2 "chi ngan hang / dia phuong co du lieu that"): goi tu may chu nuoc ngoai
# (GitHub runner), 1 request / URL, nghi 1s. UA ro rang, KHONG Referer gia, KHONG vuot chan bot.
#   - PNJ get-gold-price theo zone 00..30: zone nao ton tai, gia co khac nhau giua khu vuc khong
#   - Ty gia cac ngan hang lon: endpoint JSON / HTML render san (bang co so) hay chi khung JS
#   - Lai suat BIDV / Techcombank
set -u
OUT="${1:-phase3-out}"
mkdir -p "$OUT"
UA="diejj-bot/1.0 (+https://diejj.vercel.app)"
printf "name\thttp\tcontent_type\tbytes\tseconds\tcloudflare_challenge\turl\n" > "$OUT/report.tsv"
probe() { # $1=ten $2=url [$3=method] [$4=body json]
  local name="$1" url="$2" method="${3:-GET}" body="${4:-}" meta code ctype size secs cf
  local args=(-sS -L --max-time 20 -A "$UA" -H "Accept: application/json, text/html;q=0.9, */*;q=0.8" -D "$OUT/$name.headers" -o "$OUT/$name.body"
    -w '%{http_code}\t%{content_type}\t%{size_download}\t%{time_total}' -X "$method")
  [ -n "$body" ] && args+=(-H "Content-Type: application/json" --data "$body")
  meta=$(curl "${args[@]}" "$url" 2>"$OUT/$name.err" || true)
  [ -z "$meta" ] && meta="000\t-\t0\t-"
  cf=no; grep -qiE "cf-chl|challenge-platform|Just a moment|cf_chl_opt|Attention Required" "$OUT/$name.body" 2>/dev/null && cf=yes
  IFS=$'\t' read -r code ctype size secs <<< "$(printf "%b" "$meta")"
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$name" "$code" "${ctype:--}" "$size" "$secs" "$cf" "$url" >> "$OUT/report.tsv"
  sleep 1
}
for z in $(seq -w 0 30); do probe "pnj-zone-$z" "https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=$z"; done
today_dmy=$(TZ=Asia/Ho_Chi_Minh date +%d/%m/%Y); today_iso=$(TZ=Asia/Ho_Chi_Minh date +%Y-%m-%d)
probe fx-bidv-get "https://www.bidv.com.vn/ServicesBIDV/ExchangeDetailServlet"
probe fx-bidv-post "https://bidv.com.vn/ServicesBIDV/ExchangeDetailServlet" POST "{\"data\":\"$today_dmy\"}"
probe fx-tcb "https://techcombank.com/content/techcombank/web/vn/vi/cong-cu-tien-ich/ty-gia/_jcr_content.exchange-rates.integration.json"
probe fx-tcb-date "https://techcombank.com/content/techcombank/web/vn/en/cong-cu-tien-ich/ty-gia/_jcr_content.exchange-rates.$today_iso.integration.json"
probe fx-vietinbank "https://www.vietinbank.vn/ca-nhan/ty-gia-khcn"
probe fx-agribank "https://www.agribank.com.vn/vn/ty-gia"
probe fx-mbbank "https://www.mbbank.com.vn/ExchangeRate"
probe fx-acb "https://acb.com.vn/ty-gia-hoi-doai"
probe fx-sacombank "https://www.sacombank.com.vn/cong-cu/ty-gia.html"
probe fx-eximbank "https://eximbank.com.vn/bang-ty-gia"
probe fx-vcb-api "https://www.vietcombank.com.vn/api/exchangerates?date=$today_iso"
probe interest-bidv-get "https://www.bidv.com.vn/ServicesBIDV/InterestDetailServlet"
probe interest-bidv-page "https://www.bidv.com.vn/vn/tra-cuu-lai-suat"
probe interest-tcb "https://techcombank.com/cong-cu-tien-ich/bieu-phi-lai-suat"
date -u +%Y-%m-%dT%H:%M:%SZ > "$OUT/probed-at.txt"
cat "$OUT/report.tsv"
