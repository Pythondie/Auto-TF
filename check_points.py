#!/usr/bin/env python3
"""Microsoft Rewards daily points checker -> Telegram (chay tren GitHub Actions)."""
import email
import imaplib
import json
import os
import re
import sys
import time
import traceback
from datetime import datetime, timedelta, timezone
from email.header import decode_header, make_header
from email.utils import parsedate_to_datetime
from urllib.parse import urlparse

import requests
from bs4 import BeautifulSoup
from patchright.sync_api import sync_playwright

# ----------------------------------------------------------------------------
# CAU HINH (bien moi truong)
# ----------------------------------------------------------------------------
ACCOUNT_NAME = os.environ.get("ACCOUNT_NAME", "").strip()
ACCOUNT_PASS = os.environ.get("ACCOUNT_PASS", "")
GMAIL_RECOVERY = os.environ.get("GMAIL_RECOVERY", "").strip()
GMAIL_APP_PASS = os.environ.get("GMAIL_APP_PASS", "").replace(" ", "")
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
ADMIN_CHAT_ID = os.environ.get("ADMIN_CHAT_ID", "").strip()

LOGIN_URL = "https://login.live.com/"
DASHBOARD_URL = "https://rewards.bing.com/dashboard"
API_URL = "https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest"
AUTH_HOSTS = ("login.live.com", "login.microsoftonline.com", "account.live.com")
OTP_MAX_AGE_SECONDS = 180  # chi lay email trong 3 phut gan nhat
VN_TZ = timezone(timedelta(hours=7))

PWD_SEL = 'input[name="passwd"], input[type="password"]'
OTP_SEL = ('input[name="otc"], #idTxtBx_SAOTCC_OTC, input[id^="codeEntry"], '
           'input[autocomplete="one-time-code"]')
PROOF_SEL = 'input[name="proof-confirmation-email-input"], #proof-confirmation-email-input'
USE_PWD_RE = re.compile(
    r"Use your password|Use my password|Sử dụng mật khẩu của bạn|Dùng mật khẩu", re.I)
SKIP_RE = re.compile(r"Skip for now|Maybe later|Not now|Bỏ qua|Để sau|Lúc khác", re.I)
SEND_CODE_RE = re.compile(r"Send code|Get code|Gửi mã|Nhận mã", re.I)


def log(msg):
    print(f"[{datetime.now(VN_TZ):%H:%M:%S}] {msg}", flush=True)


def safe_screenshot(page, path="debug.png"):
    try:
        page.screenshot(path=path, full_page=True)
        log(f"Da chup man hinh: {path}")
    except Exception as exc:  # noqa: BLE001
        log(f"Khong chup duoc anh: {exc}")


# ----------------------------------------------------------------------------
# GMAIL / OTP
# ----------------------------------------------------------------------------
def message_text(msg):
    parts = []
    for part in msg.walk():
        ctype = part.get_content_type()
        if ctype not in ("text/plain", "text/html"):
            continue
        payload = part.get_payload(decode=True)
        if not payload:
            continue
        txt = payload.decode(part.get_content_charset() or "utf-8", errors="replace")
        if ctype == "text/html":
            txt = BeautifulSoup(txt, "lxml").get_text(" ")
        parts.append(txt)
    return "\n".join(parts)


def extract_code(text):
    m = re.search(r"(?:code|mã)[^0-9]{0,40}(\d{6})\b", text, re.I)
    if m:
        return m.group(1)
    m = re.search(r"(?<!\d)(\d{6})(?!\d)", text)
    return m.group(1) if m else None


def scan_folder(imap, folder):
    typ, _ = imap.select(f'"{folder}"')
    if typ != "OK":
        return None
    since = (datetime.now(timezone.utc) - timedelta(days=1)).strftime("%d-%b-%Y")
    typ, data = imap.search(None, "SINCE", since, "FROM", '"microsoft"')
    if typ != "OK" or not data or not data[0]:
        return None
    ids = data[0].split()
    now = datetime.now(timezone.utc)
    for mid in reversed(ids[-10:]):  # moi nhat truoc
        typ, msg_data = imap.fetch(mid, "(BODY.PEEK[])")
        if typ != "OK" or not msg_data or not msg_data[0]:
            continue
        msg = email.message_from_bytes(msg_data[0][1])
        sender = str(msg.get("From", "")).lower()
        if "microsoft" not in sender:
            continue
        try:
            sent = parsedate_to_datetime(msg.get("Date"))
            if sent.tzinfo is None:
                sent = sent.replace(tzinfo=timezone.utc)
            age = (now - sent).total_seconds()
        except Exception:  # noqa: BLE001
            continue
        if age > OTP_MAX_AGE_SECONDS:
            continue
        subject = str(make_header(decode_header(msg.get("Subject", ""))))
        code = extract_code(subject + "\n" + message_text(msg))
        if code:
            imap.store(mid, "+FLAGS", "\\Seen")
            log(f"Tim thay OTP trong email ({int(age)}s truoc).")
            return code
    return None


def scan_mailbox():
    imap = imaplib.IMAP4_SSL("imap.gmail.com")
    try:
        imap.login(GMAIL_RECOVERY, GMAIL_APP_PASS)
        for folder in ("INBOX", "[Gmail]/Spam"):
            code = scan_folder(imap, folder)
            if code:
                return code
        return None
    finally:
        try:
            imap.logout()
        except Exception:  # noqa: BLE001
            pass


def fetch_otp(timeout=120):
    log("Dang cho OTP tu Gmail...")
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            code = scan_mailbox()
            if code:
                return code
        except Exception as exc:  # noqa: BLE001
            log(f"Loi IMAP: {exc}")
        time.sleep(6)
    return None


# ----------------------------------------------------------------------------
# DANG NHAP
# ----------------------------------------------------------------------------
def visible(page, selector):
    try:
        return page.locator(selector).first.is_visible()
    except Exception:  # noqa: BLE001
        return False


def click_text(page, regex):
    """Click phan tu co text khop regex: button/link -> div[role=button] -> text."""
    for role in ("button", "link"):
        try:
            loc = page.get_by_role(role, name=regex).first
            if loc.is_visible():
                loc.click()
                return True
        except Exception:  # noqa: BLE001
            pass
    try:
        loc = page.locator('div[role="button"]').filter(has_text=regex).first
        if loc.is_visible():
            loc.click()
            return True
    except Exception:  # noqa: BLE001
        pass
    try:
        loc = page.get_by_text(regex).first
        if loc.is_visible():
            loc.click()
            return True
    except Exception:  # noqa: BLE001
        pass
    return False


def login(page):
    log("Mo trang dang nhap Microsoft...")
    page.goto(LOGIN_URL, wait_until="domcontentloaded")
    page.wait_for_selector('input[name="loginfmt"]', timeout=30000)
    page.fill('input[name="loginfmt"]', ACCOUNT_NAME)
    page.keyboard.press("Enter")

    pwd_done = False
    otp_tries = 0
    other_clicks = 0
    start = time.time()

    while time.time() - start < 180:
        page.wait_for_timeout(2500)
        url = page.url
        host = urlparse(url).netloc

        if pwd_done and not any(h in host for h in AUTH_HOSTS):
            log(f"Dang nhap xong -> {host}")
            return

        for sel, label in (("#usernameError", "email"), ("#passwordError", "mat khau")):
            if visible(page, sel):
                detail = page.locator(sel).first.inner_text()[:200]
                raise RuntimeError(f"Sai {label}: {detail}")

        # 1) Nhap OTP
        if visible(page, OTP_SEL):
            otp_tries += 1
            if otp_tries > 3:
                raise RuntimeError("Nhap OTP that bai nhieu lan.")
            code = fetch_otp()
            if not code:
                raise RuntimeError("Khong lay duoc OTP tu Gmail (qua 3 phut/khong co email).")
            log("Dien OTP...")
            page.locator(OTP_SEL).first.click()
            page.keyboard.type(code, delay=80)
            page.keyboard.press("Enter")
            continue

        # 2) Xac nhan email khoi phuc
        if visible(page, PROOF_SEL):
            log("Xac nhan email khoi phuc...")
            page.locator(PROOF_SEL).first.fill(GMAIL_RECOVERY)
            page.keyboard.press("Enter")
            continue

        # 3) Trang identity/confirm: chon email nhan ma / gui ma
        if "identity/confirm" in url or "proofs" in url:
            log("Trang identity/confirm - chon phuong thuc Email...")
            masked = re.compile(re.escape(GMAIL_RECOVERY[:2]) + r"\*+", re.I)
            if click_text(page, masked) or click_text(page, SEND_CODE_RE):
                continue

        # 4) Nhap mat khau
        if not pwd_done and visible(page, PWD_SEL):
            log("Nhap mat khau...")
            page.locator(PWD_SEL).first.fill(ACCOUNT_PASS)
            page.keyboard.press("Enter")
            pwd_done = True
            continue

        # 5) Stay signed in / Skip passkey...
        if pwd_done:
            if visible(page, "#acceptButton"):
                log("Bam 'Yes' (Stay signed in)...")
                page.locator("#acceptButton").first.click()
                continue
            if click_text(page, SKIP_RE):
                continue

        # 6) Trang 'Dang nhap cach khac' -> 'Use your password'
        if not pwd_done and not visible(page, PWD_SEL):
            if click_text(page, USE_PWD_RE):
                log("Da chon 'Use your password'.")
                continue
            if other_clicks < 2 and click_text(
                    page, re.compile(r"Other ways to sign in|Đăng nhập cách khác", re.I)):
                other_clicks += 1
                continue

    if not pwd_done:
        raise RuntimeError("Het thoi gian dang nhap (khong tim thay o mat khau).")
    log("Het thoi gian vong lap dang nhap, thu tiep tuc toi dashboard...")


# ----------------------------------------------------------------------------
# CAO DIEM
# ----------------------------------------------------------------------------
def to_int(value):
    if value is None or isinstance(value, bool):
        return None
    m = re.search(r"\d[\d.,]*", str(value))
    if not m:
        return None
    digits = re.sub(r"\D", "", m.group(0))
    if not digits:
        return None
    n = int(digits)
    return n if 0 <= n <= 50_000_000 else None


def find_key(obj, keys):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k in keys and isinstance(v, (int, float, str)):
                n = to_int(v)
                if n is not None:
                    return n
        for v in obj.values():
            r = find_key(v, keys)
            if r is not None:
                return r
    elif isinstance(obj, list):
        for v in obj:
            r = find_key(v, keys)
            if r is not None:
                return r
    return None


def tier1_api(page):
    js = """async (url) => {
        const r = await fetch(url, {credentials: 'include', headers: {'Accept': 'application/json'}});
        return {status: r.status, text: await r.text()};
    }"""
    res = page.evaluate(js, API_URL)
    if res["status"] != 200:
        return None
    return find_key(json.loads(res["text"]), {"availablePoints"})


def tier2_next_data(page):
    soup = BeautifulSoup(page.content(), "lxml")
    tag = soup.find("script", id="__NEXT_DATA__")
    if not tag or not tag.string:
        return None
    data = json.loads(tag.string)
    balance = data.get("props", {}).get("pageProps", {}).get("balance")
    if isinstance(balance, dict):
        n = find_key(balance, {"availablePoints", "balance", "points"})
    else:
        n = to_int(balance)
    return n if n is not None else find_key(data, {"availablePoints"})


def tier3_xpath(page):
    xp = ("xpath=//*[contains(text(), 'Available points') or "
          "contains(text(), 'Điểm khả dụng')]/..")
    for el in page.locator(xp).all()[:10]:
        n = to_int(el.inner_text())
        if n is not None:
            return n
    return None


def tier4_tailwind(page):
    soup = BeautifulSoup(page.content(), "lxml")
    for p in soup.select("p.text-title1.font-semibold"):
        n = to_int(p.get_text(strip=True))
        if n is not None:
            return n
    return None


def tier5_regex(page):
    body = page.inner_text("body")
    label = r"(?:Available points|Điểm khả dụng)"
    for pat in (label + r"\D{0,30}?(\d[\d.,]*)", r"(\d[\d.,]*)\s*" + label):
        m = re.search(pat, body, re.I)
        if m:
            n = to_int(m.group(1))
            if n is not None:
                return n
    return None


def scrape_points(page):
    log("Mo dashboard Rewards...")
    page.goto(DASHBOARD_URL, wait_until="domcontentloaded")
    page.wait_for_timeout(5000)
    if any(h in urlparse(page.url).netloc for h in AUTH_HOSTS):
        log("Dashboard chuyen huong ve trang dang nhap, doi them...")
        page.wait_for_timeout(5000)

    tiers = [("Tang 1 - API getuserinfo", tier1_api),
             ("Tang 2 - __NEXT_DATA__", tier2_next_data),
             ("Tang 3 - XPath", tier3_xpath),
             ("Tang 4 - Tailwind class", tier4_tailwind),
             ("Tang 5 - Regex body", tier5_regex)]
    for name, fn in tiers:
        try:
            n = fn(page)
            if n is not None:
                log(f"{name}: {n}")
                return n, name
            log(f"{name}: khong co ket qua")
        except Exception as exc:  # noqa: BLE001
            log(f"{name}: loi {exc}")
    safe_screenshot(page, "debug.png")
    return None, None


# ----------------------------------------------------------------------------
# TELEGRAM
# ----------------------------------------------------------------------------
def esc_md(text):
    return re.sub(r"([_*`\[])", r"\\\1", str(text))


def send_telegram(points, tier, error, started):
    lines = ["*🎁 Microsoft Rewards - Báo cáo hàng ngày*", ""]
    lines.append(f"📧 *Email:* `{ACCOUNT_NAME or 'N/A'}`")
    if points is not None:
        lines.append(f"💰 *Điểm hiện tại:* *{points:,}*")
        lines.append(f"🔎 *Nguồn:* {esc_md(tier)}")
    else:
        lines.append("❌ *Lỗi:* không lấy được điểm")
        if error:
            lines.append(f"⚠️ {esc_md(str(error)[:300])}")
    lines.append(f"🕒 *Thời gian chạy:* {started:%d/%m/%Y %H:%M:%S} (GMT+7)")

    if not TELEGRAM_BOT_TOKEN or not ADMIN_CHAT_ID:
        log("Thieu TELEGRAM_BOT_TOKEN/ADMIN_CHAT_ID, bo qua gui tin.")
        return
    try:
        r = requests.post(
            f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
            json={"chat_id": ADMIN_CHAT_ID, "text": "\n".join(lines),
                  "parse_mode": "Markdown"},
            timeout=30,
        )
        log(f"Telegram: HTTP {r.status_code}")
        if r.status_code != 200:
            log(r.text[:300])
    except Exception as exc:  # noqa: BLE001
        log(f"Gui Telegram that bai: {exc}")


# ----------------------------------------------------------------------------
# MAIN
# ----------------------------------------------------------------------------
def main():
    started = datetime.now(VN_TZ)
    points, tier, error = None, None, None

    try:
        required = {"ACCOUNT_NAME": ACCOUNT_NAME, "ACCOUNT_PASS": ACCOUNT_PASS,
                    "GMAIL_RECOVERY": GMAIL_RECOVERY, "GMAIL_APP_PASS": GMAIL_APP_PASS}
        missing = [k for k, v in required.items() if not v]
        if missing:
            raise RuntimeError("Thieu bien moi truong: " + ", ".join(missing))

        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--disable-blink-features=AutomationControlled",
                      "--no-sandbox", "--disable-dev-shm-usage"],
            )
            try:
                ctx = browser.new_context(viewport={"width": 1366, "height": 768},
                                          locale="en-US")
                page = ctx.new_page()
                page.set_default_timeout(30000)
                try:
                    login(page)
                    points, tier = scrape_points(page)
                    if points is None:
                        error = "Ca 5 tang deu that bai (xem debug.png)."
                except Exception:
                    safe_screenshot(page, "debug.png")
                    raise
            finally:
                browser.close()
    except Exception as exc:  # noqa: BLE001
        traceback.print_exc()
        error = f"{type(exc).__name__}: {exc}"

    send_telegram(points, tier, error, started)
    sys.exit(0 if points is not None else 1)


if __name__ == "__main__":
    main()
