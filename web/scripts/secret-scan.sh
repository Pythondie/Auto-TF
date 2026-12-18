#!/usr/bin/env bash
# Quet secret THAT trong moi file duoc git theo doi (khac leak-scan.sh: chi quet bundle client sau build).
# Chan commit lo dan khoa that (Gemini, OpenRouter, Tokns, GitHub, Telegram, AWS, Slack, Stripe, khoa rieng PEM...).
# Khoa gia trong test phai co chu "fake" / "test" / "dummy" / "example" hoac toan so 0 -> duoc bo qua.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
PATTERN='AIza[0-9A-Za-z_-]{35}|sk-or-v1-[0-9a-f]{64}|sk-lm0-[0-9A-Za-z]{24,}|sk-(proj-)?[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|[0-9]{8,10}:AA[0-9A-Za-z_-]{33}|AKIA[0-9A-Z]{16}|xox[abposr]-[0-9A-Za-z-]{10,}|sk_live_[0-9A-Za-z]{24,}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|eyJhbGciOi[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'
ALLOW='fake|test|dummy|example|placeholder|canary|x{8,}|0{12,}'
hits="$(git grep -nIE "$PATTERN" -- . ':!*.lock' ':!**/package-lock.json' ':!**/*.min.js' || true)"
bad="$(printf '%s\n' "$hits" | grep -vEi "$ALLOW" | grep . || true)"
if [ -n "$bad" ]; then
  # Chi in vi tri (file:dong), KHONG in gia tri secret ra log
  printf '%s\n' "$bad" | cut -d: -f1,2 | while read -r loc; do echo "::error title=Secret trong repo::$loc co chuoi giong khoa / token that - xoa, doi khoa (rotate) ngay"; done
  exit 1
fi
echo "OK: khong thay secret that trong $(git ls-files | wc -l) file duoc theo doi"
