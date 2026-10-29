import os
import time
import random
import re
import imaplib
import email
import requests
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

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
    return ["tin tức mới nhất", "thời tiết hà nội", "giá vàng hôm nay", "bóng đá việt nam", "công nghệ ai"]

# ================= HÀM CÀO ĐIỂM (ĐA TẦNG - CHUẨN XÁC) =================
def get_current_points(page):
    print("💰 Đang lấy số điểm hiện tại...")
    try:
        if "rewards.bing.com" not in page.url:
            page.goto("https://rewards.bing.com/", wait_until="networkidle", timeout=60000)
            time.sleep(4)

        # Tầng 1: Gọi API JSON ngầm của Microsoft
        try:
            points_json = page.evaluate("""async () => {
                try {
                    const res = await fetch('https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest');
                    const data = await res.json();
                    if (data && data.dashboard && data.dashboard.userStatus) {
                        return data.dashboard.userStatus.availablePoints || data.dashboard.userStatus.balance;
                    }
                } catch (e) {}
                return null;
            }""")
            if points_json is not None and points_json != "":
                print(f"✅ Điểm (API JSON): {points_json}")
                return str(points_json)
        except: pass

        # Tầng 2: Tìm thẻ điểm trong Dashboard mới
        try:
            card_locator = page.locator('a[href*="redeem"] p.text-title1.font-semibold').first
            if card_locator.is_visible(timeout=3000):
                points_text = card_locator.inner_text().strip().replace(",", "").replace(".", "")
                if points_text.isdigit():
                    print(f"✅ Điểm (Available Points Card): {points_text}")
                    return points_text
        except: pass

        # Tầng 3: Tìm thẻ điểm ở góc trên bên phải
        try:
            header_locator = page.locator('button[aria-label*="profile" i], button[aria-label*="hồ sơ" i], button[aria-label*="tài khoản" i]').locator('p').first
            if header_locator.is_visible(timeout=3000):
                points_text = header_locator.inner_text().strip().replace(",", "").replace(".", "")
                if points_text.isdigit():
                    print(f"✅ Điểm (Profile Header): {points_text}")
                    return points_text
        except: pass

        # Tầng 4: Quét Regex văn bản
        body_text = page.locator("body").inner_text()
        match = re.search(r'(?:Available points|Điểm khả dụng|Points disponibles|Số dư)\s*[\n\r]*\s*([\d,]+)', body_text, re.IGNORECASE)
        if match:
            points_text = match.group(1).replace(",", "").replace(".", "")
            print(f"✅ Điểm (Regex Text): {points_text}")
            return points_text

        return "Không xác định"
    except Exception as e:
        print(f"⚠️ Lỗi khi lấy điểm: {e}")
        return "Không xác định"

def complete_task(page, task_element):
    try:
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
    keywords = get_trending_keywords()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        
        storage_state = "auth.json" if os.path.exists("auth.json") else None
        if storage_state:
            print("🔄 Tìm thấy file auth.json. Đang thử dùng lại phiên đăng nhập cũ...")
        else:
            print("⚠️ Không có auth.json. Sẽ phải đăng nhập mới từ đầu.")

        context = browser.new_context(storage_state=storage_state, viewport={"width": 1280, "height": 800}, locale="vi-VN")
        page = context.new_page()

        dashboard_completed = 0
        pc_success = 0
        pc_failed = 0
        mobile_success = 0
        mobile_failed = 0

        try:
            print("🚀 Đang truy cập Microsoft Rewards...")
            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(5)

            if "login.live.com" in page.url or page.locator("a[id='id_s']").count() > 0:
                print("🔑 Phiên cũ đã hết hạn hoặc chưa có. Tiến hành đăng nhập mới...")
                page.goto("https://login.live.com/", timeout=60000)
                time.sleep(3)

                page.fill("input[type='email']", EMAIL_ACC)
                page.press("input[type='email']", "Enter")
                time.sleep(4)

                try:
                    alt_btn = page.get_by_text("Sử dụng mật khẩu của bạn", exact=False).first
                    if alt_btn.is_visible(timeout=5000):
                        alt_btn.click()
                        time.sleep(3)
                except Exception: pass

                page.fill("input[type='password']", PASSWORD)
                page.press("input[type='password']", "Enter")
                time.sleep(5)

                if "identity/confirm" in page.url or page.locator("#idTxtBx_SAOTCC_OTC").count() > 0:
                    print("⚠️ Phát hiện yêu cầu mã OTP, đang quét Gmail...")
                    otp_code = None
                    for _ in range(12):
                        time.sleep(5)
                        otp_code = get_gmail_otp()
                        if otp_code: break
                    
                    if otp_code:
                        page.fill("#idTxtBx_SAOTCC_OTC", otp_code)
                        page.press("#idTxtBx_SAOTCC_OTC", "Enter")
                        time.sleep(5)
                    else:
                        raise Exception("Không thể lấy mã OTP từ Gmail.")

                context.storage_state(path="auth.json")
                print("💾 Đã lưu auth.json thành công.")
            else:
                print("✅ Đăng nhập bằng session cũ thành công! Không cần nhập mật khẩu.")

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
            news_links = page.locator("a[href*='msn.com'], a[href*='news']").all()
            read_count = 0
            for link in news_links:
                if read_count >= TARGET_READ: break 
                try:
                    if link.is_visible():
                        link.click()
                        time.sleep(15) 
                        page.go_back()
                        time.sleep(3)
                        read_count += 1
                except: pass

            print(f"🖥️ Bắt đầu PC Search ({TARGET_PC} lượt)...")
            page.goto("https://www.bing.com/", timeout=60000)
            time.sleep(3)

            for i in range(1, TARGET_PC + 1):
                query = random.choice(keywords) + f" {random.randint(100, 999)}"
                try:
                    search_box = page.locator("textarea#sb_form_q, input#sb_form_q").first
                    search_box.click()
                    page.keyboard.press("Control+A")
                    page.keyboard.press("Backspace")
                    search_box.type(query, delay=random.randint(80, 150)) 
                    search_box.press("Enter")
                    page.wait_for_load_state("load")
                    pc_success += 1
                except Exception as e:
                    pc_failed += 1

                delay = random.uniform(20, 35)
                print(f"  [{i}/{TARGET_PC}] Đã search: {query} (Chờ {round(delay, 1)}s)")
                time.sleep(delay)

                if i % 10 == 0 and i < TARGET_PC:
                    rest = random.randint(60, 120)
                    print(f"  ☕ Nghỉ ngơi chống ban {rest} giây...")
                    time.sleep(rest)

            print(f"📱 Bắt đầu Mobile Search ({TARGET_MOBILE} lượt)...")
            mobile_context = browser.new_context(
                storage_state="auth.json",
                user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.5 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
                viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True
            )
            mobile_page = mobile_context.new_page()
            mobile_page.goto("https://www.bing.com/", timeout=60000)
            time.sleep(3)

            for i in range(1, TARGET_MOBILE + 1):
                query = random.choice(keywords) + f" mobile {random.randint(100, 999)}"
                try:
                    search_box = mobile_page.locator("textarea#sb_form_q, input#sb_form_q").first
                    search_box.click()
                    mobile_page.keyboard.press("Control+A")
                    mobile_page.keyboard.press("Backspace")
                    search_box.type(query, delay=random.randint(80, 150))
                    search_box.press("Enter")
                    mobile_page.wait_for_load_state("load")
                    mobile_success += 1
                except: 
                    mobile_failed += 1

                delay = random.uniform(20, 35)
                print(f"  [{i}/{TARGET_MOBILE}] Đã search Mobile: {query} (Chờ {round(delay, 1)}s)")
                time.sleep(delay)

                if i % 10 == 0 and i < TARGET_MOBILE:
                    rest = random.randint(60, 120)
                    print(f"  ☕ Nghỉ ngơi chống ban mobile {rest} giây...")
                    time.sleep(rest)
            
            mobile_context.close()

            print("🏁 ĐÃ HOÀN THÀNH TOÀN BỘ QUÁ TRÌNH CÀY ĐIỂM!")
            
            total_points = get_current_points(page)
            total_search = pc_success + mobile_success
            
            report_msg = (
                f"🚀 *BÁO CÁO CÀY BING REWARDS (PRIME)*\n\n"
                f"🖥 PC Search: `{pc_success}/{TARGET_PC}` (lỗi: {pc_failed})\n"
                f"📱 Mobile Search: `{mobile_success}/{TARGET_MOBILE}` (lỗi: {mobile_failed})\n"
                f"🎯 Dashboard: `{dashboard_completed}` nhiệm vụ\n"
                f"📊 Tổng Search: `{total_search}/{TARGET_PC + TARGET_MOBILE}`\n\n"
                f"💰 *Tổng điểm hiện tại:* `{total_points}` điểm\n\n"
                f"✅ Trạng thái: Hoàn thành\n"
                f"🕐 {time.strftime('%H:%M:%S %d/%m/%Y')}"
            )
            send_telegram_msg(report_msg)

        except Exception as e:
            print(f"❌ Đã xảy ra lỗi: {e}")
            page.screenshot(path="debug.png")
            send_telegram_msg(f"❌ **BOT GẶP LỖI:**\n`{str(e)}`\nĐã chụp ảnh debug.png")
        finally:
            browser.close()

if __name__ == "__main__":
    run()
