#!/usr/bin/env bash
# Khao sat nguon du lieu (spec v5 Phase 0.1): goi MOI nguon DUNG 1 lan tu may chu nuoc ngoai (GitHub runner, giong
# Vercel), ghi ma HTTP / content-type / kich thuoc / thoi gian / co bi Cloudflare challenge khong, luu body lam mau
# (docs/data/samples) de parser kiem lai duoc khi nguon doi dinh dang. UA ro rang, KHONG Referer gia, KHONG xoay UA.
set -u
OUT="${1:-probe-out}"
mkdir -p "$OUT"
UA="diejj-bot/1.0 (+https://diejj.vercel.app)"
# ten | phuong thuc | url
SOURCES=(
  "gold-sjc-ashx|GET|https://sjc.com.vn/GoldPrice/Services/PriceService.ashx"
  "gold-sjc-ashx-post|POST|https://sjc.com.vn/GoldPrice/Services/PriceService.ashx"
  "gold-sjc-xml|GET|https://sjc.com.vn/xml/tygiavang.xml"
  "gold-pnj|GET|https://edge-api.pnj.io/ecom-frontend/v1/get-gold-price?zone=00"
  "gold-doji-xml|GET|http://update.giavang.doji.vn/banggia/doji_92411/92411"
  "gold-btmc-nokey|GET|http://api.btmc.vn/api/BTMCAPI/getpricebtmc"
  "gold-xau|GET|https://api.gold-api.com/price/XAU"
  "gold-html-webgia|GET|https://webgia.com/gia-vang/"
  "gold-html-giavangorg|GET|https://giavang.org/"
  "fx-vcb-xml|GET|https://portal.vietcombank.com.vn/Usercontrols/TVPortal.TyGia/pXML.aspx"
  "fx-er-api|GET|https://open.er-api.com/v6/latest/USD"
  "interest-vcb|GET|https://portal.vietcombank.com.vn/UserControls/TVPortal.TyGia/pListLaiSuat.aspx?CusstomType=1&BacrhID=1&InrateType=&isEn=False&numAfter=2"
  "interest-bidv|GET|https://www.bidv.com.vn/ServicesBIDV/InterestDetailServlet"
  "interest-agribank|GET|https://www.agribank.com.vn/vn/lai-suat"
  "interest-vietinbank|GET|https://www.vietinbank.vn/web/home/vn/lai-suat"
  "interest-html-webgia|GET|https://webgia.com/lai-suat/"
  "interest-agribank-tg|GET|https://www.agribank.com.vn/vn/lai-suat-tien-gui"
  "interest-vcb-khcn|GET|https://www.vietcombank.com.vn/vi-VN/KHCN/Cong-cu-tien-ich/KHCN---Lai-suat"
  "interest-vietinbank-khcn|GET|https://www.vietinbank.vn/ca-nhan/cong-cu-tien-ich/lai-suat-khcn"
  "interest-acb|GET|https://acb.com.vn/lai-suat-tien-gui"
  "interest-bidv-https|GET|https://www.bidv.com.vn/ServicesBIDV/InterestDetailServlet"
)
printf "name\tmethod\thttp\tcontent_type\tbytes\tseconds\tcloudflare_challenge\tfinal_url\n" > "$OUT/report.tsv"
for row in "${SOURCES[@]}"; do
  IFS='|' read -r name method url <<< "$row"
  meta=$(curl -sS -L --max-time 15 -X "$method" -A "$UA" -H "Accept: */*" -D "$OUT/$name.headers" -o "$OUT/$name.body" \
    -w '%{http_code}\t%{content_type}\t%{size_download}\t%{time_total}\t%{url_effective}' "$url" 2>"$OUT/$name.err" || true)
  [ -z "$meta" ] && meta="000\t-\t0\t-\t$url"
  cf="no"
  if grep -qiE "cf-chl|challenge-platform|Just a moment|cf_chl_opt|Attention Required" "$OUT/$name.body" 2>/dev/null; then cf="yes"; fi
  IFS=$'\t' read -r code ctype size secs final <<< "$(printf "%b" "$meta")"
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$name" "$method" "$code" "${ctype:--}" "$size" "$secs" "$cf" "$final" >> "$OUT/report.tsv"
  sleep 1
done
# Agribank nap bang lai suat ca nhan bang $('.tab1').load('<duong dan>') -> lay duong dan tu chinh trang roi goi 1 lan.
frag=$(grep -oE "\\$\\(\\s*['\"]\\.tab1['\"]\\s*\\)\\s*\\.load\\(\\s*['\"][^'\"]+" "$OUT/interest-agribank-tg.body" 2>/dev/null | head -1 | sed -E "s/.*load\\(\\s*['\"]//; s/&amp;/\\&/g")
if [ -n "$frag" ]; then
  case "$frag" in http*) furl="$frag" ;; *) furl="https://www.agribank.com.vn$frag" ;; esac
  name="interest-agribank-fragment"
  meta=$(curl -sS -L --max-time 15 -A "$UA" -H "Accept: */*" -D "$OUT/$name.headers" -o "$OUT/$name.body" \
    -w '%{http_code}\t%{content_type}\t%{size_download}\t%{time_total}\t%{url_effective}' "$furl" 2>"$OUT/$name.err" || true)
  IFS=$'\t' read -r code ctype size secs final <<< "$(printf "%b" "$meta")"
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n" "$name" "GET" "$code" "${ctype:--}" "$size" "$secs" "no" "$final" >> "$OUT/report.tsv"
fi
date -u +%Y-%m-%dT%H:%M:%SZ > "$OUT/probed-at.txt"
cat "$OUT/report.tsv"
