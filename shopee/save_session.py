#!/usr/bin/env python3
"""Tao phien dang nhap Shopee (storage_state) de dung tren GitHub Actions.

Chay tren MAY CA NHAN (co man hinh):
    pip install patchright
    patchright install chromium
    python shopee/save_session.py            # hoac: --domain shopee.co.th

1. Trinh duyet mo trang dang nhap Shopee -> BAN TU DANG NHAP (giai captcha / OTP neu co).
2. Khi da vao duoc trang Shopee Xu, quay lai cua so terminal va nhan Enter.
3. Script ghi:
     shopee_state.json   - storage_state day du (giu bi mat, KHONG commit)
     shopee_state.b64    - ban nen gzip+base64, dan vao secret SHOPEE_STORAGE_STATE
   Cap nhat secret nhanh:  gh secret set SHOPEE_STORAGE_STATE < shopee_state.b64
"""
import argparse
import base64
import gzip
import json

from patchright.sync_api import sync_playwright


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    ap.add_argument("--domain", default="shopee.vn")
    ap.add_argument("--out", default="shopee_state.json")
    ap.add_argument("--keep-local-storage", action="store_true",
                    help="giu ca localStorage (file lon hon; mac dinh chi giu cookie Shopee)")
    args = ap.parse_args()

    login_url = (f"https://{args.domain}/buyer/login?next="
                 f"https%3A%2F%2F{args.domain}%2Fshopee-coins")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        ctx = browser.new_context(locale="vi-VN", timezone_id="Asia/Ho_Chi_Minh", no_viewport=True)
        page = ctx.new_page()
        page.goto(login_url)
        print("\n>>> Hay dang nhap Shopee trong cua so trinh duyet vua mo.")
        print(">>> Khi da thay trang Shopee Xu, quay lai day va nhan Enter...")
        input()

        if "/buyer/login" in page.url:
            print("!!! Van dang o trang dang nhap - chua luu. Hay dang nhap xong roi chay lai.")
            browser.close()
            return

        state = ctx.storage_state()
        browser.close()

    # Chi giu cookie cua Shopee: secret GitHub gioi han 48 KB
    state["cookies"] = [c for c in state["cookies"] if "shopee" in c.get("domain", "")]
    if not args.keep_local_storage:
        state["origins"] = []
    if not any(c["name"] in ("SPC_EC", "SPC_ST", "SPC_U") for c in state["cookies"]):
        print("!!! Canh bao: khong thay cookie dang nhap (SPC_EC/SPC_ST). Co the chua dang nhap.")

    raw = json.dumps(state, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with open(args.out, "wb") as fh:
        fh.write(raw)
    b64 = base64.b64encode(gzip.compress(raw)).decode()
    b64_path = args.out.rsplit(".", 1)[0] + ".b64"
    with open(b64_path, "w", encoding="utf-8") as fh:
        fh.write(b64)

    print(f"\nDa luu {len(state['cookies'])} cookie -> {args.out}")
    print(f"Ban cho secret ({len(b64):,} ky tu) -> {b64_path}")
    if len(b64) > 48_000:
        print("!!! Qua 48 KB - secret GitHub se tu choi. Bo --keep-local-storage roi chay lai.")
    print(f"\nCap nhat secret:  gh secret set SHOPEE_STORAGE_STATE < {b64_path}")
    print("XOA cac file nay sau khi dung xong - ai co chung deu dang nhap duoc tai khoan cua ban.")


if __name__ == "__main__":
    main()
