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
ACCOUNT_NAMES = os.environ.get("ACCOUNT_NAMES", "")  # nhieu email, cach nhau boi dau phay
ACCOUNT_PASS = os.environ.get("ACCOUNT_PASS", "")    # mat khau chung cho tat ca tai khoan
GMAIL_RECOVERY = os.environ.get("GMAIL_RECOVERY", "").strip()
GMAIL_APP_PASS = os.environ.get("GMAIL_APP_PASS", "").replace(" ", "")
TELEGRAM_BOT_TOKEN = os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()
ADMIN_CHAT_ID = os.environ.get("ADMIN_CHAT_ID", "").strip()
HEADLESS = os.environ.get("HEADLESS", "1").strip().lower() not in ("0", "false", "no")
try:  # so lan thu lai cho moi tai khoan bi loi (mac dinh 1)
    MAX_RETRIES = max(0, int(os.environ.get("MAX_RETRIES", "1")))
except ValueError:
    MAX_RETRIES = 1

LOGIN_URL = "https://login.live.com/"
DASHBOARD_URL = "https://rewards.bing.com/dashboard"
API_URL = "https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest"
AUTH_HOSTS = ("login.live.com", "login.microsoftonline.com", "account.live.com")
OTP_MAX_AGE_SECONDS = 180  # chi lay email trong 3 phut gan nhat
VN_TZ = timezone(timedelta(hours=7))
ACCOUNT_DELAY = 5  # giay nghi giua cac tai khoan

PWD_SEL = 'input[name="passwd"], input[type="password"]'
OTP_SEL = ('input[name="otc"], #idTxtBx_SAOTCC_OTC, input[id^="codeEntry"], '
           'input[autocomplete="one-time-code"]')
PROOF_SEL = 'input[name="proof-confirmation-email-input"], #proof-confirmation-email-input'
USE_PWD_RE = re.compile(
    r"Use your password|Use my password|Sử dụng mật khẩu của bạn|Dùng mật khẩu", re.I)
SKIP_RE = re.compile(r"Skip for now|Maybe later|Not now|Bỏ qua|Để sau|Lúc khác", re.I)
SEND_CODE_RE = re.compile(r"Send code|Get code|Gửi mã|Nhận mã", re.I)
OTHER_WAYS_RE = re.compile(r"Other ways to sign in|Sign in another way|Đăng nhập cách khác|"
                           r"Cách khác để đăng nhập", re.I)
SEND_FAILED_RE = re.compile(r"couldn.t send the code|không thể gửi mã|try again later", re.I)


def parse_accounts(raw):
    """Tach chuoi 'a@x.com, b@y.com,c@z.com' thanh list email (bo khoang trang,
    bo muc rong, bo trung lap nhung giu nguyen thu tu)."""
    seen, result = set(), []
    for item in re.split(r"[,\n;]+", raw or ""):
        mail = item.strip().strip("\"'")
        if mail and mail.lower() not in seen:
            seen.add(mail.lower())
            result.append(mail)
    return result


def mask_email(mail):
    """Rut gon email de in log (khong lo day du dia chi)."""
    name, _, domain = mail.partition("@")
    return f"{name[:3]}***@{domain}" if domain else mail


class FatalLoginError(RuntimeError):
    """Loi khong nen thu lai (sai email/mat khau, tai khoan bi khoa...)."""


# Cac ma OTP da dung trong phien chay nay - tranh acc sau lay lai ma cua acc truoc
USED_OTP_CODES = set()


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


def scan_folder(imap, folder, since_ts):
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
        if age > OTP_MAX_AGE_SECONDS:  # chi lay email trong 3 phut gan nhat
            continue
        # Chi nhan email gui SAU khi acc hien tai bat dau dang nhap (du phong lech dong ho 30s)
        if sent.timestamp() < since_ts - 30:
            continue
        subject = str(make_header(decode_header(msg.get("Subject", ""))))
        code = extract_code(subject + "\n" + message_text(msg))
        if not code:
            continue
        if code in USED_OTP_CODES:  # ma cua acc truoc -> bo qua
            imap.store(mid, "+FLAGS", "\\Seen")
            continue
        imap.store(mid, "+FLAGS", "\\Seen")
        USED_OTP_CODES.add(code)
        log(f"Tim thay OTP trong email ({int(age)}s truoc).")
        return code
    return None


_SPAM_FOLDER = None  # cache ten thu muc Spam (tim 1 lan / phien chay)
LIST_RE = re.compile(rb'\((?P<flags>[^)]*)\)\s+(?:"[^"]*"|NIL)\s+(?P<name>.+)$')


def find_spam_folder(imap):
    """Tim thu muc Spam theo co \\Junk (ten thu muc bi dich theo ngon ngu Gmail,
    vd '[Gmail]/Thư rác', '[Google Mail]/Spam'...). Du phong '[Gmail]/Spam'."""
    global _SPAM_FOLDER
    if _SPAM_FOLDER:
        return _SPAM_FOLDER
    try:
        typ, data = imap.list()
        if typ == "OK":
            for line in data or []:
                if not isinstance(line, bytes):
                    continue
                m = LIST_RE.search(line)
                if m and b"\\junk" in m.group("flags").lower():
                    _SPAM_FOLDER = m.group("name").decode("utf-8", "replace").strip().strip('"')
                    break
    except Exception as exc:  # noqa: BLE001
        log(f"Khong liet ke duoc thu muc IMAP: {exc}")
    _SPAM_FOLDER = _SPAM_FOLDER or "[Gmail]/Spam"
    return _SPAM_FOLDER


def scan_mailbox(since_ts):
    imap = imaplib.IMAP4_SSL("imap.gmail.com", timeout=30)
    try:
        imap.login(GMAIL_RECOVERY, GMAIL_APP_PASS)
        for folder in ("INBOX", find_spam_folder(imap)):
            code = scan_folder(imap, folder, since_ts)
            if code:
                return code
        return None
    finally:
        try:
            imap.logout()
        except Exception:  # noqa: BLE001
            pass


def fetch_otp(since_ts, timeout=120):
    log("Dang cho OTP tu Gmail...")
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            code = scan_mailbox(since_ts)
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


EMAIL_SEL = 'input[type="email"], input[name="loginfmt"], #i0116'
EMAIL_LABEL_RE = re.compile(
    r"Email or phone|Email, phone|Email hoặc số điện thoại|Email hoặc điện thoại|"
    r"Email, điện thoại", re.I)
COOKIE_RE = re.compile(
    r"^\s*(Accept all|Accept|Chấp nhận tất cả|Chấp nhận|Đồng ý|I agree|Agree)\s*$", re.I)
NEXT_RE = re.compile(r"^\s*(Next|Tiếp theo|Tiếp)\s*$", re.I)


def dismiss_cookie_banner(page):
    """Dong banner Cookie/Consent neu dang che o nhap lieu."""
    closed = False
    # Banner cookie chuan cua Microsoft (WCP consent)
    for sel in ("#wcpConsentBannerCtrl button", "#onetrust-accept-btn-handler",
                "button#acceptAll", "[id*='cookie' i] button", "[class*='cookie' i] button"):
        try:
            for btn in page.locator(sel).all()[:6]:
                if btn.is_visible() and COOKIE_RE.search(btn.inner_text() or ""):
                    btn.click(timeout=2000)
                    closed = True
                    break
        except Exception:  # noqa: BLE001
            pass
        if closed:
            break
    # Du phong: nut co text Accept / Chap nhan
    if not closed:
        try:
            btn = page.get_by_role("button", name=COOKIE_RE).first
            if btn.is_visible():
                btn.click(timeout=2000)
                closed = True
        except Exception:  # noqa: BLE001
            pass
    if closed:
        log("Da dong banner Cookie.")
        page.wait_for_timeout(500)
    return closed


def wake_dom(page):
    """Danh thuc DOM khi trang bi ket/cham: click vao khoang trang + Tab."""
    try:
        page.wait_for_load_state("domcontentloaded", timeout=5000)
    except Exception:  # noqa: BLE001
        pass
    try:
        page.locator("body").click(position={"x": 5, "y": 5}, timeout=2000, force=True)
    except Exception:  # noqa: BLE001
        try:
            page.mouse.click(5, 5)
        except Exception:  # noqa: BLE001
            pass
    try:
        page.keyboard.press("Tab")
    except Exception:  # noqa: BLE001
        pass
    page.wait_for_timeout(500)


def find_email_input(page):
    """Tim o nhap email: selector da nang -> placeholder/label -> trong iframe."""
    candidates = [
        page.locator(EMAIL_SEL).first,
        page.get_by_placeholder(EMAIL_LABEL_RE).first,
        page.get_by_label(EMAIL_LABEL_RE).first,
    ]
    for frame in page.frames:
        if frame != page.main_frame:
            candidates.append(frame.locator(EMAIL_SEL).first)
    for loc in candidates:
        try:
            if loc.is_visible():
                return loc
        except Exception:  # noqa: BLE001
            pass
    return None


def enter_email(page, account):
    """Cho o email xuat hien (co co che danh thuc/reload) roi dien + Enter."""
    page.wait_for_load_state("domcontentloaded")
    email_box = None
    deadline = time.time() + 75
    attempt = 0
    while time.time() < deadline:
        attempt += 1
        dismiss_cookie_banner(page)

        # Uu tien: page.locator(...).first
        primary = page.locator(EMAIL_SEL).first
        try:
            primary.wait_for(state="visible", timeout=6000)
            email_box = primary
            break
        except Exception:  # noqa: BLE001
            pass

        email_box = find_email_input(page)
        if email_box is not None:
            break

        log(f"Chua thay o email (lan {attempt}) - url={page.url} - danh thuc DOM...")
        wake_dom(page)
        if attempt % 3 == 0:
            log("Tai lai trang dang nhap...")
            try:
                page.goto(LOGIN_URL, wait_until="domcontentloaded")
            except Exception as exc:  # noqa: BLE001
                log(f"Reload loi: {exc}")

    if email_box is None:
        try:
            title = page.title()
        except Exception:  # noqa: BLE001
            title = "?"
        raise RuntimeError(f"Khong tim thay o nhap Email (url={page.url}, title={title}).")

    log("Dien email...")
    dismiss_cookie_banner(page)
    try:
        email_box.click(timeout=5000)
    except Exception:  # noqa: BLE001
        wake_dom(page)
        try:
            email_box.click(timeout=5000, force=True)
        except Exception:  # noqa: BLE001
            pass
    try:
        email_box.fill(account, timeout=8000)
    except Exception:  # noqa: BLE001
        log("fill() loi, chuyen sang go phim...")
        try:
            email_box.press("Control+A")
        except Exception:  # noqa: BLE001
            pass
        page.keyboard.type(account, delay=60)

    # Kiem tra gia tri da vao o nhap chua
    try:
        if email_box.input_value(timeout=2000).strip().lower() != account.lower():
            email_box.fill("")
            page.keyboard.type(account, delay=60)
    except Exception:  # noqa: BLE001
        pass

    page.keyboard.press("Enter")

    # Neu Enter khong chuyen trang thi bam nut Next
    page.wait_for_timeout(2000)
    try:
        if find_email_input(page) is not None and not visible(page, "#usernameError"):
            nxt = page.locator('#idSIButton9, input[type="submit"], button[type="submit"]').first
            if nxt.is_visible():
                nxt.click(timeout=3000)
            else:
                click_text(page, NEXT_RE)
    except Exception:  # noqa: BLE001
        pass


YES_RE = re.compile(r"^\s*(Yes|Có|Đồng ý)\s*$", re.I)
STAY_TITLE_RE = re.compile(
    r"Stay signed in\??|Duy trì đăng nhập|Giữ trạng thái đăng nhập|Giữ đăng nhập", re.I)
YES_BTN_SEL = ('#acceptButton, #idSIButton9, input[type="submit"][value="Yes"], '
               'button:has-text("Yes"), button:has-text("Có")')
REWARDS_HOSTS = ("rewards.bing.com", "rewards.microsoft.com")


def is_stay_signed_in_page(page):
    """Nhan dien trang 'Stay signed in?' / 'Duy tri dang nhap?'."""
    try:
        if page.locator("#KmsiCheckboxField, input[name='DontShowAgain'], #kmsiTitle").first.is_visible():
            return True
    except Exception:  # noqa: BLE001
        pass
    try:
        if page.get_by_role("heading", name=STAY_TITLE_RE).first.is_visible():
            return True
    except Exception:  # noqa: BLE001
        pass
    try:
        return bool(STAY_TITLE_RE.search(page.inner_text("body", timeout=2000)[:1500]))
    except Exception:  # noqa: BLE001
        return False


def click_yes(page):
    """Bam nut 'Yes' (ID #acceptButton / #idSIButton9 / button 'Yes')."""
    try:
        btn = page.get_by_role("button", name=YES_RE).first
        if btn.is_visible():
            btn.click(timeout=4000)
            return True
    except Exception:  # noqa: BLE001
        pass
    try:
        for btn in page.locator(YES_BTN_SEL).all()[:6]:
            if btn.is_visible():
                btn.click(timeout=4000)
                return True
    except Exception:  # noqa: BLE001
        pass
    return False


def finish_stay_signed_in(page):
    """Bam 'Yes' o trang 'Stay signed in?' roi cho chuyen huong."""
    log("Trang 'Stay signed in?' -> bam 'Yes'...")
    if not click_yes(page):
        log("Khong bam duoc nut Yes, thu nhan Enter...")
        page.keyboard.press("Enter")
    try:
        page.wait_for_load_state("domcontentloaded", timeout=10000)
    except Exception:  # noqa: BLE001
        pass
    # Doi toi da ~15s de roi khoi trang dang nhap (khong bat buoc)
    for _ in range(15):
        if not any(h in urlparse(page.url).netloc for h in AUTH_HOSTS):
            break
        page.wait_for_timeout(1000)
    log(f"Dang nhap thanh cong -> {urlparse(page.url).netloc}")


def click_generic_buttons(page):
    """Trang dung yen: thu bam Yes / Next / Accept / Skip."""
    if click_yes(page):
        log("Trang dung yen -> da bam 'Yes'.")
        return True
    if click_text(page, NEXT_RE):
        log("Trang dung yen -> da bam 'Next'.")
        return True
    if dismiss_cookie_banner(page) or click_text(page, COOKIE_RE):
        log("Trang dung yen -> da bam 'Accept'.")
        return True
    if click_text(page, SKIP_RE):
        log("Trang dung yen -> da bam 'Skip'.")
        return True
    return False


PROOF_BTN_RE = re.compile(
    r"^\s*(Send code|Get code|Send|Next|Verify|Gửi mã|Nhận mã|Gửi|Tiếp theo|Tiếp|Xác minh)\s*$", re.I)
PROOF_SUBMIT_SEL = ('[data-testid="primaryButton"], #iSelectProofAction, #idSubmit_SAOTCS_SendCode, '
                    'button[type="submit"], input[type="submit"]')
ERROR_SEL = ('[role="alert"], [aria-live="assertive"], [id*="error" i], [class*="error" i], '
             '[data-testid*="error" i]')
MASKED_EMAIL_RE = re.compile(r"([A-Za-z0-9._%+-]{1,6})\*{2,}@([A-Za-z0-9.*-]+\.[A-Za-z]{2,})")


def page_error_text(page):
    """Lay noi dung thong bao loi dang hien tren trang (neu co)."""
    texts = []
    try:
        for loc in page.locator(ERROR_SEL).all()[:10]:
            try:
                if loc.is_visible():
                    t = " ".join(loc.inner_text(timeout=1000).split())
                    if t and len(t) < 400 and t not in texts:
                        texts.append(t)
            except Exception:  # noqa: BLE001
                pass
    except Exception:  # noqa: BLE001
        pass
    return " | ".join(texts)[:300]


def recovery_hint_mismatch(page):
    """Neu trang hien email bi che (vd 'jo*****@gmail.com') ma khong khop GMAIL_RECOVERY
    -> tra ve chuoi goi y do; khop / khong tim thay -> None."""
    try:
        body = page.inner_text("body", timeout=3000)
    except Exception:  # noqa: BLE001
        return None
    hints = MASKED_EMAIL_RE.findall(body)
    if not hints:
        return None
    rec_name, _, rec_domain = GMAIL_RECOVERY.lower().partition("@")
    for prefix, domain in hints:
        dom_ok = "*" in domain or domain.lower() == rec_domain
        if rec_name.startswith(prefix.lower()) and dom_ok:
            return None  # co it nhat 1 goi y khop
    prefix, domain = hints[0]
    return f"{prefix}***@{domain}"


def click_proof_submit(page):
    """Bam nut gui ma (Send code / Next...). Tra ve True neu bam duoc."""
    for role in ("button", "link"):
        try:
            loc = page.get_by_role(role, name=PROOF_BTN_RE).first
            if loc.is_visible() and loc.is_enabled():
                loc.click(timeout=4000)
                return True
        except Exception:  # noqa: BLE001
            pass
    try:
        for btn in page.locator(PROOF_SUBMIT_SEL).all()[:6]:
            if btn.is_visible() and btn.is_enabled():
                btn.click(timeout=4000)
                return True
    except Exception:  # noqa: BLE001
        pass
    return False


def submit_recovery_email(page):
    """Trang 'Verify your email': dien email khoi phuc -> bam 'Send code' -> cho trang chuyen.
    Tra ve (True, "") neu da qua buoc nay, (False, loi) neu trang khong chuyen."""
    mismatch = recovery_hint_mismatch(page)
    if mismatch:
        raise FatalLoginError(
            f"Email khoi phuc cua tai khoan la {mismatch}, khong khop GMAIL_RECOVERY.")

    baseline_err = page_error_text(page)  # chu "loi" co san tu truoc -> khong tinh
    box = page.locator(PROOF_SEL).first
    try:
        box.click(timeout=4000)
        box.fill(GMAIL_RECOVERY, timeout=5000)
        if box.input_value(timeout=2000).strip().lower() != GMAIL_RECOVERY.lower():
            raise ValueError("fill khong an")
    except Exception:  # noqa: BLE001
        # Go tung phim de kich hoat su kien cua React (nut Send code moi duoc bat)
        try:
            box.fill("")
        except Exception:  # noqa: BLE001
            pass
        page.keyboard.type(GMAIL_RECOVERY, delay=50)
    page.wait_for_timeout(500)

    if click_proof_submit(page):
        log("Da bam nut gui ma.")
    else:
        log("Khong thay nut gui ma -> nhan Enter.")
        try:
            box.press("Enter")
        except Exception:  # noqa: BLE001
            page.keyboard.press("Enter")

    # Cho toi da 20s: o OTP hien ra hoac o email khoi phuc bien mat
    for _ in range(20):
        page.wait_for_timeout(1000)
        if visible(page, OTP_SEL) or not visible(page, PROOF_SEL):
            return True, ""
        err = page_error_text(page)
        if err and err != baseline_err:
            return False, err
    return False, page_error_text(page)


def switch_to_password(page):
    """Tu trang 'Verify your email' / 'Enter code' chuyen sang dang nhap bang mat khau:
    'Other ways to sign in' -> 'Use your password'. Tra ve True neu da bam duoc."""
    if not ACCOUNT_PASS:
        return False
    if click_text(page, USE_PWD_RE):  # co trang hien san nut nay
        return True
    if not click_text(page, OTHER_WAYS_RE):
        return False
    log("Da bam 'Other ways to sign in'.")
    for _ in range(8):  # cho danh sach phuong thuc hien ra
        page.wait_for_timeout(1000)
        if click_text(page, USE_PWD_RE):
            return True
        if visible(page, PWD_SEL):
            return True
    return False


def login(page, account):
    """Dang nhap 1 tai khoan. Mat khau (ACCOUNT_PASS) va Gmail khoi phuc
    (GMAIL_RECOVERY) dung chung cho moi tai khoan."""
    log(f"Mo trang dang nhap Microsoft cho {mask_email(account)}...")
    # Moc thoi gian: chi chap nhan OTP gui SAU thoi diem nay (tranh nham OTP cua acc truoc)
    login_started = time.time()
    page.goto(LOGIN_URL, wait_until="domcontentloaded")
    enter_email(page, account)

    pwd_done = False       # chi la thong tin (tai khoan passwordless se khong bao gio nhap mat khau)
    otp_tries = 0
    other_clicks = 0
    email_retries = 0
    net_errors = 0
    proof_tries = 0
    pwd_switches = 0
    idle = 0
    last_url = ""
    start = time.time()

    while time.time() - start < 180:
        page.wait_for_timeout(2500)
        dismiss_cookie_banner(page)  # banner co the che nut/o nhap o bat ky buoc nao
        url = page.url
        host = urlparse(url).netloc
        if url != last_url:
            idle = 0
            last_url = url

        # --- Loi mang (trang chrome-error) / trang trong: tai lai, KHONG coi la thanh cong ---
        if url.startswith("chrome-error://") or not host:
            net_errors += 1
            if net_errors > 4:
                raise RuntimeError(f"Loi mang khi dang nhap (url: {url}).")
            log(f"Trang loi/trong ({url}) - tai lai (lan {net_errors})...")
            try:
                page.reload(wait_until="domcontentloaded")
            except Exception:  # noqa: BLE001
                pass
            continue

        # --- Tai khoan bi khoa / can xac minh thu cong -> dung luon ---
        if "account.live.com" in host and re.search(r"/Abuse\b", url, re.I):
            raise FatalLoginError(f"Tai khoan bi khoa/can xac minh thu cong (url: {url[:120]}).")

        # --- THANH CONG: da roi khoi trang dang nhap (vd rewards.bing.com) ---
        if any(h in host for h in REWARDS_HOSTS) or not any(h in host for h in AUTH_HOSTS):
            log(f"Dang nhap xong -> {host}")
            return

        for sel, label in (("#usernameError", "email"), ("#passwordError", "mat khau")):
            if visible(page, sel):
                detail = page.locator(sel).first.inner_text()[:200]
                raise FatalLoginError(f"Sai {label}: {detail}")

        # 1) Nhap OTP
        if visible(page, OTP_SEL):
            otp_tries += 1
            if otp_tries > 3:
                raise RuntimeError("Nhap OTP that bai nhieu lan.")
            code = fetch_otp(login_started)
            if not code:
                if not pwd_done and pwd_switches < 2 and switch_to_password(page):
                    pwd_switches += 1
                    log("Khong nhan duoc OTP -> chuyen sang dang nhap bang mat khau.")
                    idle = 0
                    continue
                raise RuntimeError("Khong lay duoc OTP tu Gmail (qua 3 phut/khong co email).")
            log("Dien OTP...")
            page.locator(OTP_SEL).first.click()
            page.keyboard.type(code, delay=80)
            page.keyboard.press("Enter")
            idle = 0
            continue

        # 2) 'Stay signed in?' / 'Duy tri dang nhap?' -> bam Yes -> THANH CONG
        #    (khong phu thuoc pwd_done, vi luong passwordless khong co buoc mat khau)
        if is_stay_signed_in_page(page):
            finish_stay_signed_in(page)
            return

        # 3) Xac nhan email khoi phuc (toi da 3 lan, tranh spam gui ma -> bi Microsoft chan)
        if visible(page, PROOF_SEL):
            # Uu tien mat khau: khong can Microsoft gui ma (hay bi tu choi/gioi han)
            if not pwd_done and pwd_switches < 2 and switch_to_password(page):
                pwd_switches += 1
                log("Trang 'Verify your email' -> chon 'Use your password' (khong can gui ma).")
                idle = 0
                continue
            proof_tries += 1
            log(f"Xac nhan email khoi phuc (lan {proof_tries}/3)...")
            ok, err = submit_recovery_email(page)
            if ok:
                log("Da gui ma ve email khoi phuc.")
            else:
                log(f"Trang khong chuyen sau khi gui email khoi phuc. Loi tren trang: {err or '(khong co)'}")
                safe_screenshot(page, f"debug_proof_{int(time.time())}.png")
                if SEND_FAILED_RE.search(err or ""):
                    # Thu lai chi lam nang them gioi han gui ma -> dung ngay
                    raise FatalLoginError(
                        "Microsoft tu choi gui ma ve email khoi phuc (gioi han so lan gui "
                        "hoac IP bi nghi ngo) va khong co lua chon dang nhap bang mat khau.")
                if proof_tries >= 3:
                    raise FatalLoginError(
                        "Ket o buoc xac nhan email khoi phuc: " + (err or "trang khong chuyen"))
            idle = 0
            continue

        # 4) Trang identity/confirm: chon email nhan ma / gui ma
        if "identity/confirm" in url or "proofs" in url:
            log("Trang identity/confirm - chon phuong thuc Email...")
            masked = re.compile(re.escape(GMAIL_RECOVERY[:2]) + r"\*+", re.I)
            if click_text(page, masked) or click_text(page, SEND_CODE_RE):
                idle = 0
                continue

        # 5) Nhap mat khau (neu tai khoan co yeu cau)
        if not pwd_done and visible(page, PWD_SEL):
            log("Nhap mat khau...")
            page.locator(PWD_SEL).first.fill(ACCOUNT_PASS)
            page.keyboard.press("Enter")
            pwd_done = True
            idle = 0
            continue

        # 6) Bo qua passkey / 'Skip for now' ...
        if click_text(page, SKIP_RE):
            log("Da bam 'Skip'.")
            idle = 0
            continue

        # 7) Trang 'Dang nhap cach khac' -> 'Use your password'
        if not pwd_done and not visible(page, PWD_SEL):
            if click_text(page, USE_PWD_RE):
                log("Da chon 'Use your password'.")
                idle = 0
                continue
            if other_clicks < 2 and click_text(
                    page, re.compile(r"Other ways to sign in|Đăng nhập cách khác", re.I)):
                other_clicks += 1
                idle = 0
                continue

        # 8) Trang dung yen: thu bam nut Yes / Next / Accept (khong con 'danh thuc DOM')
        idle += 1
        if idle >= 2:
            log(f"Trang dung yen ({idle} luot) - url={url}")
            if click_generic_buttons(page):
                idle = 0
                continue
        if idle >= 6 and email_retries < 2 and find_email_input(page) is not None:
            email_retries += 1
            log("Van o buoc email - nhap lai email...")
            enter_email(page, account)
            idle = 0

    try:
        heading = " ".join(page.locator("h1, [role='heading']").first.inner_text(timeout=2000).split())
    except Exception:  # noqa: BLE001
        heading = ""
    safe_screenshot(page, f"debug_timeout_{int(time.time())}.png")
    raise RuntimeError(f"Het thoi gian dang nhap (trang: '{heading[:80]}', "
                       f"url: {page.url.split('?')[0]}).")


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


def scrape_points(page, account, idx=1):
    log(f"Mo dashboard Rewards ({mask_email(account)})...")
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
    safe_screenshot(page, f"debug_{idx}.png")
    return None, None


# ----------------------------------------------------------------------------
# TELEGRAM
# ----------------------------------------------------------------------------
def esc_md(text):
    return re.sub(r"([_*`\[])", r"\\\1", str(text))


TG_MAX_LEN = 4000  # gioi han Telegram la 4096 ky tu/tin


def split_message(lines, limit=TG_MAX_LEN):
    """Ghep cac dong thanh nhieu tin <= limit ky tu (khong cat giua dong)."""
    chunks, cur = [], ""
    for line in lines:
        line = line[:limit]
        if cur and len(cur) + 1 + len(line) > limit:
            chunks.append(cur)
            cur = line
        else:
            cur = f"{cur}\n{line}" if cur else line
    if cur:
        chunks.append(cur)
    return chunks


def tg_post(text, markdown=True):
    payload = {"chat_id": ADMIN_CHAT_ID, "text": text, "disable_web_page_preview": True}
    if markdown:
        payload["parse_mode"] = "Markdown"
    for attempt in range(3):
        try:
            r = requests.post(f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage",
                              json=payload, timeout=30)
        except Exception as exc:  # noqa: BLE001
            log(f"Gui Telegram loi mang (lan {attempt + 1}): {exc}")
            time.sleep(3)
            continue
        if r.status_code == 429:  # bi gioi han toc do -> doi theo retry_after
            try:
                wait = int(r.json().get("parameters", {}).get("retry_after", 5))
            except Exception:  # noqa: BLE001
                wait = 5
            time.sleep(min(wait, 30))
            continue
        return r
    return None


def build_report(results, started):
    """Tao noi dung bao cao (list cac dong Markdown)."""
    lines = ["*🎁 Microsoft Rewards - Báo cáo hàng ngày*", ""]
    total = 0
    ok_count = 0
    for r in results:
        if r["points"] is not None:
            total += r["points"]
            ok_count += 1
            lines.append(f"👤 `{r['email']}` - *{r['points']:,}* điểm")
        else:
            lines.append(f"👤 `{r['email']}` - ❌ Lỗi")
            if r.get("error"):
                lines.append(f"    ⚠️ {esc_md(str(r['error'])[:160])}")
    lines.append("")
    accounts_txt = (f"{ok_count} tài khoản" if ok_count == len(results)
                    else f"{ok_count}/{len(results)} tài khoản")
    lines.append(f"💰 *Tổng cộng:* *{total:,}* điểm ({accounts_txt})")
    lines.append(f"🕒 *Thời gian chạy:* {started:%d/%m/%Y %H:%M:%S} (GMT+7)")
    run_url = github_run_url()
    if ok_count < len(results) and run_url:
        lines.append(f"🔗 [Xem log / ảnh debug]({run_url})")
    return lines


def github_run_url():
    server = os.environ.get("GITHUB_SERVER_URL")
    repo = os.environ.get("GITHUB_REPOSITORY")
    run_id = os.environ.get("GITHUB_RUN_ID")
    return f"{server}/{repo}/actions/runs/{run_id}" if server and repo and run_id else ""


def send_telegram(results, started):
    """Gui bao cao tong hop: danh sach 'Email - Diem' + dong Tong cong.
    Tu tach thanh nhieu tin neu qua dai; neu Telegram tu choi Markdown thi gui text thuong.
    results: list[dict(email, points, tier, error)]"""
    lines = build_report(results, started)
    if not TELEGRAM_BOT_TOKEN or not ADMIN_CHAT_ID:
        log("Thieu TELEGRAM_BOT_TOKEN/ADMIN_CHAT_ID, bo qua gui tin.")
        return
    for chunk in split_message(lines):
        r = tg_post(chunk, markdown=True)
        if r is not None and r.status_code == 400:
            log(f"Telegram tu choi Markdown ({r.text[:200]}) -> gui lai dang text thuong.")
            r = tg_post(re.sub(r"\\([_*`\[])", r"\1", chunk).replace("*", "").replace("`", ""),
                        markdown=False)
        if r is None:
            log("Gui Telegram that bai sau 3 lan thu.")
            continue
        log(f"Telegram: HTTP {r.status_code}")
        if r.status_code != 200:
            log(r.text[:300])


def write_step_summary(results):
    """Ghi bang ket qua vao trang tom tat cua GitHub Actions (email da duoc che)."""
    path = os.environ.get("GITHUB_STEP_SUMMARY")
    if not path:
        return
    rows = ["| # | Tai khoan | Diem | Tang | Loi |", "|---|---|---|---|---|"]
    for i, r in enumerate(results, 1):
        pts = f"{r['points']:,}" if r["points"] is not None else "❌"
        err = str(r.get("error") or "").replace("|", "\\|").replace("\n", " ")[:200]
        rows.append(f"| {i} | {mask_email(r['email'])} | {pts} | {r.get('tier') or ''} | {err} |")
    try:
        with open(path, "a", encoding="utf-8") as fh:
            fh.write("## Microsoft Rewards\n\n" + "\n".join(rows) + "\n")
    except Exception as exc:  # noqa: BLE001
        log(f"Khong ghi duoc step summary: {exc}")


# ----------------------------------------------------------------------------
# MAIN
# ----------------------------------------------------------------------------
def run_account(p, account, idx):  # idx: so thu tu hoac nhan (vd "2_retry1")
    """Chay day du 1 tai khoan trong 1 trinh duyet RIENG (cookie/session tach biet).
    Tra ve dict ket qua; khong bao gio nem exception ra ngoai."""
    result = {"email": account, "points": None, "tier": None, "error": None}
    browser = None
    page = None
    try:
        browser = p.chromium.launch(
            headless=HEADLESS,
            args=["--disable-blink-features=AutomationControlled",
                  "--no-sandbox", "--disable-dev-shm-usage"],
        )
        ctx = browser.new_context(viewport={"width": 1366, "height": 768}, locale="en-US")
        page = ctx.new_page()
        page.set_default_timeout(30000)

        login(page, account)
        points, tier = scrape_points(page, account, idx)
        result["points"], result["tier"] = points, tier
        if points is None:
            result["error"] = f"Ca 5 tang deu that bai (xem debug_{idx}.png)."
    except FatalLoginError as exc:
        result["error"] = str(exc)
        result["fatal"] = True
        if page is not None:
            safe_screenshot(page, f"debug_{idx}.png")
    except Exception as exc:  # noqa: BLE001
        traceback.print_exc()
        result["error"] = f"{type(exc).__name__}: {exc}"
        if page is not None:
            safe_screenshot(page, f"debug_{idx}.png")
    finally:
        if browser is not None:
            try:
                browser.close()
            except Exception:  # noqa: BLE001
                pass
    return result


def main():
    started = datetime.now(VN_TZ)
    results = []

    required = {"ACCOUNT_NAMES": ACCOUNT_NAMES, "ACCOUNT_PASS": ACCOUNT_PASS,
                "GMAIL_RECOVERY": GMAIL_RECOVERY, "GMAIL_APP_PASS": GMAIL_APP_PASS}
    missing = [k for k, v in required.items() if not v]
    accounts = parse_accounts(ACCOUNT_NAMES)

    if missing or not accounts:
        msg = ("Thieu bien moi truong: " + ", ".join(missing)) if missing \
            else "ACCOUNT_NAMES khong chua email hop le."
        log(msg)
        results.append({"email": "N/A", "points": None, "tier": None, "error": msg})
        send_telegram(results, started)
        sys.exit(1)

    log(f"Se kiem tra {len(accounts)} tai khoan: " + ", ".join(mask_email(a) for a in accounts))

    try:
        with sync_playwright() as p:
            for idx, account in enumerate(accounts, 1):
                log(f"===== [{idx}/{len(accounts)}] {mask_email(account)} =====")
                results.append(run_account(p, account, idx))

                # Nghi 5 giay giua cac tai khoan de tranh gui request qua don dap
                if idx < len(accounts):
                    log(f"Nghi {ACCOUNT_DELAY} giay truoc khi chuyen sang tai khoan tiep theo...")
                    time.sleep(ACCOUNT_DELAY)

            # Thu lai cac tai khoan loi tam thoi (timeout, OTP den cham, trang ket...)
            for attempt in range(1, MAX_RETRIES + 1):
                retry_idx = [i for i, r in enumerate(results)
                             if r["points"] is None and not r.get("fatal")]
                if not retry_idx:
                    break
                log(f"Thu lai lan {attempt} cho {len(retry_idx)} tai khoan loi (nghi 30 giay)...")
                time.sleep(30)
                for n, i in enumerate(retry_idx):
                    account = results[i]["email"]
                    log(f"===== [thu lai {attempt}] {mask_email(account)} =====")
                    res = run_account(p, account, f"{i + 1}_retry{attempt}")
                    if res["points"] is not None:
                        results[i] = res
                    else:  # giu loi moi nhat
                        results[i]["error"] = res["error"]
                        results[i]["fatal"] = res.get("fatal")
                    if n < len(retry_idx) - 1:
                        time.sleep(ACCOUNT_DELAY)
    except Exception as exc:  # noqa: BLE001  (loi nghiem trong: Playwright sap...)
        traceback.print_exc()
        done = {r["email"] for r in results}
        for account in accounts:
            if account not in done:
                results.append({"email": account, "points": None, "tier": None,
                                "error": f"{type(exc).__name__}: {exc}"})

    send_telegram(results, started)
    write_step_summary(results)
    sys.exit(0 if all(r["points"] is not None for r in results) else 1)


if __name__ == "__main__":
    main()
