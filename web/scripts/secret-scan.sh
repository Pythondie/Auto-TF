#!/usr/bin/env bash
# Quet secret THAT trong moi file duoc git theo doi (khac leak-scan.sh: chi quet bundle client sau build).
# Chan commit lo dan khoa that (Gemini, OpenRouter, Tokns, GitHub, Telegram, AWS, Slack, Stripe, khoa rieng PEM...).
# Khoa gia trong test phai co chu "fake" / "test" / "dummy" / "example" hoac toan so 0 NGAY TREN DONG DO -> duoc bo qua.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
PATTERN='AIza[0-9A-Za-z_-]{35}|sk-or-v1-[0-9a-f]{64}|sk-lm0-[0-9A-Za-z]{24,}|sk-(proj-)?[A-Za-z0-9]{20}T3BlbkFJ[A-Za-z0-9]{20}|gh[pousr]_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{60,}|[0-9]{8,10}:AA[0-9A-Za-z_-]{33}|AKIA[0-9A-Z]{16}|xox[abposr]-[0-9A-Za-z-]{10,}|sk_live_[0-9A-Za-z]{24,}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|eyJhbGciOi[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}'
ALLOW='fake|test|dummy|example|placeholder|canary|x{8,}|0{12,}'
# --range BASE..HEAD: quet DONG THEM trong TUNG commit cua PR (repo public: merge giu ca commit trung gian, secret
# "them roi xoa" trong cung PR van nam trong lich su ai cung doc duoc). Chi in commit + file, khong in gia tri.
if [ "${1:-}" = "--range" ]; then
  range="${2:?can BASE..HEAD}"
  [[ "$range" =~ ^[0-9a-f]{7,40}\.\.[0-9a-f]{7,40}$ ]] || { echo "::error::range khong hop le"; exit 2; }
  found=0
  while read -r sha; do
    # moi dong them -> "file<TAB>noi dung", loc bang grep -E (mawk khong hieu {8,10})
    files="$(git show --format= --no-renames --diff-filter=AM --unified=0 "$sha" -- . ':!*.lock' ':!**/package-lock.json' ':!**/*.min.js' |
      awk '/^\+\+\+ b\//{f=substr($0,7);next} /^\+/{print f "\t" substr($0,2)}' |
      { grep -E "$PATTERN" || true; } | { grep -vEi "^[^	]*	.*($ALLOW)" || true; } | cut -f1 | sort -u)"
    if [ -n "$files" ]; then
      found=1
      while read -r f; do echo "::error title=Secret trong lich su PR::commit ${sha:0:10} them chuoi giong khoa / token that vao $f - doi khoa ngay, viet lai commit (xoa khoi lich su) truoc khi merge"; done <<< "$files"
    fi
  done < <(git rev-list --no-merges "$range")
  [ "$found" = 0 ] || exit 1
  echo "OK: khong thay secret trong $(git rev-list --no-merges --count "$range") commit cua PR"
  exit 0
fi
hits="$(git grep -nIE "$PATTERN" -- . ':!*.lock' ':!**/package-lock.json' ':!**/*.min.js' || true)"
# chu "fake / test..." chi xet trong NOI DUNG dong (truoc day xet ca duong dan -> moi file trong tests/, test.py bi bo qua)
bad="$(printf '%s\n' "$hits" | grep -vEi "^[^:]*:[0-9]+:.*($ALLOW)" | grep . || true)"
if [ -n "$bad" ]; then
  # Chi in vi tri (file:dong), KHONG in gia tri secret ra log
  printf '%s\n' "$bad" | cut -d: -f1,2 | while read -r loc; do echo "::error title=Secret trong repo::$loc co chuoi giong khoa / token that - xoa, doi khoa (rotate) ngay"; done
  exit 1
fi
echo "OK: khong thay secret that trong $(git ls-files | wc -l) file duoc theo doi"
