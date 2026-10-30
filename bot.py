import os
import time
import random
import re
import imaplib
import email
import requests
import json
import math
from bs4 import BeautifulSoup
from patchright.sync_api import sync_playwright

# ================= CẤU HÌNH =================
EMAIL_ACC = os.getenv("ACCOUNT_1_EMAIL")
PASSWORD = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_PASS = os.getenv("GMAIL_APP_PASS")
TG_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TG_CHAT_ID = os.getenv("ADMIN_CHAT_ID")

TARGET_PC = 30     
TARGET_MOBILE = 20 
TARGET_READ = 5     

def send_telegram_msg(text):
    if not TG_TOKEN or not TG_CHAT_ID: return
    url = f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage"
    try:
        requests.post(url, json={"chat_id": TG_CHAT_ID, "text": text, "parse_mode": "Markdown"}, timeout=10)
        print("📨 Đã gửi báo cáo Telegram.")
    except Exception as e:
        print(f"Lỗi gửi Telegram: {e}")

def get_gmail_otp():
    print("  ⏳ Đang quét hộp thư Gmail để tìm OTP...")
    try:
        mail = imaplib.IMAP4_SSL("imap.gmail.com")
        mail.login(EMAIL_ACC, GMAIL_PASS)
        mail.select("inbox")
        status, messages = mail.search(None, '(UNSEEN FROM "account-security-noreply@accountprotection.microsoft.com")')
        if status == "OK":
            for num in messages[0].split():
                status, data = mail.fetch(num, "(RFC822)")
                if status == "OK":
                    msg = email.message_from_bytes(data[0][1])
                    body = ""
                    if msg.is_multipart():
                        for part in msg.walk():
                            if part.get_content_type() == "text/plain":
                                body = part.get_payload(decode=True).decode()
                                break
                    else:
                        body = msg.get_payload(decode=True).decode()
                    match = re.search(r'\b\d{6}\b', body)
                    if match:
                        print(f"  ✅ Tìm thấy OTP: {match.group(0)}")
                        mail.logout()
                        return match.group(0)
        mail.logout()
    except Exception as e:
        print(f"  ⚠️ Lỗi đọc Gmail: {e}")
    return None

def get_trending_keywords():
    try:
        url = "https://trends.google.com/trending/rss?geo=VN"
        headers = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}
        resp = requests.get(url, headers=headers, timeout=10)
        soup = BeautifulSoup(resp.content, "xml")
        items = soup.find_all("item")
        keywords = [item.find("title").text for item in items if item.find("title")]
        if keywords:
            print(f"✅ Đã lấy {len(keywords)} từ khóa từ Google Trends VN.")
            return keywords
    except Exception as e:
        print(f"⚠️ Lỗi lấy Google Trends: {e}")
    return ["latest news", "weather today", "gold price", "football match", "technology trends"]

# Hàm di chuyển chuột giả lập người thật
def human_mouse_move(page, start_x, start_y, end_x, end_y):
    try:
        steps = random.randint(10, 20)
        for i in range(steps):
            t = i / steps
            # Công thức Bezier bậc 2
            x = int((1-t)**2 * start_x + 2*(1-t)*t * random.randint(0, 1280) + t**2 * end_x)
            y = int((1-t)**2 * start_y + 2*(1-t)*t * random.randint(0, 800) + t**2 * end_y)
            page.mouse.move(x, y)
            time.sleep(random.uniform(0.01, 0.05))
    except: pass

def get_current_points(page):
    print("💰 Đang lấy số điểm hiện tại...")
    for attempt in range(3):
        try:
            new_page = page.context.new_page()
            new_page.goto("https://rewards.bing.com/dashboard", wait_until="networkidle", timeout=60000)
            try:
                new_page.wait_for_selector('text="Available points", text="Điểm khả dụng"', timeout=15000)
            except: pass
            time.sleep(3) 
            
            try:
                points_json = new_page.evaluate("""async () => {
                    try {
                        const res = await fetch('https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest');
                        const data = await res.json();
                        if (data && data.dashboard && data.dashboard.userStatus) {
                            return data.dashboard.userStatus.availablePoints || data.dashboard.userStatus.balance;
                        }
                    } catch (e) {}
                    return null;
                }""")
                if points_json is not None and str(points_json).strip() != "":
                    print(f"✅ Điểm (API): {points_json}")
                    new_page.close()
                    return str(points_json)
            except: pass
            new_page.close()
            time.sleep(5)
        except Exception as e:
            time.sleep(5)
    return "Không xác định"

def complete_task(page, task_element):
    try:
        # Di chuyển chuột đến element trước khi click
        box = task_element.bounding_box()
        if box:
            human_mouse_move(page, 0, 0, box['x'] + box['width']/2, box['y'] + box['height']/2)
        task_element.click()
        time.sleep(4)
        pages = page.context.pages
        target_page = pages[-1] if len(pages) > 1 else page
        
        for _ in range(10): 
            clicked = False
            buttons = target_page.locator("button:has-text('Next'), button:has-text('Submit'), button:has-text('Tiếp tục'), button:has-text('Gửi'), button[class*='submit']").all()
            for btn in buttons:
                if btn.is_visible():
                    btn.click()
                    time.sleep(2)
                    clicked = True
                    break
            
            choices = target_page.locator("input[type='radio'], input[type='checkbox'], div[class*='choice'], button[class*='answer']").all()
            if choices and not clicked:
                for choice in choices:
                    if choice.is_visible():
                        choice.click()
                        time.sleep(1.5)
                        clicked = True
                        break
            if not clicked: break
                
        time.sleep(2)
        if len(pages) > 1:
            target_page.close()
        else:
            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(3)
        return True
    except Exception:
        if len(page.context.pages) > 1:
            page.context.pages[-1].close()
        page.goto("https://rewards.bing.com/", timeout=60000)
        time.sleep(3)
        return False

def run():
    start_time = time.time()
    keywords = get_trending_keywords()

    proxies = []
    proxy_list_str = os.getenv("PROXY_LIST")
    if proxy_list_str:
        try:
            proxies = json.loads(proxy_list_str)
        except Exception: pass

    proxy_pc = random.choice(proxies) if proxies else None
    
    # Tự động phát hiện quốc gia của Proxy để đổi ngôn ngữ/múi giờ
    locale = "en-US"
    timezone = "America/New_York"
    if proxy_pc:
        print(f"🌐 Đang kiểm tra vị trí của Proxy: {proxy_pc['server']}...")
        try:
            # Dùng API của ip-api.com để check vị trí proxy
            ip = proxy_pc['server'].split('//')[1].split(':')[0]
            geo = requests.get(f"http://ip-api.com/json/{ip}?fields=status,countryCode", timeout=10).json()
            if geo['status'] == 'success':
                cc = geo['countryCode']
                print(f"👉 Proxy đang ở quốc gia: {cc}")
                if cc == 'US': locale, timezone = "en-US", "America/New_York"
                elif cc == 'GB': locale, timezone = "en-GB", "Europe/London"
                elif cc == 'DE': locale, timezone = "de-DE", "Europe/Berlin"
                elif cc == 'VN': locale, timezone = "vi-VN", "Asia/Ho_Chi_Minh"
                else: locale, timezone = "en-US", "America/New_York" # Mặc định
        except Exception as e:
            print(f"⚠️ Không check được vị trí Proxy: {e}")

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True, 
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--lang=" + locale
            ]
        )
        
        storage_state = "auth.json" if os.path.exists("auth.json") else None
        print(f"🌐 Sử dụng Proxy PC: {proxy_pc['server'] if proxy_pc else 'Không có'} | Ngôn ngữ: {locale}")
        
        # Giả lập Fingerprint cực mạnh
        context = browser.new_context(
            storage_state=storage_state, 
            viewport={"width": 1280, "height": 800}, 
            locale=locale, 
            timezone_id=timezone,
            proxy=proxy_pc,
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        )
        
        # Inject script để xóa dấu vết tự động hóa
        context.add_init_script("""
            Object.defineProperty(navigator, 'webdriver', {get: () => undefined});
            Object.defineProperty(navigator, 'languages', {get: () => ['en-US', 'en']});
            Object.defineProperty(navigator, 'plugins', {get: () => [1, 2, 3, 4, 5]});
        """)
        
        page = context.new_page()

        pc_success = 0
        dashboard_completed = 0
        
        try:
            print("🚀 Đang truy cập Microsoft Rewards...")
            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(5)

            # Đăng nhập
            if "login.live.com" in page.url or page.locator("a[id='id_s']").count() > 0:
                print("🔑 Tiến hành đăng nhập mới...")
                page.goto("https://login.live.com/", timeout=60000)
                time.sleep(3)
                page.fill("input[type='email']", EMAIL_ACC)
                page.press("input[type='email']", "Enter")
                time.sleep(4)

                try:
                    alt_btn = page.get_by_text("Use your password", exact=False).first
                    if not alt_btn.is_visible():
                        alt_btn = page.get_by_text("Sử dụng mật khẩu của bạn", exact=False).first
                    
                    if alt_btn.is_visible(timeout=5000):
                        alt_btn.click()
                        time.sleep(3)
                except Exception: pass

                page.fill("input[type='password']", PASSWORD)
                page.press("input[type='password']", "Enter")
                time.sleep(5)

                if "identity/confirm" in page.url or page.locator("#idTxtBx_SAOTCC_OTC").count() > 0:
                    print("⚠️ Phát hiện OTP...")
                    otp_code = get_gmail_otp()
                    if otp_code:
                        page.fill("#idTxtBx_SAOTCC_OTC", otp_code)
                        page.press("#idTxtBx_SAOTCC_OTC", "Enter")
                        time.sleep(5)
                context.storage_state(path="auth.json")
            else:
                print("✅ Đăng nhập bằng session cũ thành công!")

            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(5)

            try:
                accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                if accept_btn.is_visible(timeout=3000):
                    accept_btn.click()
                    time.sleep(2)
            except: pass

            print("📅 Đang dọn dẹp Daily Set & More Activities...")
            daily_cards = page.locator("a[href*='daily'], a[href*='quiz'], a[href*='poll'], button:has-text('Earn'), div[role='button']:has-text('+')").all()
            for card in daily_cards:
                if card.is_visible():
                    if complete_task(page, card):
                        dashboard_completed += 1

            print("📰 Đang đọc báo (Read to Earn)...")
            news_links = page.locator('a[href*="msn.com"], a[href*="news"], a[href*="article"]').all()
            read_count = 0
            for link in news_links:
                if read_count >= TARGET_READ: break 
                try:
                    if link.is_visible():
                        link.click()
                        time.sleep(15) 
                        page.go_back()
                        time.sleep(4)
                        read_count += 1
                except: pass

            print(f"🖥️ Bắt đầu PC Search ({TARGET_PC} lượt)...")
            page.goto("https://www.bing.com/", timeout=60000)
            time.sleep(3)

            for i in range(1, TARGET_PC + 1):
                query = random.choice(keywords) + f" {random.randint(100, 999)}"
                try:
                    # Di chuyển chuột đến ô search trước
                    search_box = page.locator("textarea#sb_form_q, input#sb_form_q").first
                    box = search_box.bounding_box()
                    if box: human_mouse_move(page, 0, 0, box['x'], box['y'])
                    
                    search_box.click()
                    page.keyboard.press("Control+A")
                    page.keyboard.press("Backspace")
                    # Gõ phím chậm rãi
                    for char in query:
                        page.keyboard.type(char)
                        time.sleep(random.uniform(0.05, 0.15))
                    
                    page.keyboard.press("Enter")
                    page.wait_for_load_state("load")
                    
                    # Cuộn chuột ngẫu nhiên
                    page.mouse.wheel(0, random.randint(200, 600))
                    time.sleep(random.uniform(1, 3))
                    
                    pc_success += 1
                except Exception:
                    pass

                delay = random.uniform(20, 35)
                print(f"  [{i}/{TARGET_PC}] Đã search (Chờ {round(delay, 1)}s)")
                time.sleep(delay)

                if i % 10 == 0 and i < TARGET_PC:
                    time.sleep(random.randint(60, 120))

            print("🏁 ĐÃ HOÀN THÀNH!")
            total_points = get_current_points(page)
            
            report_msg = (
                f"🚀 **BÁO CÁO CÀY BING REWARDS (GOD-TIER)**\n"
                f"━━━━━━━━━━━━━━━━━━━━━━\n"
                f"🌐 **Proxy:** `{proxy_pc['server'] if proxy_pc else 'Không có'}`\n"
                f"🌍 **Ngôn ngữ/Múi giờ:** `{locale} / {timezone}`\n"
                f"🖥 **PC Search:** `{pc_success}/{TARGET_PC}`\n"
                f"🎯 **Daily Set:** `{dashboard_completed}` nhiệm vụ\n"
                f"━━━━━━━━━━━━━━━━━━━━━━\n"
                f"💰 **TỔNG ĐIỂM:** `{total_points}`\n"
                f"🕐 {time.strftime('%H:%M:%S %d/%m/%Y')}"
            )
            send_telegram_msg(report_msg)

        except Exception as e:
            print(f"❌ Đã xảy ra lỗi: {e}")
            page.screenshot(path="debug.png")
            send_telegram_msg(f"❌ **BOT GẶP LỖI:**\n`{str(e)}`")
        finally:
            browser.close()

if __name__ == "__main__":
    run()
