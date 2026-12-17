#!/usr/bin/env bash
# Quet bundle client (.next/static) tim secret / code CHI-server lot ra trinh duyet. Chay SAU `npm run build`.
# Nguon su that duy nhat cho ca CI (truoc merge) va Deploy. Them mau moi o day khi them module server-only.
set -euo pipefail
cd "$(dirname "$0")/.."
PATTERN='leak-canary|leakcanary|api\.github\.com/repos|sendMessage|answerCallbackQuery|approve_|tocvinhuni-telegram-webhook|v2/pipeline|CREATE TABLE|openrouter\\.ai|generativelanguage\.googleapis|x-goog-api-key|OPENROUTER_API_KEY|api\.instabox\.sh|X-Confirm-Delete|trends\.google|Ét o ét|Bạn là một người đọc bài Tarot|thầy Kinh Dịch|MONID_API_KEY|api\.monid\.ai|TOKNS_API_KEY|api\.tokns\.in'
if [ ! -d .next/static ]; then
  echo "::error title=Leak scan::Chua co .next/static - chay npm run build truoc"
  exit 1
fi
if grep -rlE "$PATTERN" .next/static; then
  echo "::error title=Secret leak::Bundle client chua secret / code server-only (xem danh sach file o tren)"
  exit 1
fi
echo "OK: bundle client (.next/static) khong chua secret / prompt server-only"
