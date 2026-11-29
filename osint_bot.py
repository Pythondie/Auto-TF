#!/usr/bin/env python3
"""Telegram bot OSINT co ban (thu dong) cho kiem thu bao mat HOP PHAP.

Chi thu thap thong tin cong khai: DNS, HTTP headers, chung chi SSL, du lieu Shodan da co san.
KHONG quet cong, KHONG gui payload tan cong. Chi quet muc tieu ban so huu / duoc uy quyen.

Lenh (chi chap nhan tu ADMIN_CHAT_ID):
  /scan <ten-mien | URL | IP>   Quet va tra ket qua
  /help                          Huong dan

Bien moi truong:
  OSINT_BOT_TOKEN       Token bot (mac dinh dung TELEGRAM_BOT_TOKEN)
  ADMIN_CHAT_ID         Chat ID duoc phep ra lenh (nhieu ID cach nhau dau phay)
  SHODAN_API_KEY        Tuy chon - lay thong tin mo tu Shodan
  ALLOWED_TARGETS       Tuy chon - pham vi uy quyen, vd "example.com,203.0.113.10".
                        Dat bien nay -> chi quet cac muc tieu (va ten mien con) trong danh sach.
  BOT_MODE              "drain"  : xu ly cac lenh dang cho roi thoat (hop chay theo lich)
                        "poll"   : chay lien tuc trong BOT_RUNTIME_MINUTES phut (mac dinh)
  BOT_RUNTIME_MINUTES   Thoi gian chay o che do poll (mac dinh 340)
  TELEGRAM_WEBHOOK_SECRET  Tuy chon - secret webhook cua web (mac dinh suy ra tu token, giong web/lib/telegram.js)

Bot dung chung token voi web (webhook /api/telegram/webhook: duyet thanh toan VIP, dang nhap thanh vien):
getUpdates khong chay duoc khi dang co webhook -> bot tam go webhook luc khoi dong va DAT LAI khi dung.
"""
import asyncio
import hashlib
import hmac
import html
import ipaddress
import logging
import os
import re
import signal
import socket
import ssl
from datetime import datetime, timezone
from urllib.parse import urlparse

import requests
from telegram import Update
from telegram.constants import ParseMode
from telegram.ext import Application, CommandHandler, ContextTypes, filters

# ----------------------------------------------------------------------------
# CAU HINH
# ----------------------------------------------------------------------------
BOT_TOKEN = (os.environ.get("OSINT_BOT_TOKEN") or os.environ.get("TELEGRAM_BOT_TOKEN") or "").strip()
ADMIN_IDS = [int(x) for x in re.split(r"[,\s]+", os.environ.get("ADMIN_CHAT_ID", "").strip())
             if re.fullmatch(r"-?\d+", x)]
SHODAN_API_KEY = os.environ.get("SHODAN_API_KEY", "").strip()
# Turso (tuy chon): ghi lich su quet vao bang tool_history -> hien trong "Kho du lieu" tren web
TURSO_URL = re.sub(r"^libsql://", "https://", os.environ.get("TURSO_DATABASE_URL", "").strip()).rstrip("/")
TURSO_TOKEN = os.environ.get("TURSO_AUTH_TOKEN", "").strip()
ALLOWED_TARGETS = [t.strip().lower().rstrip(".") for t in
                   os.environ.get("ALLOWED_TARGETS", "").split(",") if t.strip()]
BOT_MODE = os.environ.get("BOT_MODE", "poll").strip().lower()
try:
    BOT_RUNTIME_MINUTES = max(1, int(os.environ.get("BOT_RUNTIME_MINUTES", "340")))
except ValueError:
    BOT_RUNTIME_MINUTES = 340

TIMEOUT = 10
USER_AGENT = "Mozilla/5.0 (compatible; OSINT-Recon-Bot/1.0; authorized security testing)"
INTERESTING_HEADERS = ("Server", "X-Powered-By", "X-AspNet-Version", "X-AspNetMvc-Version",
                       "X-Generator", "Via", "X-Cache", "CF-Ray", "X-Amz-Cf-Id")
SECURITY_HEADERS = ("Strict-Transport-Security", "Content-Security-Policy", "X-Frame-Options",
                    "X-Content-Type-Options", "Referrer-Policy", "Permissions-Policy")
HOSTNAME_RE = re.compile(r"^(?=.{1,253}$)(?!-)[a-z0-9-]{1,63}(?<!-)(\.(?!-)[a-z0-9-]{1,63}(?<!-))*$")
TG_LIMIT = 4000

logging.basicConfig(format="%(asctime)s %(levelname)s %(name)s: %(message)s", level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)  # khong in URL chua token bot
log = logging.getLogger("osint_bot")

_scan_lock = asyncio.Lock()  # moi luc chi 1 lan quet


class TargetError(ValueError):
    """Muc tieu khong hop le / ngoai pham vi."""


# ----------------------------------------------------------------------------
# KIEM TRA MUC TIEU
# ----------------------------------------------------------------------------
def normalize_target(raw):
    """'https://Sub.Example.com:8443/x' -> ('sub.example.com', 8443 | None). Nem TargetError."""
    raw = (raw or "").strip()
    if not raw:
        raise TargetError("Thieu muc tieu. Vi du: /scan example.com")
    parsed = urlparse(raw if "://" in raw else f"//{raw}")
    host = (parsed.hostname or "").lower().rstrip(".")
    try:
        port = parsed.port
    except ValueError as exc:
        raise TargetError("Cong (port) khong hop le.") from exc
    if not host:
        raise TargetError("Khong doc duoc ten mien / IP.")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        try:
            host = host.encode("idna").decode("ascii")  # ten mien tieng Viet
        except UnicodeError as exc:
            raise TargetError("Ten mien khong hop le.") from exc
        if not HOSTNAME_RE.match(host) or "." not in host:
            raise TargetError("Ten mien khong hop le.")
    return host, port


def in_scope(host):
    """True neu khong gioi han pham vi, hoac host (hoac ten mien cha) nam trong ALLOWED_TARGETS."""
    if not ALLOWED_TARGETS:
        return True
    return any(host == t or host.endswith("." + t) for t in ALLOWED_TARGETS)


def is_public_ip(ip):
    addr = ipaddress.ip_address(ip)
    return addr.is_global and not addr.is_multicast


# ----------------------------------------------------------------------------
# CAC BUOC OSINT
# ----------------------------------------------------------------------------
def resolve_ips(host):
    """socket: lay danh sach IPv4/IPv6 + reverse DNS cua IP dau tien."""
    infos = socket.getaddrinfo(host, None, proto=socket.IPPROTO_TCP)
    ips = list(dict.fromkeys(info[4][0] for info in infos))
    ips.sort(key=lambda ip: ":" in ip)  # IPv4 truoc
    rdns = None
    try:
        rdns = socket.gethostbyaddr(ips[0])[0]
    except (socket.herror, socket.gaierror, OSError):
        pass
    return {"ips": ips, "reverse_dns": rdns}


def fetch_headers(host, port=None):
    """requests: thu HTTPS roi HTTP; lay status, chuoi chuyen huong, header dang chu y."""
    errors = []
    for scheme in ("https", "http"):
        netloc = f"{host}:{port}" if port else host
        url = f"{scheme}://{netloc}/"
        try:
            resp = requests.get(url, timeout=TIMEOUT, allow_redirects=True, stream=True,
                                headers={"User-Agent": USER_AGENT})
            resp.close()  # khong tai body
        except requests.exceptions.SSLError as exc:
            errors.append(f"{scheme.upper()}: loi SSL ({type(exc).__name__})")
            continue
        except requests.RequestException as exc:
            errors.append(f"{scheme.upper()}: {type(exc).__name__}")
            continue
        hdrs = resp.headers
        return {
            "url": url,
            "final_url": resp.url,
            "status": resp.status_code,
            "redirects": [r.status_code for r in resp.history],
            "interesting": {h: hdrs[h] for h in INTERESTING_HEADERS if h in hdrs},
            "security_present": [h for h in SECURITY_HEADERS if h in hdrs],
            "security_missing": [h for h in SECURITY_HEADERS if h not in hdrs],
            "errors": errors,
        }
    return {"errors": errors or ["Khong ket noi duoc HTTP/HTTPS"]}


def _name(rdn_seq):
    """Chuyen subject/issuer cua getpeercert() thanh dict."""
    out = {}
    for rdn in rdn_seq or ():
        for key, value in rdn:
            out[key] = value
    return out


def check_ssl(host, port=None):
    """ssl: bat tay TLS (co xac thuc), doc chung chi -> ngay het han, issuer, SAN, TLS version."""
    port = port or 443
    ctx = ssl.create_default_context()
    try:
        with socket.create_connection((host, port), timeout=TIMEOUT) as sock:
            with ctx.wrap_socket(sock, server_hostname=host) as tls:
                cert = tls.getpeercert()
                version = tls.version()
                cipher = tls.cipher()[0] if tls.cipher() else None
    except ssl.SSLCertVerificationError as exc:
        return {"valid": False, "error": f"Chung chi KHONG hop le: {exc.verify_message}"}
    except (ssl.SSLError, OSError) as exc:
        return {"valid": False, "error": f"Khong bat tay TLS duoc ({type(exc).__name__}: {exc})"}

    not_after = datetime.fromtimestamp(ssl.cert_time_to_seconds(cert["notAfter"]), timezone.utc)
    not_before = datetime.fromtimestamp(ssl.cert_time_to_seconds(cert["notBefore"]), timezone.utc)
    days_left = (not_after - datetime.now(timezone.utc)).days
    san = [v for k, v in cert.get("subjectAltName", ()) if k == "DNS"]
    return {
        "valid": True,
        "subject": _name(cert.get("subject")).get("commonName"),
        "issuer": _name(cert.get("issuer")).get("organizationName")
                  or _name(cert.get("issuer")).get("commonName"),
        "not_before": not_before,
        "not_after": not_after,
        "days_left": days_left,
        "san": san,
        "tls_version": version,
        "cipher": cipher,
    }


def shodan_lookup(ip):
    """Shodan host API (chi doc du lieu Shodan da thu thap; khong kich hoat quet moi)."""
    if not SHODAN_API_KEY:
        return None
    try:
        resp = requests.get(f"https://api.shodan.io/shodan/host/{ip}",
                            params={"key": SHODAN_API_KEY, "minify": "true"}, timeout=15)
    except requests.RequestException as exc:
        return {"error": f"Loi ket noi Shodan: {type(exc).__name__}"}
    if resp.status_code == 404:
        return {"error": "Shodan chua co du lieu cho IP nay."}
    if resp.status_code in (401, 403):
        return {"error": "SHODAN_API_KEY khong hop le / goi khong du quyen."}
    if resp.status_code == 429:
        return {"error": "Shodan gioi han toc do, thu lai sau."}
    if resp.status_code != 200:
        return {"error": f"Shodan tra ve HTTP {resp.status_code}."}
    data = resp.json()
    return {
        "org": data.get("org"), "isp": data.get("isp"), "asn": data.get("asn"),
        "country": data.get("country_name"), "city": data.get("city"), "os": data.get("os"),
        "ports": sorted(data.get("ports") or []),
        "hostnames": (data.get("hostnames") or [])[:5],
        "vulns": sorted(data.get("vulns") or []),
        "last_update": data.get("last_update"),
    }


def perform_osint(target):
    """Chay toan bo cac buoc OSINT cho 1 muc tieu, tra ve dict ket qua (dong bo)."""
    host, port = normalize_target(target)
    if not in_scope(host):
        raise TargetError(f"{host} nam NGOAI pham vi duoc uy quyen (ALLOWED_TARGETS).")

    result = {"target": host, "port": port, "time": datetime.now(timezone.utc)}
    try:
        result["dns"] = resolve_ips(host)
    except socket.gaierror as exc:
        raise TargetError(f"Khong phan giai duoc {host}: {exc.strerror or exc}") from exc

    ips = result["dns"]["ips"]
    private = [ip for ip in ips if not is_public_ip(ip)]
    if private:
        # Chan quet mang noi bo / metadata cua runner (vd 169.254.169.254)
        raise TargetError(f"{host} tro toi IP khong cong khai ({', '.join(private)}) - tu choi quet.")

    result["http"] = fetch_headers(host, port)
    result["ssl"] = check_ssl(host, port)
    result["shodan"] = shodan_lookup(ips[0]) if SHODAN_API_KEY else None
    return result


# ----------------------------------------------------------------------------
# DINH DANG KET QUA (HTML cua Telegram)
# ----------------------------------------------------------------------------
def e(value):
    return html.escape(str(value), quote=False)


def format_report(r):
    lines = [f"🔎 <b>OSINT: {e(r['target'])}</b>" + (f":{r['port']}" if r.get("port") else ""),
             f"🕒 {r['time']:%d/%m/%Y %H:%M} UTC", ""]

    dns = r["dns"]
    lines.append("🌐 <b>DNS</b>")
    lines.append(f"• IP: <code>{e(', '.join(dns['ips'][:6]))}</code>"
                 + (f" (+{len(dns['ips']) - 6})" if len(dns["ips"]) > 6 else ""))
    if dns.get("reverse_dns"):
        lines.append(f"• Reverse DNS: <code>{e(dns['reverse_dns'])}</code>")
    lines.append("")

    http = r["http"]
    lines.append("📨 <b>HTTP</b>")
    if "status" in http:
        chain = " → ".join(str(c) for c in http["redirects"] + [http["status"]])
        lines.append(f"• {e(http['url'])} → {e(chain)}")
        if http["final_url"].rstrip("/") != http["url"].rstrip("/"):
            lines.append(f"• URL cuối: {e(http['final_url'])}")
        if http["interesting"]:
            for k, v in http["interesting"].items():
                lines.append(f"• {e(k)}: <code>{e(v[:120])}</code>")
        else:
            lines.append("• Không lộ Server / X-Powered-By ✅")
        if http["security_missing"]:
            lines.append(f"• ⚠️ Thiếu header bảo mật: {e(', '.join(http['security_missing']))}")
        else:
            lines.append("• Đủ các header bảo mật phổ biến ✅")
    for err in http.get("errors", []):
        lines.append(f"• ⚠️ {e(err)}")
    lines.append("")

    s = r["ssl"]
    lines.append("🔒 <b>SSL/TLS</b>")
    if s.get("valid"):
        icon = "🟢" if s["days_left"] > 30 else ("🟡" if s["days_left"] > 7 else "🔴")
        lines.append(f"• Hết hạn: {s['not_after']:%d/%m/%Y} ({icon} còn {s['days_left']} ngày)")
        lines.append(f"• Cấp bởi: {e(s['issuer'])} | CN: <code>{e(s['subject'])}</code>")
        lines.append(f"• {e(s['tls_version'])} / <code>{e(s['cipher'])}</code>")
        if s["san"]:
            more = f" (+{len(s['san']) - 5})" if len(s["san"]) > 5 else ""
            lines.append(f"• SAN: <code>{e(', '.join(s['san'][:5]))}</code>{more}")
    else:
        lines.append(f"• 🔴 {e(s.get('error'))}")
    lines.append("")

    sh = r.get("shodan")
    lines.append("🛰️ <b>Shodan</b>")
    if sh is None:
        lines.append("• Bỏ qua (chưa đặt SHODAN_API_KEY)")
    elif "error" in sh:
        lines.append(f"• {e(sh['error'])}")
    else:
        org = " / ".join(str(x) for x in (sh["org"], sh["isp"], sh["asn"]) if x)
        if org:
            lines.append(f"• Tổ chức: {e(org)}")
        loc = ", ".join(str(x) for x in (sh["city"], sh["country"]) if x)
        if loc:
            lines.append(f"• Vị trí: {e(loc)}")
        if sh["os"]:
            lines.append(f"• OS: {e(sh['os'])}")
        lines.append(f"• Cổng mở (theo Shodan): <code>{e(', '.join(map(str, sh['ports'])) or 'không có')}</code>")
        if sh["hostnames"]:
            lines.append(f"• Hostnames: <code>{e(', '.join(sh['hostnames']))}</code>")
        if sh["vulns"]:
            more = f" (+{len(sh['vulns']) - 10})" if len(sh["vulns"]) > 10 else ""
            lines.append(f"• ⚠️ CVE: <code>{e(', '.join(sh['vulns'][:10]))}</code>{more}")
        if sh["last_update"]:
            lines.append(f"• Cập nhật: {e(str(sh['last_update'])[:10])}")
    return "\n".join(lines)


def split_message(text, limit=TG_LIMIT):
    chunks, cur = [], ""
    for line in text.split("\n"):
        if cur and len(cur) + len(line) + 1 > limit:
            chunks.append(cur)
            cur = line
        else:
            cur = f"{cur}\n{line}" if cur else line
    if cur:
        chunks.append(cur)
    return chunks


# ----------------------------------------------------------------------------
# TELEGRAM HANDLERS
# ----------------------------------------------------------------------------
HELP_TEXT = (
    "🛡️ <b>OSINT Bot</b> - thu thập thông tin công khai (thụ động)\n\n"
    "<code>/scan example.com</code>\n<code>/scan https://example.com:8443</code>\n"
    "<code>/scan 203.0.113.10</code>\n\n"
    "Các bước: DNS → HTTP headers → chứng chỉ SSL → Shodan (nếu có API key).\n"
    "⚖️ Chỉ quét hệ thống bạn sở hữu hoặc được ủy quyền kiểm thử bằng văn bản."
)


async def cmd_help(update: Update, context: ContextTypes.DEFAULT_TYPE):
    scope = ("\n\n🎯 Phạm vi: " + ", ".join(ALLOWED_TARGETS)) if ALLOWED_TARGETS else ""
    await update.effective_message.reply_text(HELP_TEXT + e(scope), parse_mode=ParseMode.HTML)


# ----------------------------------------------------------------------------
# LUU LICH SU VAO TURSO (Hrana over HTTP, khong can them thu vien)
# ----------------------------------------------------------------------------
def _hrana(value):
    if value is None:
        return {"type": "null"}
    if isinstance(value, int):
        return {"type": "integer", "value": str(value)}
    return {"type": "text", "value": str(value)}


def scan_summary(result):
    """Tom tat ngan (<= 2000 ky tu) cho cot output."""
    parts = []
    ips = (result.get("dns") or {}).get("ips") or []
    if ips:
        parts.append("IP: " + ", ".join(ips[:4]))
    http = result.get("http") or {}
    if http.get("status"):
        parts.append(f"HTTP {http['status']}")
    server = (http.get("interesting") or {}).get("Server")
    if server:
        parts.append(f"Server: {server}")
    ssl_info = result.get("ssl") or {}
    if ssl_info.get("days_left") is not None:
        parts.append(f"SSL còn {ssl_info['days_left']} ngày")
    return " · ".join(parts)[:2000] or "Đã quét"


def save_history(target, output, ok):
    """Ghi 1 dong tool_history (tool='osint'). Loi -> chi ghi log, khong anh huong bot."""
    if not (TURSO_URL and TURSO_TOKEN):
        return
    now_ms = int(datetime.now(timezone.utc).timestamp() * 1000)
    row_id = f"osint_{now_ms}_{os.urandom(4).hex()}"
    stmts = [
        """CREATE TABLE IF NOT EXISTS tool_history (
            id TEXT PRIMARY KEY, tool TEXT NOT NULL, input TEXT NOT NULL,
            output TEXT NOT NULL DEFAULT '', meta TEXT NOT NULL DEFAULT '{}', created_at INTEGER NOT NULL)""",
        ("INSERT INTO tool_history (id, tool, input, output, meta, created_at) VALUES (?, 'osint', ?, ?, ?, ?) "
         "ON CONFLICT(id) DO NOTHING",
         [row_id, target[:500], output[:2000], '{"ok": %s, "source": "telegram"}' % ("true" if ok else "false"), now_ms]),
    ]
    requests_body = []
    for st in stmts:
        sql, args = (st, []) if isinstance(st, str) else st
        requests_body.append({"type": "execute", "stmt": {"sql": sql, "args": [_hrana(a) for a in args]}})
    requests_body.append({"type": "close"})
    try:
        resp = requests.post(f"{TURSO_URL}/v2/pipeline", json={"requests": requests_body},
                             headers={"Authorization": f"Bearer {TURSO_TOKEN}"}, timeout=TIMEOUT)
        resp.raise_for_status()
        errors = [r for r in resp.json().get("results", []) if r.get("type") == "error"]
        if errors:
            log.warning("Turso tu choi ghi lich su: %s", errors[0].get("error", {}).get("message", "")[:200])
    except (requests.RequestException, ValueError) as exc:
        log.warning("Khong ghi duoc lich su Turso: %s", type(exc).__name__)


async def cmd_scan(update: Update, context: ContextTypes.DEFAULT_TYPE):
    msg = update.effective_message
    if not context.args:
        await msg.reply_text("Cách dùng: /scan <tên miền | URL | IP>")
        return
    target = context.args[0]
    if _scan_lock.locked():
        await msg.reply_text("⏳ Đang có lượt quét khác, đợi chút rồi thử lại.")
        return
    async with _scan_lock:
        log.info("Scan requested: %s", target)
        status = await msg.reply_text(f"🔎 Đang quét {target} ...")
        summary, ok = "", False
        try:
            result = await asyncio.wait_for(asyncio.to_thread(perform_osint, target), timeout=90)
            text = format_report(result)
            summary, ok = scan_summary(result), True
        except TargetError as exc:
            text = f"❌ {e(exc)}"
            summary = f"Từ chối: {exc}"
        except asyncio.TimeoutError:
            text = "❌ Quét quá 90 giây - đã hủy."
            summary = "Quá 90 giây"
        except Exception as exc:  # noqa: BLE001
            log.exception("Scan failed")
            text = f"❌ Lỗi: {e(type(exc).__name__)}: {e(str(exc)[:200])}"
            summary = f"Lỗi: {type(exc).__name__}"
        await asyncio.to_thread(save_history, target, summary, ok)
        chunks = split_message(text)
        await status.edit_text(chunks[0], parse_mode=ParseMode.HTML, disable_web_page_preview=True)
        for chunk in chunks[1:]:
            await msg.reply_text(chunk, parse_mode=ParseMode.HTML, disable_web_page_preview=True)


async def on_error(update: object, context: ContextTypes.DEFAULT_TYPE):
    log.error("Handler error: %s", context.error)


# ----------------------------------------------------------------------------
# WEBHOOK CUA WEB (dung chung bot)
# ----------------------------------------------------------------------------
TG_API = "https://api.telegram.org"
WEBHOOK_SECRET = os.environ.get("TELEGRAM_WEBHOOK_SECRET", "").strip()


def _webhook_secret():
    # Cung cong thuc voi web/lib/telegram.js va buoc "Telegram webhook" trong deploy.yml
    return WEBHOOK_SECRET or hmac.new(BOT_TOKEN.encode(), b"tocvinhuni-telegram-webhook", hashlib.sha256).hexdigest()


def suspend_webhook():
    """Go webhook (neu co) de getUpdates hoat dong. Tra URL webhook cu ("" neu khong co / loi)."""
    try:
        info = requests.get(f"{TG_API}/bot{BOT_TOKEN}/getWebhookInfo", timeout=TIMEOUT).json()
        url = (info.get("result") or {}).get("url") or ""
        if url:
            requests.post(f"{TG_API}/bot{BOT_TOKEN}/deleteWebhook", json={"drop_pending_updates": False},
                          timeout=TIMEOUT).raise_for_status()
            log.info("Tam go webhook cua web trong luc bot OSINT chay (se dat lai khi dung).")
        return url
    except (requests.RequestException, ValueError) as exc:
        log.warning("Khong kiem tra duoc webhook: %s", type(exc).__name__)
        return ""


def restore_webhook(url):
    """Dat lai webhook cua web (nut Duyet VIP / dang nhap thanh vien hoat dong tro lai)."""
    if not url:
        return
    try:
        resp = requests.post(f"{TG_API}/bot{BOT_TOKEN}/setWebhook", timeout=TIMEOUT, json={
            "url": url, "secret_token": _webhook_secret(), "allowed_updates": ["message", "callback_query"],
            "drop_pending_updates": False, "max_connections": 10,
        })
        ok = resp.ok and resp.json().get("ok")
        log.info("Dat lai webhook cua web: %s", "OK" if ok else f"LOI HTTP {resp.status_code}")
    except (requests.RequestException, ValueError) as exc:
        log.error("Khong dat lai duoc webhook (%s) - chay lai workflow Deploy to Vercel de khoi phuc.", type(exc).__name__)


def build_app():
    if not BOT_TOKEN:
        raise SystemExit("Thieu OSINT_BOT_TOKEN / TELEGRAM_BOT_TOKEN.")
    if not ADMIN_IDS:
        raise SystemExit("Thieu ADMIN_CHAT_ID - bot tu choi chay de tranh bi nguoi la dung.")
    app = Application.builder().token(BOT_TOKEN).build()
    admin_only = filters.Chat(chat_id=ADMIN_IDS)  # nguoi khac: bo qua im lang
    app.add_handler(CommandHandler(["start", "help"], cmd_help, filters=admin_only))
    app.add_handler(CommandHandler("scan", cmd_scan, filters=admin_only))
    app.add_error_handler(on_error)
    return app


# ----------------------------------------------------------------------------
# CHE DO CHAY
# ----------------------------------------------------------------------------
async def run_drain(app):
    """Xu ly moi lenh dang cho (getUpdates) roi thoat - dung cho chay theo lich."""
    async with app:
        offset, handled = None, 0
        while True:
            updates = await app.bot.get_updates(offset=offset, timeout=0,
                                                allowed_updates=["message"])
            if not updates:
                break
            for upd in updates:
                await app.process_update(upd)
                offset = upd.update_id + 1
                handled += 1
        if offset is not None:  # xac nhan da xu ly de khong lap lai lan sau
            await app.bot.get_updates(offset=offset, timeout=0)
        log.info("Drain xong: %d update.", handled)


async def run_poll(app, minutes):
    """Long polling trong `minutes` phut (GitHub Actions gioi han 6 gio/job), dung em khi SIGTERM."""
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop.set)
        except NotImplementedError:
            pass
    async with app:
        await app.start()
        await app.updater.start_polling(allowed_updates=["message"])
        log.info("Bot dang chay (poll) trong %d phut. Admin: %s", minutes, ADMIN_IDS)
        try:
            await asyncio.wait_for(stop.wait(), timeout=minutes * 60)
        except asyncio.TimeoutError:
            log.info("Het thoi gian chay, dung bot.")
        await app.updater.stop()
        await app.stop()


def main():
    app = build_app()
    if ALLOWED_TARGETS:
        log.info("Pham vi uy quyen: %s", ALLOWED_TARGETS)
    else:
        log.warning("Chua dat ALLOWED_TARGETS - bot quet bat ky muc tieu cong khai nao admin yeu cau.")
    webhook = suspend_webhook()
    try:
        if BOT_MODE == "drain":
            asyncio.run(run_drain(app))
        else:
            asyncio.run(run_poll(app, BOT_RUNTIME_MINUTES))
    finally:
        restore_webhook(webhook)


if __name__ == "__main__":
    main()
