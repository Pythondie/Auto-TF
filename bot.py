import asyncio
import imaplib
import email
import re
import os
import random
from playwright.async_api import async_playwright

# Lấy thông tin từ Github Secrets
EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS") # Mật khẩu ứng dụng 16 ký tự

# Hàm đọc OTP từ Gmail
def get_otp_from_gmail():
    print("⏳ Đang chờ email chứa mã OTP từ Microsoft...")
    for _ in range(12): # Thử trong 2 phút
        try:
            mail = imaplib.IMAP4_SSL("imap.gmail.com")
            mail.login(EMAIL_USER, GMAIL_APP_PASS)
            mail.select("inbox")
            # Tìm email chưa đọc từ Microsoft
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
                            
                            # Tìm mã 6 số
                            otp_match = re.search(r'\b(\d{6})\b', body)
                            if otp_match:
                                print(f"✅ Lấy được OTP: {otp_match.group(1)}")
                                mail.logout()
                                return otp_match.group(1)
            mail.logout()
        except Exception as e:
            pass
        import time
        time.sleep(10)
    return None

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        )
        page = await context.new_page()

        print("🚀 Bắt đầu đăng nhập...")
        await page.goto("https://login.live.com/")
        
        # Nhập Email
        await page.fill('input[type="email"]', EMAIL_USER)
        await page.click('input[type="submit"]')
        await asyncio.sleep(3)

        # Nhập Password
        try:
            await page.fill('input[type="password"]', EMAIL_PASS)
            await page.click('input[type="submit"]')
            await asyncio.sleep(5)
        except:
            print("⚠️ Không tìm thấy ô mật khẩu, có thể đã đăng nhập sẵn.")

        # Xử lý OTP
        if "identity/confirm" in page.url:
            print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                await page.fill('input[type="text"]', otp)
                await page.click('input[type="submit"]')
                await asyncio.sleep(5)
                print("✅ Đã nhập OTP thành công!")
            else:
                print("❌ Không lấy được OTP. Dừng bot.")
                return

        # Chuyển đến trang Rewards
        await page.goto("https://rewards.bing.com/")
        await asyncio.sleep(5)
        
        if "rewards.bing.com" in page.url:
            print("🎯 Đã vào được Rewards. Bắt đầu cày điểm (PC + Mobile)...")
            # Cày PC (30 lượt)
            for i in range(30):
                await page.goto("https://www.bing.com")
                await page.fill('input#sb_form_q', random.choice(["tin tức", "thời tiết", "bóng đá", "giá vàng"]))
                await page.keyboard.press("Enter")
                await asyncio.sleep(random.uniform(5, 10))
            print("✅ Đã cày xong PC Search.")
            
            # Mobile Search (có thể viết thêm tương tự nếu cần)
        else:
            print("❌ Không thể vào Rewards. Tài khoản có thể bị chặn.")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
