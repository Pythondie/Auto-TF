import asyncio
import json
import os
import random
import sys
import traceback
from datetime import datetime

import requests
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout

# ================= CẤU HÌNH =================
TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
ADMIN_CHAT_ID = os.getenv("ADMIN_CHAT_ID")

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

PC_SEARCH_COUNT = 90
MOBILE_SEARCH_COUNT = 60
PAGE_LOAD_TIMEOUT_MS = 30000
CLICK_TIMEOUT_MS = 10000
TOTAL_TIMEOUT_SECONDS = 3000  # 50 phút
MAX_CONSECUTIVE_FAILURES = 5

# ================= TELEGRAM = =================
def send_telegram_msg(text: str):
    if not TELEGRAM_BOT_TOKEN or not ADMIN_CHAT_ID:
        print("📨 Bỏ qua Telegram (thiếu secret)")
        return
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    payload = {"chat_id": ADMIN_CHAT_ID, "text": text, "parse_mode": "Markdown", "disable_web_page_preview": True}
    try:
        requests.post(url, json=payload, timeout=15)
    except Exception as e:
        print(f"❌ Lỗi gửi Telegram: {e}")

# ================= COOKIES = =================
def clean_cookies(cookies_list):
    valid_same_site = {"Strict", "Lax", "None"}
    cleaned = []
    for cookie in cookies_list:
        c = cookie.copy()
        if "sameSite" in c and c["sameSite"]:
            s = str(c["sameSite"]).capitalize()
            c["sameSite"] = s if s in valid_same_site else "Lax"
        else:
            c["sameSite"] = "Lax"
        c.pop("hostOnly", None)
        c.pop("session", None)
        c.pop("storeId", None)
        if not c.get("name") or not c.get("domain"):
            continue
        cleaned.append(c)
    return cleaned

def load_cookies():
    if not os.path.exists("cookies.json"):
        print("❌ Không tìm thấy cookies.json")
        return []
    try:
        with open("cookies.json", "r", encoding="utf-8") as f:
            raw = json.load(f)
    except Exception as e:
        print(f"❌ Lỗi đọc cookies.json: {e}")
        return []
    if not isinstance(raw, list) or len(raw) == 0:
        print("❌ cookies.json rỗng hoặc sai định dạng")
        return []
    cleaned = clean_cookies(raw)
    print(f"✅ Đã nạp {len(cleaned)} cookies")
    return cleaned

# ================= TỪ KHÓA = =================
def get_random_keywords(count=90):
    try:
        url = f"https://vi.wikipedia.org/w/api.php?action=query&list=random&rnnamespace=0&rnlimit={min(count,500)}&format=json"
        res = requests.get(url, timeout=15, headers={"User-Agent": "AutoRewards/1.0"})
        data = res.json()
        kws = [item["title"] for item in data["query"]["random"]]
        if len(kws) < count:
            kws += _fallback(count - len(kws))
        return kws[:count]
    except Exception:
        return _fallback(count)

def _fallback(count):
    base = ["Python", "Automation", "Playwright", "GitHub Actions", "Microsoft Rewards",
            "Công nghệ AI", "Tin tức mới nhất", "Lịch thi đấu bóng đá", "Công thức nấu ăn",
            "Thời tiết hôm nay", "Giá vàng", "Bitcoin", "Học lập trình", "Du lịch Đà Nẵng"]
    return [f"{random.choice(base)} {random.randint(1,9999)}" for _ in range(count)]

# ================= GÕ NGƯỜI THẬT = =================
async def human_type(page, selector, text):
    try:
        await page.wait_for_selector(selector, timeout=CLICK_TIMEOUT_MS, state="visible")
        await page.click(selector, timeout=CLICK_TIMEOUT_MS)
    except PlaywrightTimeout:
        raise RuntimeError(f"Không tìm thấy ô search: {selector}")
    await page.keyboard.press("Control+A")
    await page.keyboard.press("Backspace")
    await asyncio.sleep(random.uniform(0.3, 0.7))
    for ch in text:
        await page.keyboard.type(ch, delay=random.randint(40, 120))
    await asyncio.sleep(random.uniform(0.4, 0.9))
    await page.keyboard.press("Enter")

# ================= PHÁT HIỆN CHẶN = =================
def is_blocked_url(url):
    if not url: return False
    bad = ["captcha", "challenge", "blocked", "verify", "sorry", "/interstitial", "login.live.com", "account.microsoft.com"]
    return any(x in url.lower() for x in bad)

# ================= TÌM KIẾM = =================
async def do_searches(context, keywords, mode_name):
    page = await context.new_page()
    page.set_default_timeout(PAGE_LOAD_TIMEOUT_MS)
    done = 0
    failed = 0
    consec = 0
    for idx, kw in enumerate(keywords, 1):
        if consec >= MAX_CONSECUTIVE_FAILURES:
            print(f"[{mode_name}] ⛔ Dừng sớm sau {consec} lần lỗi liên tiếp")
            break
        try:
            await page.goto("https://www.bing.com", wait_until="domcontentloaded", timeout=PAGE_LOAD_TIMEOUT_MS)
            await asyncio.sleep(random.uniform(1.5, 3.5))
            if is_blocked_url(page.url):
                print(f"[{mode_name}] 🚫 Bị chặn/captcha")
                consec += 1
                failed += 1
                await asyncio.sleep(random.uniform(5, 10))
                continue
            await human_type(page, "id=sb_form_q", kw)
            await asyncio.sleep(random.uniform(1.5, 3.0))
            if random.random() < 0.25:
                try:
                    links = await page.query_selector_all("h2 a")
                    if links:
                        await links[0].click(timeout=5000)
                        await asyncio.sleep(random.uniform(3, 5))
                except Exception:
                    pass
            try:
                await page.evaluate(f"window.scrollBy(0, {random.randint(200,600)})")
            except Exception:
                pass
            done += 1
            consec = 0
            print(f"[{mode_name}] ✅ ({done}/{len(keywords)}) {kw}")
            await asyncio.sleep(random.uniform(5, 10))
        except PlaywrightTimeout:
            failed += 1
            consec += 1
            print(f"[{mode_name}] ⏱ Timeout: {kw}")
        except Exception as e:
            failed += 1
            consec += 1
            print(f"[{mode_name}] ❌ Lỗi: {kw} — {type(e).__name__}")
    try:
        await page.close()
    except Exception:
        pass
    return done, failed

# ================= DASHBOARD REWARDS (TÍNH NĂNG MỚI) =================
async def complete_dashboard(context):
    page = await context.new_page()
    page.set_default_timeout(30000)
    completed = 0
    try:
        print("\n🎯 ĐANG XỬ LÝ DASHBOARD REWARDS...")
        await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded", timeout=30000)
        await asyncio.sleep(random.uniform(3, 5))
        if "login" in page.url.lower() or "signin" in page.url.lower():
            print("❌ Chưa đăng nhập — cookie hết hạn")
            await page.close()
            return 0
        print(f"✅ Đã vào Rewards: {page.url}")

        # Danh sách các selector mở rộng cho Daily Set, Quizzes, Polls
        selectors = [
            "a[href*='daily']", "a[href*='quiz']", "a[href*='poll']", "a[href*='punchcard']",
            "button[aria-label*='daily']", "button[aria-label*='quiz']",
            "div[class*='dailySet'] a", "div[class*='card'] a[href*='rewards']",
            "div[class*='card'] button", "a[class*='offer']",
            "div[role='button'] a", "button:has-text('Start')",
            "button:has-text('Bắt đầu')", "a:has-text('Quiz')",
            "a:has-text('Daily Set')", "a:has-text('More Activities')"
        ]

        for sel in selectors:
            try:
                cards = await page.query_selector_all(sel)
                for card in cards:
                    try:
                        if await card.is_visible() and await card.is_enabled():
                            await card.click(timeout=5000)
                            await asyncio.sleep(random.uniform(3, 6))

                            # Xử lý Quiz/Poll (chọn đáp án ngẫu nhiên và nhấn Next/Submit)
                            for _ in range(10):
                                clicked = False
                                # Ưu tiên các nút đáp án, sau đó đến nút Next/Submit
                                answer_selectors = [
                                    "button[class*='answer']", "div[class*='choice'] button",
                                    "input[type='radio']", "button:has-text('Next')",
                                    "button:has-text('Submit')", "button:has-text('Tiếp')",
                                    "button:has-text('Gửi')", "button[aria-label*='next']"
                                ]
                                for ans_sel in answer_selectors:
                                    try:
                                        btns = await page.query_selector_all(ans_sel)
                                        if btns:
                                            b = random.choice(btns)
                                            if await b.is_visible():
                                                await b.click(timeout=3000)
                                                await asyncio.sleep(random.uniform(1, 3))
                                                clicked = True
                                                break
                                    except Exception:
                                        continue
                                if not clicked:
                                    break

                            # Quay lại dashboard sau khi hoàn thành nhiệm vụ
                            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded", timeout=30000)
                            await asyncio.sleep(random.uniform(2, 4))
                            completed += 1
                            print(f"  ✅ Đã xử lý nhiệm vụ ({completed})")
                    except Exception as e:
                        print(f"  ⚠️ Lỗi click thẻ: {e}")
            except Exception as e:
                print(f"  ⚠️ Lỗi selector '{sel}': {e}")
        print(f"🏁 Dashboard hoàn thành: {completed} nhiệm vụ")
    except Exception as e:
        print(f"❌ Lỗi dashboard: {e}")
    finally:
        await page.close()
    return completed

# ================= MAIN = =================
async def run_automation():
    print("🚀 Bắt đầu Auto Microsoft Rewards (Prime Edition)...")
    pc_kws = get_random_keywords(PC_SEARCH_COUNT)
    mobile_kws = get_random_keywords(MOBILE_SEARCH_COUNT)
    cookies = load_cookies()
    if not cookies:
        send_telegram_msg("❌ *Auto Rewards THẤT BẠI*\n\nKhông nạp được cookies!")
        return

    async with async_playwright() as p:
        browser = None
        try:
            browser = await p.chromium.launch(
                headless=True,
                args=["--disable-blink-features=AutomationControlled", "--no-sandbox",
                      "--disable-dev-shm-usage", "--disable-gpu"]
            )
            # ĐỢT 1: PC
            ctx_pc = await browser.new_context(user_agent=random.choice(USER_AGENTS_PC),
                                               viewport={"width":1280,"height":800}, locale="vi-VN")
            await ctx_pc.add_cookies(cookies)
            pc_done, pc_fail = await do_searches(ctx_pc, pc_kws, "PC")
            await ctx_pc.close()
            await asyncio.sleep(8)
            # ĐỢT 2: Mobile
            ctx_mb = await browser.new_context(user_agent=random.choice(USER_AGENTS_MOBILE),
                                               viewport={"width":390,"height":844}, is_mobile=True,
                                               has_touch=True, locale="vi-VN")
            await ctx_mb.add_cookies(cookies)
            mb_done, mb_fail = await do_searches(ctx_mb, mobile_kws, "MOBILE")
            await ctx_mb.close()
            # ĐỢT 3: Dashboard (TÍNH NĂNG MỚI)
            ctx_dash = await browser.new_context(user_agent=random.choice(USER_AGENTS_PC),
                                                 viewport={"width":1280,"height":800}, locale="vi-VN")
            await ctx_dash.add_cookies(cookies)
            dash_done = await complete_dashboard(ctx_dash)
            await ctx_dash.close()
        finally:
            if browser:
                try:
                    await browser.close()
                except Exception:
                    pass

    total_ok = pc_done + mb_done
    total_target = len(pc_kws) + len(mobile_kws)
    msg = (
        "🚀 *BÁO CÁO CÀY BING REWARDS (PRIME)*\n\n"
        f"🖥 PC Search:      `{pc_done}/{len(pc_kws)}` (lỗi: {pc_fail})\n"
        f"📱 Mobile Search:  `{mb_done}/{len(mobile_kws)}` (lỗi: {mb_fail})\n"
        f"🎯 Dashboard:      `{dash_done}` nhiệm vụ\n"
        f"📊 Tổng Search:    `{total_ok}/{total_target}`\n\n"
        f"✅ Trạng thái: Hoàn thành\n"
        f"🕐 {datetime.now().strftime('%H:%M:%S %d/%m/%Y')}"
    )
    send_telegram_msg(msg)
    print(f"\n🏁 HOÀN THÀNH: {total_ok}/{total_target} search + {dash_done} dashboard")

async def main():
    try:
        await asyncio.wait_for(run_automation(), timeout=TOTAL_TIMEOUT_SECONDS)
    except asyncio.TimeoutError:
        print("⏰ Script vượt quá thời gian cho phép")
        send_telegram_msg("⚠️ *Auto Rewards TIMEOUT* — Script chạy quá lâu, có thể bị Bing chặn.")
    except Exception as e:
        err = f"{type(e).__name__}: {e}"
        print(f"❌ LỖI: {err}")
        traceback.print_exc()
        send_telegram_msg(f"❌ *Auto Rewards LỖI*\n\n```\n{err[:500]}\n```")
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
