#!/usr/bin/env bash
# Kiem tra HTTP THAT tren 1 ban build dang chay (next start) hoac production.
#   bash scripts/http-check.sh http://localhost:3000 [CRON_SECRET]
# Moi muc: ma trang thai mong doi + header bao mat (CSP nonce day du) + script co nonce.
# Thoat 1 neu co bat ky muc nao sai (dung trong CI). Bang ket qua ghi them vao $GITHUB_STEP_SUMMARY neu co.
set -uo pipefail

BASE="${1:-http://localhost:3000}"; BASE="${BASE%/}"
CRON="${2:-}"
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
pass=0; fail=0; rows=()

# IP gia ngau nhien moi request (chi co tac dung khi chay cuc bo - tranh rate limit 60 req/phut/IP cua middleware)
ip() { echo "10.$((RANDOM % 250)).$((RANDOM % 250)).$((RANDOM % 250))"; }

# curl co thu lai: 429 -> cho Retry-After (toi da 30 giay) roi goi lai 1 lan;
# 000 (khong co phan hoi: timeout / dut ket noi, vd cold start ngay sau deploy) -> cho 5 giay, goi lai 1 lan.
# `-w '%{http_code}'` da in 000 khi loi -> KHONG noi them "|| echo 000" (truoc day ra "000000").
fetch() { # $@ = tham so curl; in ra ma HTTP
  local code wait rc
  code=$(curl -s -D "$TMP/rl" "$@"); rc=$?
  if [ -z "$code" ] || [ "$code" = 000 ]; then
    echo "… không có phản hồi (curl exit $rc), thử lại sau 5s" >&2; sleep 5
    code=$(curl -s -D "$TMP/rl" "$@"); rc=$?
    [ -z "$code" ] && code=000
    [ "$code" = 000 ] && code="000 (curl exit $rc)"
  fi
  if [ "$code" = 429 ]; then
    wait=$(grep -i '^retry-after:' "$TMP/rl" | tr -dc '0-9'); wait=${wait:-10}; [ "$wait" -gt 30 ] && wait=30
    echo "… 429, chờ ${wait}s" >&2; sleep "$wait"
    code=$(curl -s "$@"); [ -z "$code" ] && code=000
  fi
  echo "$code"
}

record() { # $1=ok(0/1) $2=ten $3=chi tiet
  if [ "$1" = 0 ]; then pass=$((pass + 1)); rows+=("| ✅ | $2 | $3 |"); echo "PASS  $2 — $3"
  else fail=$((fail + 1)); rows+=("| ❌ | $2 | $3 |"); echo "FAIL  $2 — $3"
    # CI: annotation hien tren trang run / API check-runs (log job khong doc duoc qua API)
    [ -n "${GITHUB_ACTIONS:-}" ] && echo "::error title=http-check::$2 — $3"; fi
}

# GET trang -> kiem ma trang thai (+ voi HTML 200: CSP day du, moi <script> co nonce khop CSP)
page() { # $1=path $2=ma mong doi
  local path="$1" want="$2" code csp nonce bad
  code=$(fetch -o "$TMP/body" -D "$TMP/head" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" --max-time 30 "$BASE$path")
  if [ "$code" != "$want" ]; then record 1 "GET $path" "HTTP $code (mong đợi $want)"; return; fi
  csp=$(grep -i '^content-security-policy:' "$TMP/head" | head -1 | cut -d' ' -f2- | tr -d '\r')
  if [ -z "$csp" ]; then record 1 "GET $path" "HTTP $code nhưng THIẾU header Content-Security-Policy"; return; fi
  local missing=()
  for d in "default-src 'self'" "script-src 'self' 'nonce-" "'strict-dynamic'" "style-src 'self' 'nonce-" "object-src 'none'" "base-uri 'none'" "form-action 'self'" "frame-ancestors 'none'"; do
    [[ "$csp" == *"$d"* ]] || missing+=("$d")
  done
  if [ ${#missing[@]} -gt 0 ]; then record 1 "GET $path" "CSP thiếu: ${missing[*]}"; return; fi
  nonce=$(sed -n "s/.*'nonce-\([^']*\)'.*/\1/p" <<< "$csp" | head -1)
  # Moi the <script> phai mang dung nonce cua CSP (ke ca application/ld+json)
  bad=$(grep -o '<script[^>]*>' "$TMP/body" | grep -vF "nonce=\"$nonce\"" | head -3)
  if [ -n "$bad" ]; then record 1 "GET $path" "script thiếu nonce: $(head -c 120 <<< "$bad")"; return; fi
  local extra=""
  for h in x-content-type-options referrer-policy strict-transport-security; do
    grep -qi "^$h:" "$TMP/head" || extra+=" thiếu:$h"
  done
  if [ -n "$extra" ]; then record 1 "GET $path" "HTTP $code ·$extra"; return; fi
  record 0 "GET $path" "HTTP $code · CSP đủ $(( $(grep -o ';' <<< "$csp" | wc -l) + 1 )) chỉ thị · $(grep -o '<script' "$TMP/body" | wc -l) script có nonce"
}

# Goi API: $1=method $2=path $3=ma mong doi $4..=tham so curl them
api() {
  local method="$1" path="$2" want="$3"; shift 3
  local code
  code=$(fetch -o "$TMP/api" -w '%{http_code}' -X "$method" -A "$UA" -H "x-real-ip: $(ip)" --max-time 60 "$@" "$BASE$path")
  if [ "$code" = "$want" ]; then record 0 "$method $path" "HTTP $code"
  else record 1 "$method $path" "HTTP $code (mong đợi $want) $(head -c 160 "$TMP/api")"; fi
}

echo "== Kiểm tra HTTP: $BASE"
# Trang chinh -> 200 (kem CSP / nonce)
for p in / /cinema /quyen-gop /arcade /gioi-thieu /settings/theme "/?app=automation" /gia-vang /ty-gia /que-sang /ngay-tot /ai-viet /ghi-chu /ho-tro; do page "$p" 200; done
# Ten cu cua Rap phim: /rap-phim -> 308 /cinema
code=$(fetch -o /dev/null -D "$TMP/head" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" --max-time 30 "$BASE/rap-phim")
loc=$(grep -i '^location:' "$TMP/head" | head -1 | tr -d '\r' | awk '{print $2}')
[ "$code" = 308 ] && [[ "$loc" == */cinema ]] && record 0 "GET /rap-phim" "HTTP 308 → $loc" || record 1 "GET /rap-phim" "HTTP $code → ${loc:-?} (mong đợi 308 → /cinema)"
# Goi VIP da bo (Task 80): /pricing cu -> 308 sang /quyen-gop (giu link cu)
code=$(fetch -o /dev/null -D "$TMP/head" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" --max-time 30 "$BASE/pricing")
loc=$(grep -i '^location:' "$TMP/head" | head -1 | tr -d '\r' | awk '{print $2}')
[ "$code" = 308 ] && [[ "$loc" == */quyen-gop ]] && record 0 "GET /pricing" "HTTP 308 → $loc" || record 1 "GET /pricing" "HTTP $code → ${loc:-?} (mong đợi 308 → /quyen-gop)"
# Soft-404 da sua: id sai dinh dang / khong ton tai -> 404 THAT (khong phai 200 + "khong tim thay")
page /cinema/abc 404
page /cinema/movie-abc 404
page /khong-ton-tai-xyz 404
# SEO / PWA
api GET /robots.txt 200
api GET /sitemap.xml 200
api GET /manifest.webmanifest 200
# API: bot (curl UA) bi chan; cron khong token -> 401
code=$(fetch -o /dev/null -w '%{http_code}' -H "x-real-ip: $(ip)" "$BASE/api/workflows")
[ "$code" = 403 ] && record 0 "GET /api/workflows (UA curl)" "HTTP 403 – chặn bot" || record 1 "GET /api/workflows (UA curl)" "HTTP $code (mong đợi 403)"
# InstaBox: chi admin. Khach (du header hop le) -> 401; POST thieu CSRF -> 403; bot -> 403
api GET /api/instabox 401 -H "x-requested-with: AutoTF-Dashboard"
api POST /api/instabox 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" --data '{"action":"create"}'
code=$(fetch -o /dev/null -w '%{http_code}' -H "x-real-ip: $(ip)" "$BASE/api/instabox")
[ "$code" = 403 ] && record 0 "GET /api/instabox (UA curl)" "HTTP 403 – chặn bot" || record 1 "GET /api/instabox (UA curl)" "HTTP $code (mong đợi 403)"
# Trinh gia lap: chi admin. Khach -> 401; POST launch / stop thieu CSRF -> 403 (khong bao gio tao / xoa may)
api GET /api/admin/sandbox/launch 401 -H "x-requested-with: AutoTF-Dashboard"
api POST /api/admin/sandbox/launch 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" --data '{}'
api POST /api/admin/sandbox/stop 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" --data '{"sandboxId":"m_aaaaaaaaaaaaaaaaaaaaaaaaaa"}'
# Dien thoai ao -> Cloud Android: khach (khong cookie, khong ma rieng) bi chan (403 phone_locked), khong goi InstaBox
api GET /api/phone/cloud 403 -H "x-requested-with: AutoTF-Dashboard"
grep -q '"phone_locked"' "$TMP/api" && record 0 "Cloud Android: mã lỗi khách" "phone_locked" || record 1 "Cloud Android: mã lỗi khách" "$(head -c 160 "$TMP/api")"
api POST /api/phone/cloud 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" --data '{"action":"launch"}'
# Webhook InstaBox: chi nhan POST da ky. Khong chu ky / chu ky gia -> 401 (secret da dat) hoac 503 (chua dat secret)
api GET /api/webhooks/instabox 405
# Khung webhook thanh toan TAT mac dinh (PAYMENT_WEBHOOK_ENABLED != 1) -> 404, khong doc body
api POST /api/payment/webhook 404 -H "Content-Type: application/json" --data '{"transactionId":"x","amount":1}'
wh_body='{"id":"evt_check","type":"webhook.test","data":{}}'
for sig in "" "v1,$(printf 'gia-mao' | base64)"; do
  code=$(fetch -o "$TMP/wh" -w '%{http_code}' -X POST -A "$UA" -H "x-real-ip: $(ip)" -H "Content-Type: application/json" \
    -H "webhook-id: msg_http_check" -H "webhook-timestamp: $(date +%s)" ${sig:+-H "webhook-signature: $sig"} --data "$wh_body" "$BASE/api/webhooks/instabox")
  if [ -n "$sig" ]; then name="POST /api/webhooks/instabox (chữ ký giả)"; else name="POST /api/webhooks/instabox (không chữ ký)"; fi
  case "$code" in
    401) record 0 "$name" "HTTP 401 – bắt buộc chữ ký Standard Webhooks" ;;
    503) record 0 "$name" "HTTP 503 – CHƯA đặt INSTABOX_WEBHOOK_SECRET trên server (InstaBox sẽ gửi lại sau)"
         [ -n "${GITHUB_ACTIONS:-}" ] && echo "::warning title=Webhook InstaBox chua co secret::Dat INSTABOX_WEBHOOK_SECRET (whsec_...) cho project tren Vercel / GitHub Secrets roi deploy lai" ;;
    *) record 1 "$name" "HTTP $code (mong đợi 401) $(head -c 160 "$TMP/wh")" ;;
  esac
done
# Goc Deal: GET cong khai (chi deal dang bat, cache CDN ngan) -> 200 + ETag; gui lai If-None-Match -> 304.
# Quan ly Affiliate: chi admin -> khach 401, POST / DELETE thieu CSRF -> 403 (khong bao gio ghi duoc deal).
# NGAN SACH RATE LIMIT: tren Vercel moi request cua runner chung 1 IP (x-real-ip bi ghi de) -> bucket "main"
# 20 / phut: 10 trang + /api/workflows + 3 webhook + 2 Goc Deal + 4 cron = 20. Them muc "main" moi -> bot muc khac.
# (/api/admin/* thuoc bucket admintool 40 / phut.)
code=$(fetch -o "$TMP/aff" -D "$TMP/aff.h" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" -H "x-requested-with: AutoTF-Dashboard" "$BASE/api/affiliate")
etag=$(tr -d '\r' < "$TMP/aff.h" | awk -F': ' 'tolower($1)=="etag"{print $2}')
if [ "$code" = 200 ] && grep -q '"deals":\[' "$TMP/aff" && [ -n "$etag" ]; then record 0 "GET /api/affiliate" "HTTP 200 · có mảng deals · ETag"
else record 1 "GET /api/affiliate" "HTTP $code etag=[$etag] $(head -c 160 "$TMP/aff")"; fi
[ -n "$etag" ] && api GET /api/affiliate 304 -H "x-requested-with: AutoTF-Dashboard" -H "If-None-Match: $etag"
api GET /api/admin/affiliate 401 -H "x-requested-with: AutoTF-Dashboard"
api POST /api/admin/affiliate 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" \
  --data '{"title":"x","affiliate_url":"https://shopee.vn/x"}'
api DELETE /api/admin/affiliate 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" --data '{"id":"d_aaaaaaaaaaaa"}'
# Tu dien bang AI: chi admin + CSRF -> khach thieu CSRF 403 (khong bao gio doc link / goi AI). Bucket admintool.
api POST /api/admin/affiliate/autofill 403 -H "x-requested-with: AutoTF-Dashboard" -H "Content-Type: application/json" -H "Origin: $BASE" --data '{"url":"https://s.shopee.vn/x"}'
api POST /api/cron/maintenance 401
api POST /api/cron/maintenance 401 -H "Authorization: Bearer sai-token"
api POST /api/cron/tick 401
# v5 Phase 2: cron snapshot token sai -> 401 (khong doc nguon, khong ghi DB)
api GET /api/cron/snapshot 401 -H "Authorization: Bearer sai-token"
api GET /api/cron/monid-warm 401 -H "Authorization: Bearer sai-token"
if [ -n "$CRON" ]; then
  # Token dung -> chay bao tri that (khong gui Telegram). Thieu Turso / GitHub van tra 200 kem loi tung phan.
  api POST "/api/cron/maintenance?notify=0" 200 -H "Authorization: Bearer $CRON"
  grep -q '"ok":true' "$TMP/api" && record 0 "cron maintenance: JSON" "$(grep -o '"text":"[^"]*' "$TMP/api" | head -c 200 | iconv -f utf-8 -t utf-8 -c 2>/dev/null | sed 's/"text":"//')" \
    || record 1 "cron maintenance: JSON" "$(head -c 160 "$TMP/api")"
fi

# v5 Phase 2: /api/data/history - range ngoai 7d|30d|90d|365d -> 400; hop le -> 200 + mang (co Turso) / 503 (chua cau hinh DB)
api GET "/api/data/history?resource=gold&item=pnj-sjc&range=12d" 400 -H "x-requested-with: AutoTF-Dashboard"
code=$(fetch -o "$TMP/hist" -D "$TMP/hist.h" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" -H "x-requested-with: AutoTF-Dashboard" --max-time 60 "$BASE/api/data/history?resource=fx&item=USD&range=30d")
hcc=$(tr -d '\r' < "$TMP/hist.h" | awk -F': ' 'tolower($1)=="cache-control"{print $2}')
# CDN Vercel "an" s-maxage / stale-while-revalidate khoi phan hoi gui ra ngoai -> production chi con "public";
# chay local (next start) van thay day du -> chap nhan ca hai, mien la public va khong private / no-store.
cdn_ok() { [[ "$1" == public* ]] && [[ "$1" != *private* ]] && [[ "$1" != *no-store* ]]; }
if [ "$code" = 200 ] && head -c 1 "$TMP/hist" | grep -q '\[' && cdn_ok "$hcc" && { [[ "$hcc" == "public" ]] || grep -q 's-maxage=3600' <<< "$hcc"; }; then record 0 "GET /api/data/history" "HTTP 200 · $(grep -o '"date"' "$TMP/hist" | wc -l) ngày thật · $hcc"
elif [ "$code" = 503 ] && grep -q history_unavailable "$TMP/hist"; then record 0 "GET /api/data/history" "HTTP 503 – chưa cấu hình DB lịch sử (thông điệp tiếng Việt, không 500)"
else record 1 "GET /api/data/history" "HTTP $code cc=[$hcc] $(head -c 160 "$TMP/hist")"; fi

# v5 tang du lieu: /api/data/* luon 200 (live / cache / last-good), header cache CDN, du lieu hop le (khong rong / 0 / NaN).
# Chay trong CI (may chu nuoc ngoai, co mang that) -> annotation ::notice ghi nguon thuc te (live hay last-good).
for r in gold fx interest fxbank; do
  code=$(fetch -o "$TMP/data" -D "$TMP/head" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" -H "x-requested-with: AutoTF-Dashboard" --max-time 60 "$BASE/api/data/$r")
  cc=$(grep -i '^cache-control:' "$TMP/head" | head -1 | cut -d' ' -f2- | tr -d '\r')
  src=$(grep -i '^x-data-source:' "$TMP/head" | head -1 | awk '{print $2}' | tr -d '\r')
  info=$(node -e '
    const j = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
    const d = j.data;
    if (!Array.isArray(d) || !d.length) throw new Error("data rong");
    if (/NaN|undefined/.test(JSON.stringify(d))) throw new Error("co NaN/undefined");
    if (!Number.isFinite(Date.parse(j.fetchedAt))) throw new Error("fetchedAt sai");
    const banks = [...new Set(d.map((x) => x && x.bank).filter(Boolean))];
    console.log(`${d.length} mục · fetchedAt ${j.fetchedAt} · stale=${j.stale}${banks.length ? ` · ngân hàng: ${banks.join(", ")}` : ""}`);
  ' "$TMP/data" 2>&1 | tail -1)
  if [ "$code" = 200 ] && cdn_ok "$cc" && { [[ "$cc" == "public" ]] || [[ "$cc" == public,\ s-maxage=* ]]; } && [[ "$src" =~ ^(live|cache|last-good)$ ]] && [[ "$info" == *mục* ]]; then
    record 0 "GET /api/data/$r" "HTTP 200 · $src · $info · $cc"
    [ -n "${GITHUB_ACTIONS:-}" ] && echo "::notice title=data $r::source=$src · $info"
  else
    record 1 "GET /api/data/$r" "HTTP $code · source=${src:-?} · cc=${cc:-?} · $(head -c 160 <<< "$info")"
  fi
done
# /api/market (TienIch) giu shape cu
code=$(fetch -o "$TMP/api" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" -H "x-requested-with: AutoTF-Dashboard" --max-time 60 "$BASE/api/market")
if [ "$code" = 200 ] && node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); if(!j.gold||!j.fx) process.exit(1)' "$TMP/api"; then
  record 0 "GET /api/market" "HTTP 200 · có gold + fx"
else record 1 "GET /api/market" "HTTP $code $(head -c 160 "$TMP/api")"; fi
# Trang du lieu phai ghi nguon + gio cap nhat (khong phu thuoc JS)
for p in /gia-vang /ty-gia; do
  curl -s -A "$UA" -H "x-real-ip: $(ip)" --max-time 30 "$BASE$p" -o "$TMP/body"
  grep -q 'Nguồn: ' "$TMP/body" && ! grep -q '>NaN<' "$TMP/body" && record 0 "$p: dòng nguồn" "có «Nguồn: … cập nhật …»" || record 1 "$p: dòng nguồn" "thiếu dòng nguồn hoặc có NaN"
done

# v5 Phase 3: sitemap index -> 5 file con (moi file <= 5000 URL, lastmod that) + trang programmatic
code=$(fetch -o "$TMP/smi" -w '%{http_code}' -A "$UA" --max-time 60 "$BASE/sitemap.xml")
if [ "$code" = 200 ] && grep -q '<sitemapindex' "$TMP/smi"; then
  record 0 "GET /sitemap.xml" "sitemap index · $(grep -o '<sitemap>' "$TMP/smi" | wc -l) file con"
  for f in static tools gia-vang ty-gia lai-suat; do
    code=$(fetch -o "$TMP/smf" -w '%{http_code}' -A "$UA" --max-time 60 "$BASE/sitemap-$f.xml")
    n=$(grep -o '<url>' "$TMP/smf" | wc -l)
    if [ "$code" = 200 ] && grep -q '<urlset' "$TMP/smf" && [ "$n" -le 5000 ]; then record 0 "GET /sitemap-$f.xml" "$n URL"
    else record 1 "GET /sitemap-$f.xml" "HTTP $code · $n URL"; fi
  done
else record 1 "GET /sitemap.xml" "HTTP $code – không phải sitemap index"; fi
# Trang programmatic: 200 + H1 + JSON-LD parse duoc (BreadcrumbList / WebPage / FAQPage / Dataset); khong co du lieu -> 404 that
prog_ok() { # $1=path: phai 200 (CSP/nonce qua page) + H1 + du 4 loai JSON-LD
  page "$1" 200
  local ld
  ld=$(node -e '
    const html = require("fs").readFileSync(process.argv[1], "utf8");
    const h1 = (html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1];
    if (!h1) throw new Error("thieu h1");
    const types = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => [].concat(JSON.parse(m[1]))).map((j) => j["@type"]);
    for (const t of ["BreadcrumbList", "WebPage", "FAQPage", "Dataset"]) if (!types.includes(t)) throw new Error("thieu " + t);
    console.log(types.join(","));
  ' "$TMP/body" 2>&1 | tail -1)
  [[ "$ld" == *Dataset* ]] && record 0 "$1: H1 + JSON-LD" "$ld" || record 1 "$1: H1 + JSON-LD" "$ld"
}
# Trang ngan hang phu thuoc 1 nguon NGOAI (BIDV, VietinBank...). Ban build CI lay du lieu live, khong co last-good:
# nguon do loi luc chay -> trang 404 DUNG thiet ke (khong co du lieu that -> 404). Vi vay ky vong theo CHINH du lieu
# cua server: trang co trong sitemap (= dang co du lieu) -> bat buoc 200 + JSON-LD; khong co -> bat buoc 404 that
# (khong 5xx, khong trang rong). Them 1 trang ngan hang LAY TU sitemap -> nhanh 200 luon duoc kiem du nguon nao loi.
: > "$TMP/smpaths"
for f in gia-vang ty-gia lai-suat; do
  fetch -o "$TMP/smf" -w '%{http_code}' -A "$UA" --max-time 60 "$BASE/sitemap-$f.xml" > /dev/null
  grep -o '<loc>[^<]*</loc>' "$TMP/smf" | sed -E 's#<loc>https?://[^/]+##; s#</loc>##' >> "$TMP/smpaths"
done
for p in /gia-vang/vang-mieng-sjc /gia-vang/vang-the-gioi /ty-gia/usd /ty-gia/eur/vietcombank /ty-gia/usd/bidv /lai-suat/vietinbank /lai-suat/agribank/12-thang; do
  if grep -qxF "$p" "$TMP/smpaths"; then prog_ok "$p"; continue; fi
  code=$(fetch -o /dev/null -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" --max-time 30 "$BASE$p")
  if [ "$code" = 404 ]; then
    page "$p" 404
    [ -n "${GITHUB_ACTIONS:-}" ] && echo "::notice title=nguon chua co du lieu::$p khong co trong sitemap (nguon ngoai chua tra du lieu luc chay) -> 404 that, dung thiet ke"
  else prog_ok "$p"; fi
done
for re in '^/ty-gia/[a-z]{3}/[a-z-]+$' '^/lai-suat/[a-z-]+$'; do
  p=$(grep -E "$re" "$TMP/smpaths" | head -1)
  if [ -n "$p" ]; then prog_ok "$p"; else record 1 "sitemap: trang ngân hàng ($re)" "không có trang nào – mọi nguồn ngân hàng đều lỗi"; fi
done
for p in /gia-vang/vang-khong-co /ty-gia/xyz /ty-gia/usd/ngan-hang-gia /lai-suat/vcb /lai-suat/agribank/7-thang; do page "$p" 404; done

# App Android: /an-danh co nut tai APK -> file phai ton tai, dung loai, dung SHA-256 in tren trang (khong co nut = chua phat hanh, bo qua)
page /an-danh 200
apk_path=$(grep -o 'href="/tai-ve/[A-Za-z0-9._-]*\.apk"' "$TMP/body" | head -1 | sed 's/^href="//; s/"$//')
if [ -n "$apk_path" ]; then
  want_sha=$(grep -o '[0-9a-f]\{64\}' "$TMP/body" | head -1)
  code=$(fetch -o "$TMP/app.apk" -D "$TMP/apkh" -w '%{http_code}' -A "$UA" -H "x-real-ip: $(ip)" --max-time 60 "$BASE$apk_path")
  ctype=$(grep -i '^content-type:' "$TMP/apkh" | head -1 | cut -d' ' -f2- | tr -d '\r')
  got_sha=$(sha256sum "$TMP/app.apk" 2>/dev/null | cut -d' ' -f1)
  if [ "$code" != 200 ]; then record 1 "GET $apk_path" "HTTP $code"
  elif [[ "$ctype" != application/vnd.android.package-archive* ]]; then record 1 "GET $apk_path" "Content-Type: $ctype"
  elif [ "$got_sha" != "$want_sha" ]; then record 1 "GET $apk_path" "SHA-256 $got_sha khác trang ($want_sha)"
  else record 0 "GET $apk_path" "200 · $(stat -c %s "$TMP/app.apk") byte · SHA-256 khớp trang"; fi
else
  record 0 "APK Android" "chưa phát hành (trang không có nút tải) – bỏ qua"
fi

echo "== Kết quả: $pass đạt · $fail lỗi"
if [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  {
    echo "### 🌐 Kiểm tra HTTP ($BASE) – $pass đạt · $fail lỗi"
    echo "| | Kiểm tra | Chi tiết |"; echo "|---|---|---|"
    printf '%s\n' "${rows[@]}"
  } >> "$GITHUB_STEP_SUMMARY"
fi
[ "$fail" = 0 ]
