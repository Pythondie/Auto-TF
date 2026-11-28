#!/usr/bin/env python3
"""Shopee - diem danh nhan xu hang ngay (chay tren GitHub Actions).

Khong dang nhap bang mat khau: dung phien da luu (Playwright storage_state, chu yeu la cookie)
duoc tao bang `save_session.py` tren may ca nhan.

Gap Captcha / OTP / phien het han -> DUNG NGAY, chup man hinh va bao Telegram
(khong co gang vuot Captcha).

Bien moi truong:
  SHOPEE_STORAGE_STATE  Phien dang nhap (JSON, base64(JSON) hoac base64(gzip(JSON))) - tu secret
  SHOPEE_STATE_FILE     File phien moi hon (khoi phuc tu cache), uu tien hon secret neu hop le
  SHOPEE_STATE_OUT      Noi luu phien da lam moi sau khi chay thanh cong (mac dinh: khong luu)
  SHOPEE_DOMAIN         Mac dinh shopee.vn
  TELEGRAM_BOT_TOKEN, ADMIN_CHAT_ID   Thong bao Telegram
  NOTIFY_SUCCESS        1 (mac dinh) = bao ca khi thanh cong; 0 = chi bao khi loi
  HEADLESS              1 (mac dinh) / 0
  CLAIM_TEXT_RE, CLAIMED_TEXT_RE      Ghi de regex nhan dien nut (neu Shopee doi giao dien)

Ma thoat: 0 thanh cong / da diem danh, 2 phien het han, 3 captcha, 4 OTP/xac minh,
          5 khong nhan dien duoc nut, 1 loi khac.
"""
import base64
import gzip
import json
import os
import re
import sys
import time
import traceback
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

import requests
from patchright.sync_api import sync_playwright

# ----------------------------------------------------------------------------
# CAU HINH
# ----------------------------------------------------------------------------
DOMAIN = os.environ.get("SHOPEE_DOMAIN", "shopee.vn").strip() or "shopee.vn"
COINS_URL = f"https://{DOMAIN}/shopee-coins"
STATE_ENV = os.environ.get("SHOPEE_STORAGE_STATE", "").strip()
STATE_FILE = os.environ.get("SHOPEE_STATE_FILE", "").strip()
STATE_OUT = os.environ.get("SHOPEE_STATE_OUT", "").strip()
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
ADMIN_CHAT_ID = os.environ.get("ADMIN_CHAT_ID", "").strip()
NOTIFY_SUCCESS = os.environ.get("NOTIFY_SUCCESS", "1").strip() not in ("0", "false", "no")
HEADLESS = os.environ.get("HEADLESS", "1").strip().lower() not in ("0", "false", "no")
VN_TZ = timezone(timedelta(hours=7))

EXIT_OK, EXIT_ERROR, EXIT_LOGIN, EXIT_CAPTCHA, EXIT_OTP, EXIT_UNKNOWN = 0, 1, 2, 3, 4, 5

# Nut diem danh (chua nhan) / da nhan hom nay. Bam sat noi dung nut tren trang Shopee Xu,
# co ca tieng Viet / Anh / Trung (shopee.tw). Ghi de bang bien moi truong neu can.
CLAIM_RE = re.compile(os.environ.get("CLAIM_TEXT_RE") or (
    r"^\s*(Điểm danh|Nhận\s*[\d.,]*\s*xu|Nhận xu hôm nay|Nhận hôm nay|Nhận ngay|"
    r"Check[\s-]?in|Claim|完成簽到|今日簽到)"), re.I)
CLAIMED_RE = re.compile(os.environ.get("CLAIMED_TEXT_RE") or (
    r"(Quay lại vào ngày mai|Trở lại vào ngày mai|Quay lại ngày mai|Đã điểm danh|"
    r"Đã nhận hôm nay|Come back tomorrow|明天再回來)"), re.I)

# Dau hieu bi chan. URL kiem tra truoc (chinh xac hon), sau do moi den noi dung trang/iframe.
CAPTCHA_URL_RE = re.compile(r"/verify/(traffic|captcha)|captcha", re.I)
CAPTCHA_TEXT_RE = re.compile(
    r"captcha|kéo (thanh|mảnh ghép)|trượt để xác minh|kéo để hoàn thành|"
    r"xác minh (rằng )?bạn không phải (là )?(robot|người máy)|slide to (verify|complete)|"
    r"verify you are human|點擊以重新載入頁面|拖動", re.I)
OTP_URL_RE = re.compile(r"/verify/(otp|ivs|link|sms|email|identity)", re.I)
OTP_TEXT_RE = re.compile(
    r"\bOTP\b|mã xác minh|mã xác thực|xác minh danh tính|liên kết xác minh|"
    r"verification code|驗證碼|使用連結驗證|透過電子郵件連結驗證", re.I)
LOGIN_URL_RE = re.compile(r"/buyer/(login|signup)", re.I)


class Blocked(Exception):
    """Bi chan boi Captcha / OTP / phien het han -> dung ngay."""

    def __init__(self, kind, detail):
        super().__init__(detail)
        self.kind = kind  # "captcha" | "otp" | "login"


def log(msg):
    print(f"[{datetime.now(VN_TZ):%H:%M:%S}] {msg}", flush=True)


# ----------------------------------------------------------------------------
# PHIEN DANG NHAP (storage_state)
# ----------------------------------------------------------------------------
def decode_state(raw):
    """Nhan JSON thuan, base64(JSON) hoac base64(gzip(JSON)) -> dict storage_state."""
    raw = (raw or "").strip()
    if not raw:
        return None
    if raw[0] in "{[":  # JSON thuan (storage_state hoac danh sach cookie)
        data = json.loads(raw)
    else:
        blob = base64.b64decode(re.sub(r"\s+", "", raw))
        if blob[:2] == b"\x1f\x8b":
            blob = gzip.decompress(blob)
        data = json.loads(blob.decode("utf-8"))
    if isinstance(data, list):  # chap nhan ca danh sach cookie (xuat tu extension)
        data = {"cookies": data, "origins": []}
    if not isinstance(data, dict) or not data.get("cookies"):
        raise ValueError("storage_state khong co cookie")
    data.setdefault("origins", [])
    for c in data["cookies"]:  # chuan hoa cookie xuat tu extension trinh duyet
        same = str(c.get("sameSite", "")).lower()
        c["sameSite"] = {"strict": "Strict", "lax": "Lax", "none": "None",
                         "no_restriction": "None"}.get(same, "Lax")
        if c["sameSite"] == "None":
            c["secure"] = True  # trinh duyet bat buoc
        if "expirationDate" in c and "expires" not in c:
            c["expires"] = c.pop("expirationDate")
        for k in ("hostOnly", "session", "storeId", "id"):
            c.pop(k, None)
    return data


def describe_state(state):
    """Thong tin ngan ve cookie phien (khong in gia tri)."""
    now = time.time()
    names = {c.get("name"): c for c in state["cookies"]}
    key = names.get("SPC_EC") or names.get("SPC_ST") or names.get("SPC_U")
    if not key:
        return "khong thay cookie SPC_EC/SPC_ST (co the khong phai phien da dang nhap)"
    exp = key.get("expires") or -1
    if exp and exp > 0:
        days = (exp - now) / 86400
        when = datetime.fromtimestamp(exp, VN_TZ).strftime("%d/%m/%Y")
        return f"cookie {key['name']} het han {when} (con {days:.0f} ngay)"
    return f"cookie {key['name']} (phien trinh duyet, khong ghi han)"


def load_state_sources():
    """Danh sach (ten, state) theo thu tu uu tien: cache (moi hon) -> secret."""
    sources = []
    if STATE_FILE and os.path.isfile(STATE_FILE):
        try:
            with open(STATE_FILE, encoding="utf-8") as fh:
                sources.append(("cache", decode_state(fh.read())))
        except Exception as exc:  # noqa: BLE001
            log(f"Bo qua phien trong cache (loi doc): {exc}")
    if STATE_ENV:
        try:
            sources.append(("secret", decode_state(STATE_ENV)))
        except Exception as exc:  # noqa: BLE001
            log(f"SHOPEE_STORAGE_STATE khong hop le: {exc}")
    return sources


# ----------------------------------------------------------------------------
# NHAN DIEN TRANG THAI
# ----------------------------------------------------------------------------
def visible_text(page, limit=4000):
    try:
        return page.inner_text("body", timeout=3000)[:limit]
    except Exception:  # noqa: BLE001
        return ""


def check_blocked(page):
    """Nem Blocked neu dang o trang Captcha / OTP / dang nhap."""
    url = page.url
    path = urlparse(url).path
    if CAPTCHA_URL_RE.search(path):
        raise Blocked("captcha", f"Shopee yeu cau xac minh Captcha ({path}).")
    if OTP_URL_RE.search(path):
        raise Blocked("otp", f"Shopee yeu cau xac minh OTP/danh tinh ({path}).")
    if LOGIN_URL_RE.search(path):
        raise Blocked("login", "Phien dang nhap het han (bi chuyen ve trang dang nhap).")
    for frame in page.frames:  # captcha thuong nam trong iframe
        if frame != page.main_frame and CAPTCHA_URL_RE.search(frame.url or ""):
            raise Blocked("captcha", "Trang hien Captcha (iframe).")
    text = visible_text(page)
    m = CAPTCHA_TEXT_RE.search(text)
    if m:
        raise Blocked("captcha", f"Trang hien Captcha ('{m.group(0)}').")
    m = OTP_TEXT_RE.search(text)
    if m:
        raise Blocked("otp", f"Trang yeu cau OTP/xac minh ('{m.group(0)}').")


def find_button(page, regex):
    """Tim nut (button / role=button / phan tu co text) dang hien thi khop regex."""
    # get_by_text tra ve phan tu nho nhat chua text (khong lay ca khoi cha lon)
    candidates = [page.get_by_role("button", name=regex), page.get_by_text(regex)]
    for group in candidates:
        try:
            for loc in group.all()[:15]:
                try:
                    if loc.is_visible():
                        txt = " ".join((loc.inner_text(timeout=1000) or "").split())
                        # bo qua khoi lon (container chua ca trang)
                        if txt and len(txt) <= 80 and regex.search(txt):
                            return loc, txt
                except Exception:  # noqa: BLE001
                    continue
        except Exception:  # noqa: BLE001
            continue
    return None, ""


def wait_for_state(page, timeout=25):
    """Cho trang Xu hien nut. Tra ve ('claimed'|'claimable'|None, loc, text)."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        check_blocked(page)
        loc, txt = find_button(page, CLAIMED_RE)
        if loc is not None:
            return "claimed", loc, txt
        loc, txt = find_button(page, CLAIM_RE)
        if loc is not None:
            return "claimable", loc, txt
        page.wait_for_timeout(1500)
    return None, None, ""


# ----------------------------------------------------------------------------
# DIEM DANH
# ----------------------------------------------------------------------------
def checkin_with_state(p, state):
    """Mo trang Xu voi 1 phien, diem danh. Tra ve dict ket qua; nem Blocked khi bi chan."""
    browser = p.chromium.launch(headless=HEADLESS,
                                args=["--no-sandbox", "--disable-dev-shm-usage"])
    try:
        ctx = browser.new_context(storage_state=state, locale="vi-VN",
                                  timezone_id="Asia/Ho_Chi_Minh",
                                  viewport={"width": 1366, "height": 900})
        page = ctx.new_page()
        page.set_default_timeout(30000)

        api_hits = []  # phan hoi API diem danh (de xac nhan / debug)

        def on_response(resp):
            if "/mkt/coins/" in resp.url and "checkin" in resp.url.lower():
                try:
                    api_hits.append((resp.status, resp.text()[:300]))
                except Exception:  # noqa: BLE001
                    api_hits.append((resp.status, ""))

        page.on("response", on_response)
        try:
            log(f"Mo {COINS_URL} ...")
            page.goto(COINS_URL, wait_until="domcontentloaded")
            page.wait_for_timeout(5000)
            status, loc, txt = wait_for_state(page)

            if status == "claimed":
                log(f"Hom nay da diem danh roi ('{txt}').")
                result = {"status": "already", "text": txt}
            elif status == "claimable":
                log(f"Bam nut diem danh ('{txt}')...")
                loc.click(timeout=10000)
                result = None
                for _ in range(15):  # cho xac nhan toi da ~22s
                    page.wait_for_timeout(1500)
                    check_blocked(page)  # captcha co the bat len sau khi bam
                    done, done_txt = find_button(page, CLAIMED_RE)
                    if done is not None:
                        result = {"status": "claimed", "text": done_txt}
                        break
                if result is None and any(s == 200 for s, _ in api_hits):
                    result = {"status": "claimed", "text": "API diem danh tra ve 200"}
                if result is None:
                    shot(page, "shopee_after_click.png")
                    return {"status": "unknown",
                            "text": "Da bam nut nhung khong thay xac nhan (xem anh debug)."}
                log(f"Diem danh thanh cong ('{result['text']}').")
            else:
                shot(page, "shopee_unknown.png")
                return {"status": "unknown",
                        "text": "Khong tim thay nut diem danh (giao dien thay doi?)."}

            if api_hits:
                log(f"API checkin: {api_hits[-1][0]} {api_hits[-1][1][:200]}")
            if STATE_OUT:  # luu phien da lam moi (cookie duoc gia han)
                ctx.storage_state(path=STATE_OUT)
                log(f"Da luu phien moi vao {STATE_OUT}.")
            return result
        except Blocked:
            shot(page, "shopee_blocked.png")
            raise
        except Exception:
            shot(page, "shopee_error.png")
            raise
    finally:
        try:
            browser.close()
        except Exception:  # noqa: BLE001
            pass


def shot(page, path):
    try:
        page.screenshot(path=path, full_page=False)
        log(f"Da chup man hinh: {path}")
    except Exception as exc:  # noqa: BLE001
        log(f"Khong chup duoc man hinh: {exc}")


# ----------------------------------------------------------------------------
# TELEGRAM
# ----------------------------------------------------------------------------
def run_url():
    server, repo, rid = (os.environ.get(k) for k in
                         ("GITHUB_SERVER_URL", "GITHUB_REPOSITORY", "GITHUB_RUN_ID"))
    return f"{server}/{repo}/actions/runs/{rid}" if server and repo and rid else ""


def notify(text, photo=None):
    """Gui tin (va anh chup man hinh neu co) - dang text thuong, khong can escape."""
    if not TELEGRAM_BOT_TOKEN or not ADMIN_CHAT_ID:
        log("Thieu TELEGRAM_BOT_TOKEN/ADMIN_CHAT_ID, bo qua thong bao.")
        return
    base = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}"
    try:
        if photo and os.path.isfile(photo):
            with open(photo, "rb") as fh:
                r = requests.post(f"{base}/sendPhoto", data={"chat_id": ADMIN_CHAT_ID,
                                                             "caption": text[:1000]},
                                  files={"photo": fh}, timeout=60)
        else:
            r = requests.post(f"{base}/sendMessage",
                              json={"chat_id": ADMIN_CHAT_ID, "text": text[:4000],
                                    "disable_web_page_preview": True}, timeout=30)
        log(f"Telegram: HTTP {r.status_code}")
    except Exception as exc:  # noqa: BLE001
        log(f"Gui Telegram that bai: {exc}")


# ----------------------------------------------------------------------------
# MAIN
# ----------------------------------------------------------------------------
BLOCK_INFO = {
    "captcha": (EXIT_CAPTCHA, "🧩 Gặp CAPTCHA - đã dừng.",
                "Mở Shopee trên trình duyệt của bạn, giải captcha/đăng nhập lại rồi chạy "
                "save_session.py để cập nhật secret SHOPEE_STORAGE_STATE."),
    "otp": (EXIT_OTP, "🔐 Shopee yêu cầu OTP/xác minh - đã dừng.",
            "Đăng nhập lại trên máy của bạn (xác minh OTP) rồi chạy save_session.py "
            "để cập nhật secret SHOPEE_STORAGE_STATE."),
    "login": (EXIT_LOGIN, "🔑 Phiên đăng nhập đã hết hạn.",
              "Chạy save_session.py trên máy của bạn để lấy cookie mới và cập nhật secret "
              "SHOPEE_STORAGE_STATE."),
}


def main():
    started = datetime.now(VN_TZ)
    header = f"🛍️ Shopee Xu ({DOMAIN}) - {started:%d/%m/%Y %H:%M}"
    link = run_url()

    sources = load_state_sources()
    if not sources:
        notify(f"{header}\n❌ Chưa có phiên đăng nhập hợp lệ (secret SHOPEE_STORAGE_STATE).")
        sys.exit(EXIT_LOGIN)

    blocked = None
    try:
        with sync_playwright() as p:
            for name, state in sources:
                log(f"Dung phien tu {name}: {describe_state(state)}")
                try:
                    result = checkin_with_state(p, state)
                except Blocked as exc:
                    blocked = exc
                    log(f"Bi chan [{exc.kind}]: {exc}")
                    # Chi phien het han moi thu nguon tiep theo; Captcha/OTP -> dung ngay
                    if exc.kind == "login":
                        continue
                    break

                if result["status"] in ("claimed", "already"):
                    icon = "✅ Điểm danh thành công" if result["status"] == "claimed" \
                        else "☑️ Hôm nay đã điểm danh rồi"
                    log(icon)
                    if NOTIFY_SUCCESS:
                        notify(f"{header}\n{icon}\n{result['text']}")
                    sys.exit(EXIT_OK)

                notify(f"{header}\n⚠️ {result['text']}\n{link}".strip(),
                       photo="shopee_after_click.png" if os.path.isfile("shopee_after_click.png")
                       else "shopee_unknown.png")
                sys.exit(EXIT_UNKNOWN)
    except SystemExit:
        raise
    except Exception as exc:  # noqa: BLE001
        traceback.print_exc()
        notify(f"{header}\n❌ Lỗi: {type(exc).__name__}: {str(exc)[:300]}\n{link}".strip(),
               photo="shopee_error.png")
        sys.exit(EXIT_ERROR)

    code, title, hint = BLOCK_INFO[blocked.kind]
    notify(f"{header}\n{title}\n{blocked}\n\n👉 {hint}\n{link}".strip(), photo="shopee_blocked.png")
    sys.exit(code)


if __name__ == "__main__":
    main()
