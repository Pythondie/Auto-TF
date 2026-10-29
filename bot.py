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

def send_telegram_msg(text):
    if not TG_TOKEN or not TG_CHAT_ID:
        print("Thiếu thông tin cấu hình Telegram.")
        return
    url = f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage"
    try:
        requests.post(url, json={"chat_id": TG_CHAT_ID, "text": text}, timeout=10)
        print("📨 Đã gửi báo cáo Telegram.")
    except Exception as e:
        print(f"Lỗi gửi Telegram: {e}")

def get_gmail_otp():
    try:
        mail = imaplib.IMAP4_SSL("imap.gmail.com")
        mail.login(EMAIL_ACC, GMAIL_PASS)
        mail.select("inbox")
        status, messages = mail.search(None, '(UNSEEN FROM "account-security-noreply@accountprotection.microsoft.com")')
        if status != "OK":
            return None
        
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
                    mail.logout()
                    return match.group(0)
        mail.logout()
    except Exception as e:
        print(f"Lỗi IMAP Gmail: {e}")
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
            print(f"Đã lấy thành công {len(keywords)} từ khóa từ Google Trends.")
            return keywords
    except Exception as e:
        print(f"Lỗi lấy Google Trends: {e}")
    return ["tin tức mới nhất", "thời tiết hà nội", "giá vàng hôm nay", "bóng đá việt nam", "công nghệ ai"]

# ================= HÀM XỬ LÝ NHIỆM VỤ (TINH HOA TỪ SAFARSIN) =================
def complete_task(page, task_element):
    print("   -> Đang xử lý nhiệm vụ...")
    try:
        # 1. Click vào thẻ nhiệm vụ
        task_element.click()
        time.sleep(4)
        
        # 2. Kiểm tra xem có mở tab mới không
        pages = page.context.pages
        target_page = pages[-1] if len(pages) > 1 else page
        
        # 3. Vòng lặp "đập phá" (Brute-force) để hoàn thành Quiz/Poll
        for _ in range(10): # Thử tối đa 10 lần click
            clicked = False
            # Các nút cần tìm (Next, Submit, Tiếp tục, Gửi)
            buttons = target_page.locator("button:has-text('Next'), button:has-text('Submit'), button:has-text('Tiếp tục'), button:has-text('Gửi'), button[class*='submit'], div[role='button']:has-text('Next')").all()
            if buttons:
                for btn in buttons:
                    if btn.is_visible():
                        btn.click()
                        time.sleep(2)
                        clicked = True
                        break
            
            # Các ô đáp án (Radio, Checkbox, Choice)
            choices = target_page.locator("input[type='radio'], input[type='checkbox'], div[class*='choice'], button[class*='answer']").all()
            if choices and not clicked:
                for choice in choices:
                    if choice.is_visible():
                        choice.click()
                        time.sleep(1.5)
                        clicked = True
                        break
            
            if not clicked:
                break # Không còn gì để click -> Đã xong nhiệm vụ
                
        time.sleep(2)
        
        # 4. Đóng tab nếu mở tab mới
        if len(pages) > 1:
            target_page.close()
        else:
            # Nếu cùng tab, quay lại trang Rewards
            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(3)
            
    except Exception as e:
        print(f"   ⚠️ Lỗi khi làm nhiệm vụ: {e}")
        # Đảm bảo luôn quay về trang chủ dù lỗi
        if len(page.context.pages) > 1:
            page.context.pages[-1].close()
        page.goto("https://rewards.bing.com/", timeout=60000)
        time.sleep(3)

def run():
    keywords = get_trending_keywords()

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])
        
        storage_state = "auth.json" if os.path.exists("auth.json") else None
        context = browser.new_context(storage_state=storage_state, viewport={"width": 1280, "height": 800}, locale="vi-VN")
        page = context.new_page()

        try:
            print("🚀 Đang truy cập Microsoft Rewards...")
            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(5)

            # ================= XỬ LÝ ĐĂNG NHẬP =================
            if "login.live.com" in page.url or page.locator("a[id='id_s']").count() > 0:
                print(f"🔑 Tiến hành đăng nhập tài khoản: {EMAIL_ACC}")
                page.goto("https://login.live.com/", timeout=60000)
                time.sleep(3)

                page.fill("input[type='email']", EMAIL_ACC)
                page.press("input[type='email']", "Enter")
                time.sleep(4)

                try:
                    alt_btn = page.get_by_text("Sử dụng mật khẩu của bạn", exact=False).first
                    if alt_btn.is_visible(timeout=5000):
                        print("👉 Tìm thấy nút 'Sử dụng mật khẩu', đang click...")
                        alt_btn.click()
                        time.sleep(3)
                except Exception:
                    pass

                page.fill("input[type='password']", PASSWORD)
                page.press("input[type='password']", "Enter")
                time.sleep(5)

                if "identity/confirm" in page.url or page.locator("#idTxtBx_SAOTCC_OTC").count() > 0:
                    print("⚠️ Phát hiện yêu cầu mã OTP, đang quét Gmail...")
                    otp_code = None
                    for _ in range(12):
                        time.sleep(5)
                        otp_code = get_gmail_otp()
                        if otp_code:
                            break
                    
                    if otp_code:
                        print(f"✅ Đã tìm thấy mã OTP: {otp_code}")
                        page.fill("#idTxtBx_SAOTCC_OTC", otp_code)
                        page.press("#idTxtBx_SAOTCC_OTC", "Enter")
                        time.sleep(5)
                    else:
                        raise Exception("Không thể lấy mã OTP từ Gmail trong thời gian cho phép.")

                context.storage_state(path="auth.json")
                print("💾 Đã lưu auth.json thành công.")

            page.goto("https://rewards.bing.com/", timeout=60000)
            time.sleep(5)

            # Chấp nhận Cookie
            try:
                accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                if accept_btn.is_visible(timeout=3000):
                    accept_btn.click()
                    time.sleep(2)
            except: pass

            # ================= CÀY ĐIỂM =================
            # 1. DAILY SET (Áp dụng tinh hoa của safarsin)
            print("📅 Đang thực hiện Daily Set (Safarsin Style)...")
            # Quét các thẻ nhiệm vụ ở trên cùng
            daily_cards = page.locator("a[href*='daily'], a[href*='quiz'], a[href*='poll']").all()
            for card in daily_cards:
                if card.is_visible():
                    complete_task(page, card)
            print("✅ Đã dọn sạch Daily Set.")

            # 2. MORE ACTIVITIES (Quét thêm các nhiệm vụ bên dưới)
            print("🎁 Đang thực hiện More Activities...")
            more_activities = page.locator("a[href*='activities'], div[class*='more-activities'] a").all()
            for act in more_activities:
                if act.is_visible():
                    complete_task(page, act)
            print("✅ Đã dọn sạch More Activities.")

            # 3. READ TO EARN (Đọc báo)
            print("📰 Đang thực hiện đọc báo (Read to Earn)...")
            news_links = page.locator("a[href*='msn.com'], a[href*='news']").all()
            read_count = 0
            for link in news_links:
                if read_count >= 5: break 
                try:
                    if link.is_visible():
                        link.click()
                        print(f"   -> Đang đọc bài báo {read_count + 1}/5...")
                        time.sleep(15) 
                        page.go_back()
                        time.sleep(3)
                        read_count += 1
                except: pass
            print("✅ Đã hoàn thành đọc báo.")

            # 4. PC SEARCH
            print("🖥️ Bắt đầu PC Search (30 lượt)...")
            page.goto("https://www.bing.com/", timeout=60000)
            time.sleep(3)

            for i in range(1, 31):
                query = random.choice(keywords) + f" {random.randint(100, 999)}"
                try:
                    search_box = page.locator("textarea#sb_form_q, input#sb_form_q").first
                    search_box.click()
                    search_box.fill("")
                    search_box.type(query, delay=100) 
                    search_box.press("Enter")
                    page.wait_for_load_state("load")
                except Exception as e:
                    print(f"  Lỗi gõ search PC: {e}")

                delay = random.uniform(20, 35)
                print(f"  [{i}/30] Đã search: {query} (Chờ {round(delay, 1)}s)")
                time.sleep(delay)

                if i % 10 == 0 and i < 30:
                    rest = random.randint(60, 120)
                    print(f"  ☕ Nghỉ ngơi chống ban {rest} giây...")
                    time.sleep(rest)

            # 5. MOBILE SEARCH
            print("📱 Bắt đầu Mobile Search (20 lượt)...")
            mobile_context = browser.new_context(
                storage_state="auth.json",
                user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.5 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True
            )
            mobile_page = mobile_context.new_page()
            mobile_page.goto("https://www.bing.com/", timeout=60000)
            time.sleep(3)

            for i in range(1, 21):
                query = random.choice(keywords) + f" mobile {random.randint(100, 999)}"
                try:
                    search_box = mobile_page.locator("textarea#sb_form_q, input#sb_form_q").first
                    search_box.click()
                    search_box.fill("")
                    search_box.type(query, delay=100)
                    search_box.press("Enter")
                    mobile_page.wait_for_load_state("load")
                except Exception as e:
                    print(f"  Lỗi gõ search Mobile: {e}")

                delay = random.uniform(20, 35)
                print(f"  [{i}/20] Đã search Mobile: {query} (Chờ {round(delay, 1)}s)")
                time.sleep(delay)

                if i % 10 == 0 and i < 20:
                    rest = random.randint(60, 120)
                    print(f"  ☕ Nghỉ ngơi chống ban mobile {rest} giây...")
                    time.sleep(rest)
            
            mobile_context.close()

            print("🏁 ĐÃ HOÀN THÀNH TOÀN BỘ QUÁ TRÌNH CÀY ĐIỂM!")
            send_telegram_msg("✅ **BOT CHẠY THÀNH CÔNG!**\nĐã dọn sạch: Daily Set, More Activities, Đọc báo, PC Search, Mobile Search.")

        except Exception as e:
            print(f"❌ Đã xảy ra lỗi: {e}")
            page.screenshot(path="debug.png")
            send_telegram_msg(f"❌ **BOT GẶP LỖI:**\n`{str(e)}`\nĐã chụp ảnh debug.png")
        finally:
            browser.close()

if __name__ == "__main__":
    run()
