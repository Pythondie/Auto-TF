import asyncio
import json
import os
import random
import sys
import traceback
from datetime import datetime

import requests
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout

# ============================================================
# 🔐 CẤU HÌNH BẢO MẬT - KHÔNG HARDCODE
# ============================================================
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
ADMIN_CHAT_ID = os.getenv("ADMIN_CHAT_ID")

# Cảnh báo nếu thiếu secret (không raise để vẫn chạy được phần farm điểm)
if not TELEGRAM_BOT_TOKEN or not ADMIN_CHAT_ID:
    print("⚠️  Thiếu TELEGRAM_BOT_TOKEN hoặc ADMIN_CHAT_ID — sẽ không gửi báo cáo Telegram")

# ============================================================
# 🌐 USER AGENTS
# ============================================================
USER_AGENTS_PC = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0",
]

USER_AGENTS_MOBILE = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
]

# Cấu hình số lượt search
PC_SEARCH_COUNT = 90
MOBILE_SEARCH_COUNT = 60

# Timeout cấu hình (giây)
PAGE_LOAD_TIMEOUT_MS = 30000       # 30s cho page load
CLICK_TIMEOUT_MS = 10000           # 10s cho click
TOTAL_TIMEOUT_SECONDS = 3000       # 50 phút tổng (an toàn dưới 6h GitHub)
MAX_CONSECUTIVE_FAILURES = 5       # Dừng nếu fail liên tục 5 lần


# ============================================================
# 📨 TELEGRAM
# ============================================================
def escape_markdown(text: str) -> str:
    """Escape ký tự đặc biệt của Markdown V1 để tránh lỗi gửi tin."""
    for ch in ["_", "*", "[", "]", "(", ")", "~", "`", ">", "#", "+", "-", "=", "|", "{", "}", ".", "!"]:
        text = text.replace(ch, f"\\{ch}")
    return text


def send_telegram_msg(text: str) -> bool:
    """Gửi tin nhắn Telegram, trả về True nếu thành công."""
    if not TELEGRAM_BOT_TOKEN or not ADMIN_CHAT_ID:
        print("📨 [Telegram] Bỏ qua vì thiếu secret")
        return False

    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    payload = {
        "chat_id": ADMIN_CHAT_ID,
        "text": text,
        "parse_mode": "Markdown",
        "disable_web_page_preview": True,
    }
    try:
        r = requests.post(url, json=payload, timeout=15)
        if r.status_code != 200:
            print(f"⚠️  Telegram trả về lỗi: {r.status_code} - {r.text[:200]}")
            return False
        return True
    except Exception as e:
        print(f"❌ Lỗi gửi Telegram: {e}")
        return False


# ============================================================
# 🍪 COOKIES
# ============================================================
def clean_cookies(cookies_list):
    """Chuẩn hóa cookies trước khi nạp vào Playwright."""
    valid_same_site = {"Strict", "Lax", "None"}
    cleaned = []
    for cookie in cookies_list:
        c = cookie.copy()
        if "sameSite" in c and c["sameSite"]:
            s_site = str(c["sameSite"]).capitalize()
            c["sameSite"] = s_site if s_site in valid_same_site else "Lax"
        else:
            c["sameSite"] = "Lax"

        c.pop("hostOnly", None)
        c.pop("session", None)
        c.pop("storeId", None)

        # Bỏ cookie thiếu name hoặc domain
        if not c.get("name") or not c.get("domain"):
            continue

        cleaned.append(c)
    return cleaned


def load_cookies() -> list:
    """Nạp và validate cookies từ file cookies.json."""
    if not os.path.exists("cookies.json"):
        print("❌ Không tìm thấy file cookies.json")
        return []

    try:
        with open("cookies.json", "r", encoding="utf-8") as f:
            raw = json.load(f)
    except json.JSONDecodeError as e:
        print(f"❌ cookies.json không phải JSON hợp lệ: {e}")
        return []
    except Exception as e:
        print(f"❌ Lỗi đọc cookies.json: {e}")
        return []

    if not isinstance(raw, list) or len(raw) == 0:
        print("❌ cookies.json rỗng hoặc sai định dạng (phải là list)")
        return []

    cleaned = clean_cookies(raw)
    print(f"✅ Đã nạp {len(cleaned)} cookies hợp lệ (từ {len(raw)} cookies gốc)")
    return cleaned


# ============================================================
# 🔍 TỪ KHÓA NGẪU NHIÊN
# ============================================================
def get_random_keywords(count: int = 90):
    """Lấy từ khóa ngẫu nhiên từ Wikipedia, fallback sang danh sách cứng."""
    try:
        url = (
            f"https://vi.wikipedia.org/w/api.php"
            f"?action=query&list=random&rnnamespace=0&rnlimit={min(count, 500)}&format=json"
        )
        res = requests.get(url, timeout=15, headers={"User-Agent": "AutoRewards/1.0"})
        res.raise_for_status()
        data = res.json()
        keywords = [item["title"] for item in data["query"]["random"]]

        # Nếu chưa đủ số lượng, bù thêm bằng danh sách dự phòng
        if len(keywords) < count:
            keywords += _fallback_keywords(count - len(keywords))

        return keywords[:count]
    except Exception as e:
        print(f"⚠️  Lỗi lấy từ khóa Wikipedia: {e} — dùng danh sách dự phòng")
        return _fallback_keywords(count)


def _fallback_keywords(count: int):
    base = [
        "Python", "Automation", "Playwright", "GitHub Actions", "Microsoft Rewards",
        "Công nghệ AI", "Tin tức mới nhất", "Lịch thi đấu bóng đá", "Công thức nấu ăn",
        "Thời tiết hôm nay", "Giá vàng", "Bitcoin", "Học lập trình", "Du lịch Đà Nẵng",
        "Phim hay 2024", "Nhạc trẻ", "Thể thao", "Kinh doanh", "Chứng khoán",
    ]
    result = []
    while len(result) < count:
        result.append(f"{random.choice(base)} {random.randint(1, 9999)}")
    return result


# ============================================================
# ⌨️ GÕ NGƯỜI THẬT
# ============================================================
async def human_type(page, selector, text):
    """Gõ từng ký tự với delay ngẫu nhiên để giả lập người thật."""
    try:
        await page.wait_for_selector(selector, timeout=CLICK_TIMEOUT_MS, state="visible")
        await page.click(selector, timeout=CLICK_TIMEOUT_MS)
    except PlaywrightTimeout:
        raise RuntimeError(f"Không tìm thấy ô search: {selector}")

    # Xóa nội dung cũ
    await page.keyboard.press("Control+A")
    await page.keyboard.press("Backspace")
    await asyncio.sleep(random.uniform(0.3, 0.7))

    # Gõ từng ký tự
    for char in text:
        await page.keyboard.type(char, delay=random.randint(40, 120))

    await asyncio.sleep(random.uniform(0.4, 0.9))
    await page.keyboard.press("Enter")


# ============================================================
# 🚫 PHÁT HIỆN CHẶN / CAPTCHA
# ============================================================
def is_blocked_url(url: str) -> bool:
    """Kiểm tra URL có dấu hiệu bị chặn/captcha không."""
    if not url:
        return False
    url_lower = url.lower()
    bad_signs = [
        "captcha", "challenge", "blocked", "verify", "sorry",
        "/interstitial", "login.live.com", "account.microsoft.com",
    ]
    return any(sign in url_lower for sign in bad_signs)


# ============================================================
# 🔎 TÌM KIẾM
# ============================================================
async def do_searches(context, keywords, mode_name):
    """Thực hiện tìm kiếm hàng loạt, trả về (done, failed)."""
    page = await context.new_page()
    page.set_default_timeout(PAGE_LOAD_TIMEOUT_MS)

    done_count = 0
    failed_count = 0
    consecutive_failures = 0

    for idx, kw in enumerate(keywords, 1):
        if consecutive_failures >= MAX_CONSECUTIVE_FAILURES:
            print(f"[{mode_name}] ⛔ Dừng sớm: fail {consecutive_failures} lần liên tiếp")
            break

        try:
            # 1) Mở Bing
            await page.goto(
                "https://www.bing.com",
                wait_until="domcontentloaded",
                timeout=PAGE_LOAD_TIMEOUT_MS,
            )
            await asyncio.sleep(random.uniform(1.5, 3.5))

            # 2) Kiểm tra chặn/captcha
            if is_blocked_url(page.url):
                print(f"[{mode_name}] 🚫 Bị chặn/captcha tại {page.url}")
                consecutive_failures += 1
                failed_count += 1
                await asyncio.sleep(random.uniform(5, 10))
                continue

            # 3) Gõ tìm kiếm
            await human_type(page, "id=sb_form_q", kw)
            await asyncio.sleep(random.uniform(1.5, 3.0))

            # 4) Đôi khi click vào link đầu
            if random.random() < 0.25:
                try:
                    links = await page.query_selector_all("h2 a")
                    if links:
                        await links[0].click(timeout=5000)
                        await asyncio.sleep(random.uniform(3, 5))
                except Exception:
                    pass  # click lỗi không quan trọng

            # 5) Scroll ngẫu nhiên
            try:
                await page.evaluate(f"window.scrollBy(0, {random.randint(200, 600)})")
            except Exception:
                pass

            done_count += 1
            consecutive_failures = 0
            print(f"[{mode_name}] ✅ ({done_count}/{len(keywords)}) — {kw}")

            # 6) Nghỉ ngẫu nhiên
            await asyncio.sleep(random.uniform(5, 10))

        except PlaywrightTimeout:
            failed_count += 1
            consecutive_failures += 1
            print(f"[{mode_name}] ⏱ Timeout tại từ khóa: {kw}")
        except Exception as e:
            failed_count += 1
            consecutive_failures += 1
            print(f"[{mode_name}] ❌ Lỗi từ khóa '{kw}': {type(e).__name__}: {e}")

    try:
        await page.close()
    except Exception:
        pass

    return done_count, failed_count


# ============================================================
# 🎯 HÀM CHÍNH
# ============================================================
async def run_automation():
    print("🚀 Bắt đầu Auto Microsoft Rewards...")
    print(f"🕐 Thời gian: {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}")

    pc_keywords = get_random_keywords(PC_SEARCH_COUNT)
    mobile_keywords = get_random_keywords(MOBILE_SEARCH_COUNT)
    print(f"📝 Đã tạo {len(pc_keywords)} từ khóa PC + {len(mobile_keywords)} từ khóa Mobile")

    cookies = load_cookies()
    if not cookies:
        msg = "❌ *Auto Rewards THẤT BẠI*\n\nKhông nạp được cookies. Kiểm tra secret `COOKIES_JSON`!"
        send_telegram_msg(msg)
        return

    async with async_playwright() as p:
        browser = None
        try:
            browser = await p.chromium.launch(
                headless=True,
                args=[
                    "--disable-blink-features=AutomationControlled",
                    "--no-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-gpu",
                ],
            )

            # ---------- ĐỢT 1: PC ----------
            print("\n" + "=" * 50)
            print("🖥  ĐỢT 1: FARM PC SEARCH")
            print("=" * 50)
            context_pc = await browser.new_context(
                user_agent=random.choice(USER_AGENTS_PC),
                viewport={"width": 1280, "height": 800},
                locale="vi-VN",
            )
            await context_pc.add_cookies(cookies)
            pc_done, pc_failed = await do_searches(context_pc, pc_keywords, "PC")
            await context_pc.close()

            await asyncio.sleep(8)

            # ---------- ĐỢT 2: MOBILE ----------
            print("\n" + "=" * 50)
            print("📱 ĐỢT 2: FARM MOBILE SEARCH")
            print("=" * 50)
            context_mobile = await browser.new_context(
                user_agent=random.choice(USER_AGENTS_MOBILE),
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True,
                locale="vi-VN",
            )
            await context_mobile.add_cookies(cookies)
            mobile_done, mobile_failed = await do_searches(context_mobile, mobile_keywords, "MOBILE")
            await context_mobile.close()

        finally:
            if browser:
                try:
                    await browser.close()
                except Exception:
                    pass

    # ---------- BÁO CÁO ----------
    total_ok = pc_done + mobile_done
    total_target = len(pc_keywords) + len(mobile_keywords)
    status_icon = "✅" if total_ok >= total_target * 0.8 else "⚠️"

    msg = (
        "🚀 *BÁO CÁO CÀY BING REWARDS*\n\n"
        f"🖥 PC Search:      `{pc_done}/{len(pc_keywords)}` (lỗi: {pc_failed})\n"
        f"📱 Mobile Search:  `{mobile_done}/{len(mobile_keywords)}` (lỗi: {mobile_failed})\n"
        f"📊 Tổng:           `{total_ok}/{total_target}`\n\n"
        f"{status_icon} Trạng thái: Hoàn thành\n"
        f"🕐 {datetime.now().strftime('%H:%M:%S %d/%m/%Y')}"
    )
    send_telegram_msg(msg)
    print(f"\n🏁 HOÀN THÀNH: {total_ok}/{total_target} lượt search")


# ============================================================
# 🎬 ENTRY POINT VỚI TIMEOUT TỔNG
# ============================================================
async def main():
    try:
        await asyncio.wait_for(run_automation(), timeout=TOTAL_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        print(f"⏰ Script vượt quá {TOTAL_TIMEOUT_SECONDS}s — tự động dừng!")
        send_telegram_msg(
            f"⚠️ *Auto Rewards TIMEOUT*\n\nScript chạy quá "
            f"`{TOTAL_TIMEOUT_SECONDS // 60} phút`, có thể do Bing chặn hoặc captcha."
        )
    except Exception as e:
        err = f"{type(e).__name__}: {e}"
        print(f"❌ LỖI KHÔNG MONG MUỐN: {err}")
        traceback.print_exc()
        send_telegram_msg(f"❌ *Auto Rewards LỖI*\n\n```\n{err[:500]}\n```")
        sys.exit(1)


if __name__ == "__main__":
    asyncio.run(main())
