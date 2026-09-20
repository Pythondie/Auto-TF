import asyncio
import json
import os
import random
import requests
from playwright.async_api import async_playwright

TELEGRAM_BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN", "7976781682:AAHMgg3IlIFHysRzRNi6p6zRZZyyEY480vA")
ADMIN_CHAT_ID = os.getenv("ADMIN_CHAT_ID", "5978273461")

USER_AGENTS_PC = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edge/123.0.2420.81"
]

USER_AGENTS_MOBILE = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Mobile Safari/537.36"
]

def send_telegram_msg(text):
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    payload = {"chat_id": ADMIN_CHAT_ID, "text": text, "parse_mode": "Markdown"}
    try:
        requests.post(url, json=payload, timeout=10)
    except Exception as e:
        print(f"lỗi gửi telegram: {e}")

def clean_cookies(cookies_list):
    valid_same_site = {"Strict", "Lax", "None"}
    cleaned = []
    for cookie in cookies_list:
        c = cookie.copy()
        if "sameSite" in c:
            s_site = str(c["sameSite"]).capitalize()
            c["sameSite"] = s_site if s_site in valid_same_site else "Lax"
        c.pop("hostOnly", None)
        c.pop("session", None)
        c.pop("storeId", None)
        cleaned.append(c)
    return cleaned

def get_random_keywords(count=90):
    try:
        url = f"https://vi.wikipedia.org/w/api.php?action=query&list=random&rnnamespace=0&rnlimit={count}&format=json"
        res = requests.get(url, timeout=10).json()
        return [item['title'] for item in res['query']['random']]
    except Exception:
        backup = ["Python", "Automation", "Playwright", "GitHub Actions", "Microsoft Rewards", 
                  "Công nghệ AI", "Tin tức mới nhất", "Lịch thi đấu bóng đá", "Công thức nấu ăn", "Thời tiết hôm nay"]
        return [random.choice(backup) + f" {i}" for i in range(count)]

async def human_type(page, selector, text):
    """Gõ từng phím ngẫu nhiên giả lập tay người gõ"""
    await page.click(selector)
    await page.keyboard.press("Control+A")
    await page.keyboard.press("Backspace")
    for char in text:
        await page.keyboard.type(char, delay=random.randint(40, 120))
    await asyncio.sleep(0.5)
    await page.keyboard.press("Enter")

async def do_searches(context, keywords, mode_name):
    page = await context.new_page()
    done_count = 0
    
    for kw in keywords:
        try:
            await page.goto("https://www.bing.com", wait_until="domcontentloaded")
            await asyncio.sleep(random.randint(2, 4))
            
            await human_type(page, "id=sb_form_q", kw)
            done_count += 1
            print(f"[{mode_name}] ({done_count}/{len(keywords)}) đang tìm: {kw}")
            
            await page.evaluate(f"window.scrollBy(0, {random.randint(200, 600)})")
            
            if random.random() < 0.25:
                links = await page.query_selector_all("h2 a")
                if links:
                    try:
                        await links[0].click()
                        await asyncio.sleep(random.randint(3, 5))
                    except Exception:
                        pass
            
            # Nghỉ ngẫu nhiên giữa các lần search (6-11s) tránh bị dính captcha spam
            await asyncio.sleep(random.randint(6, 11))
        except Exception as e:
            print(f"lỗi tìm kiếm từ {kw}: {e}")
            
    await page.close()
    return done_count

async def run_automation():
    # Chuẩn đét: 90 lượt PC + 60 lượt Mobile
    pc_keywords = get_random_keywords(90)
    mobile_keywords = get_random_keywords(60)

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox"]
        )

        cookies = []
        if os.path.exists("cookies.json"):
            with open("cookies.json", "r", encoding="utf-8") as f:
                cookies = clean_cookies(json.load(f))

        # --- ĐỢT 1: FARM ĐIỂM PC (90 LƯỢT SEARCH) ---
        context_pc = await browser.new_context(
            user_agent=random.choice(USER_AGENTS_PC),
            viewport={"width": 1280, "height": 800}
        )
        if cookies:
            await context_pc.add_cookies(cookies)
        
        pc_done = await do_searches(context_pc, pc_keywords, "PC")
        await context_pc.close()

        # Nghỉ 10s đổi môi trường sang Mobile
        await asyncio.sleep(10)

        # --- ĐỢT 2: FARM ĐIỂM MOBILE (60 LƯỢT SEARCH) ---
        context_mobile = await browser.new_context(
            user_agent=random.choice(USER_AGENTS_MOBILE),
            viewport={"width": 390, "height": 844},
            is_mobile=True,
            has_touch=True
        )
        if cookies:
            await context_mobile.add_cookies(cookies)
            
        mobile_done = await do_searches(context_mobile, mobile_keywords, "MOBILE")
        await context_mobile.close()

        await browser.close()

    # Báo cáo kết quả gửi Telegram
    msg = (
        "🚀 **BÁO CÁO CÀY BING REWARDS MAX POINT**\n\n"
        f"🖥 **PC Search:** `{pc_done}/{len(pc_keywords)}` lượt\n"
        f"📱 **Mobile Search:** `{mobile_done}/{len(mobile_keywords)}` lượt\n"
        "✅ Trạng thái: *hoàn thành mượt mà, húp trọn điểm!*"
    )
    send_telegram_msg(msg)
    print("đã hoàn thành lượt cày full 90 pc + 60 mobile!")

asyncio.run(run_automation())