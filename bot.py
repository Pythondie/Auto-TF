import asyncio
import imaplib
import email
import re
import os
import random
import time
import sys
import requests
from playwright.async_api import async_playwright

# ================= LẤY CẤU HÌNH TỪ GITHUB SECRETS =================
EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

# Khớp với tên Secret bạn đã cài đặt
TG_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TG_CHAT_ID = os.getenv("ADMIN_CHAT_ID") or os.getenv("TELEGRAM_CHAT_ID")

# ================= HÀM GỬI TELEGRAM =================
def send_telegram_msg(text):
    if not TG_TOKEN or not TG_CHAT_ID:
        print("⚠️ Chưa cấu hình Telegram, bỏ qua gửi tin nhắn.")
        return
    url = f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage"
    payload = {"chat_id": TG_CHAT_ID, "text": text, "parse_mode": "Markdown"}
    try:
        requests.post(url, json=payload, timeout=10)
        print("📨 Đã gửi tin nhắn Telegram.")
    except Exception as e:
        print(f"⚠️ Lỗi gửi Telegram: {e}")

# ================= HÀM ĐỌC OTP =================
def get_otp_from_gmail():
    print("⏳ Đang chờ email chứa mã OTP...")
    for _ in range(18):
        try:
            mail = imaplib.IMAP4_SSL("imap.gmail.com")
            mail.login(EMAIL_USER, GMAIL_APP_PASS)
            mail.select("inbox")
            status, messages = mail.search(None, '(UNSEEN FROM "account-security-noreply@accountprotection.microsoft.com")')
            if status == "OK":
                email_ids = messages[0].split()
                if email_ids:
                    latest_email_id = email_ids[-1]
                    status, msg_data = mail.fetch(latest_email_id, "(RFC822)")
                    for response_part in msg_data:
                        if isinstance(response_part, tuple):
                            msg = email.message_from_bytes(response_part[1])
                            if msg.is_multipart():
                                for part in msg.walk():
                                    if part.get_content_type() == "text/plain":
                                        body = part.get_payload(decode=True).decode()
                                        break
                            else:
                                body = msg.get_payload(decode=True).decode()
                            otp_match = re.search(r'\b(\d{6})\b', body)
                            if otp_match:
                                print(f"✅ Lấy được OTP: {otp_match.group(1)}")
                                mail.logout()
                                return otp_match.group(1)
            mail.logout()
        except Exception as e:
            print(f"⚠️ Lỗi đọc email: {e}")
        time.sleep(10)
    return None

# ================= HÀM ĐĂNG NHẬP THỦ CÔNG =================
async def manual_login(page):
    print("🚀 Bắt đầu đăng nhập thủ công...")
    await page.goto("https://login.live.com/", wait_until="domcontentloaded", timeout=60000)
    await asyncio.sleep(4)

    try:
        print("📧 Đang nhập Email...")
        email_input = page.locator('input[type="email"], input[name="loginfmt"], #i0116').first
        await email_input.wait_for(state="visible", timeout=20000)
        await email_input.fill(EMAIL_USER)
        await asyncio.sleep(1)
        await email_input.press("Enter")
        await asyncio.sleep(5)
    except Exception as e:
        print(f"❌ Lỗi ở bước nhập Email: {e}")
        return False

    print("🔍 Đang xử lý trang 'Đăng nhập theo cách khác'...")
    try:
        await asyncio.sleep(2)
        btn = page.get_by_text("Sử dụng mật khẩu của bạn", exact=False).first
        await btn.wait_for(state="visible", timeout=10000)
        print("👉 Đã tìm thấy nút 'Sử dụng mật khẩu', đang click...")
        await btn.click()
        await asyncio.sleep(3)
    except Exception:
        pass 

    try:
        print("🔑 Đang nhập Mật khẩu...")
        password_input = page.locator('input[type="password"], input[name="passwd"], #i0118').first
        await password_input.wait_for(state="visible", timeout=25000) 
        await password_input.fill(EMAIL_PASS)
        await asyncio.sleep(1)
        await password_input.press("Enter")
        await asyncio.sleep(5)
    except Exception as e:
        print(f"❌ Lỗi ở bước nhập Mật khẩu: {e}")
        return False

    if "identity/confirm" in page.url or "proofs" in page.url:
        print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
        otp = get_otp_from_gmail()
        if otp:
            try:
                otp_input = page.locator('input[type="text"], input[name="otc"], #idTxtBx_SAOTCC_OTC, input[type="tel"]').first
                await otp_input.wait_for(state="visible", timeout=20000)
                await otp_input.click()
                await asyncio.sleep(0.5)
                await page.keyboard.type(otp, delay=100)
                await asyncio.sleep(1)
                await otp_input.press("Enter")
                await asyncio.sleep(5)
                print("✅ Đã nhập OTP thành công!")
            except Exception as e:
                print(f"❌ Lỗi nhập OTP: {e}")
                return False
        else:
            return False
    return True

# ================= HÀM CHÍNH =================
async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox"]
        )
        
        # 1. KIỂM TRA PHIÊN ĐĂNG NHẬP CŨ (AUTH.JSON)
        if os.path.exists("auth.json"):
            print("🔄 Tìm thấy phiên đăng nhập cũ (auth.json). Đang thử sử dụng...")
            context = await browser.new_context(
                storage_state="auth.json",
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                locale="vi-VN"
            )
            page = await context.new_page()
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            # Kiểm tra xem có bị đá văng ra trang đăng nhập không
            if "login.live.com" in page.url:
                print("⚠️ Phiên đăng nhập đã hết hạn. Chuyển sang đăng nhập thủ công...")
                await context.close()
                context = await browser.new_context(
                    user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                    locale="vi-VN"
                )
                page = await context.new_page()
                if not await manual_login(page):
                    send_telegram_msg("❌ **LỖI:** Không thể đăng nhập thủ công.")
                    await browser.close()
                    sys.exit(1)
                # Lưu lại phiên mới
                await context.storage_state(path="auth.json")
            else:
                print("✅ Phiên đăng nhập vẫn còn hiệu lực! Đi thẳng vào Rewards.")
        else:
            # Nếu chưa có auth.json, chạy đăng nhập thủ công từ đầu
            context = await browser.new_context(
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
                locale="vi-VN"
            )
            page = await context.new_page()
            if not await manual_login(page):
                send_telegram_msg("❌ **LỖI:** Không thể đăng nhập thủ công.")
                await browser.close()
                sys.exit(1)
            # Lưu phiên sau khi đăng nhập thành công
            await context.storage_state(path="auth.json")
            print("💾 Đã lưu phiên đăng nhập vào auth.json")

        # ============================================================
        # PHẦN CÀY ĐIỂM (CHẠY TRÊN PAGE HIỆN TẠI)
        # ============================================================
        try:
            print("\n🎯 Đang vào trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            if "rewards.bing.com" in page.url:
                print("✅ Đã vào Rewards. Bắt đầu cày điểm!")
                
                # Chấp nhận Cookie
                try:
                    accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                    if await accept_btn.is_visible(timeout=3000):
                        await accept_btn.click()
                        await asyncio.sleep(2)
                except: pass

                # 1. DAILY SET & QUIZ
                print("\n📅 [1/4] Đang làm Daily Set / Quiz...")
                cards = await page.locator('a[href*="daily"], a[href*="quiz"], a[href*="poll"]').all()
                for card in cards:
                    try:
                        if await card.is_visible():
                            await card.click()
                            await asyncio.sleep(random.uniform(4, 7))
                            for _ in range(5):
                                ans_btns = await page.locator('button[class*="answer"], div[class*="choice"], input[type="radio"]').all()
                                if ans_btns:
                                    await random.choice(ans_btns).click()
                                    await asyncio.sleep(2)
                            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
                            await asyncio.sleep(3)
                    except: pass
                print("✅ Đã hoàn thành Daily Set.")

                # 2. READ TO EARN
                print("\n📰 [2/4] Đang đọc báo (Read to Earn)...")
                news_links = await page.locator('a[href*="msn.com"], a[href*="news"]').all()
                for link in news_links[:5]:
                    try:
                        if await link.is_visible():
                            await link.click()
                            await asyncio.sleep(15)
                            await page.go_back()
                            await asyncio.sleep(3)
                    except: pass
                print("✅ Đã hoàn thành đọc báo.")

                # 3. SEARCH PC
                print("\n🖥️ [3/4] Bắt đầu tìm kiếm PC (30 lượt - An toàn)...")
                for i in range(30):
                    await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                    search_box = page.locator('textarea#sb_form_q, input#sb_form_q').first
                    if await search_box.is_visible():
                        await search_box.click()
                        await page.keyboard.type(
                            random.choice(["tin tức mới nhất hôm nay", "thời tiết hà nội ngày mai", "giá vàng trong nước", "lịch thi đấu bóng đá", "review công nghệ mới"]),
                            delay=random.randint(100, 200) 
                        )
                        await asyncio.sleep(1)
                        await page.keyboard.press("Enter")
                        print(f"  [{i+1}/30] Đã tìm PC")
                    
                    if (i + 1) % 10 == 0 and (i + 1) < 30:
                        break_time = random.randint(60, 120)
                        print(f"  ☕ Nghỉ ngơi {break_time}s...")
                        await asyncio.sleep(break_time)
                    else:
                        await asyncio.sleep(random.uniform(20, 35))
                print("✅ Đã cày xong PC Search.")

                # 4. MOBILE SEARCH
                print("\n📱 [4/4] Chuyển sang giả lập Mobile để cày 20 lượt...")
                mobile_context = await browser.new_context(
                    storage_state="auth.json", # Nạp lại auth cho mobile
                    user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
                    viewport={"width": 390, "height": 844},
                    is_mobile=True,
                    has_touch=True,
                    locale="vi-VN"
                )
                mobile_page = await mobile_context.new_page()
                await mobile_page.goto("https://www.bing.com", wait_until="domcontentloaded")
                
                for i in range(20):
                    search_box_mb = mobile_page.locator('textarea#sb_form_q, input#sb_form_q').first
                    if await search_box_mb.is_visible():
                        await search_box_mb.click()
                        await mobile_page.keyboard.type(
                            random.choice(["thời sự mới nhất", "phim hay 2024", "du lịch đà lạt", "ẩm thực đường phố"]),
                            delay=random.randint(100, 200)
                        )
                        await mobile_page.keyboard.press("Enter")
                        print(f"  [{i+1}/20] Đã tìm Mobile")
                    await asyncio.sleep(random.uniform(20, 35))
                
                await mobile_context.close()
                print("✅ Đã cày xong Mobile Search.")

                print("\n🏁 HOÀN THÀNH TOÀN BỘ QUÁ TRÌNH!")
                send_telegram_msg("✅ **BOT ĐÃ CHẠY XONG!**\n\nĐã hoàn thành:\n- Đọc báo\n- Daily Set\n- PC Search\n- Mobile Search\n\nHãy vào kiểm tra điểm nhé!")
                
            else:
                print(f"❌ Không thể vào Rewards. URL hiện tại: {page.url}")
                send_telegram_msg(f"❌ **LỖI:** Không thể vào Rewards. URL: {page.url}")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")
            await page.screenshot(path="debug.png")
            send_telegram_msg(f"❌ **LỖI CÀY ĐIỂM:**\n`{str(e)}`\n\nĐã chụp ảnh debug.png")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
