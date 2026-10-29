import asyncio
import imaplib
import email
import re
import os
import random
import time
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout

# Lấy thông tin từ Github Secrets
EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

# Hàm đọc OTP từ Gmail
def get_otp_from_gmail():
    print("⏳ Đang chờ email chứa mã OTP từ Microsoft...")
    for _ in range(18): # Thử trong 3 phút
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
            print(f"⚠️ Lỗi khi đọc email: {e}")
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
        await page.goto("https://login.live.com/", wait_until="domcontentloaded")
        await asyncio.sleep(3)

        # --- BƯỚC 1: NHẬP EMAIL ---
        try:
            print("📧 Đang nhập Email...")
            # Chờ trang load xong
            await page.wait_for_selector('input[type="email"], input[name="loginfmt"]', state="visible", timeout=15000)
            email_input = page.locator('input[type="email"], input[name="loginfmt"]').first
            await email_input.fill(EMAIL_USER)
            await asyncio.sleep(random.uniform(1, 2))
            
            # Nhấn Enter
            await email_input.press("Enter")
            # Chờ mạng tải xong (tránh bị lỗi do trang load chậm)
            await page.wait_for_load_state("networkidle")
            await asyncio.sleep(3)
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Email: {e}")
            await browser.close()
            return

        # --- BƯỚC 2: NHẬP PASSWORD ---
        try:
            print("🔑 Đang nhập Mật khẩu...")
            # Thêm ID #i0118 (ID chuẩn của ô mật khẩu Microsoft)
            await page.wait_for_selector('input[type="password"], input[name="passwd"], #i0118', state="visible", timeout=15000)
            pass_input = page.locator('input[type="password"], input[name="passwd"], #i0118').first
            await pass_input.fill(EMAIL_PASS)
            await asyncio.sleep(random.uniform(1, 2))
            
            # Nhấn Enter để submit
            await pass_input.press("Enter")
            await page.wait_for_load_state("networkidle")
            await asyncio.sleep(5)
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Mật khẩu: {e}")
            # IN RA THÔNG TIN ĐỂ DEBUG
            print(f"👉 URL hiện tại: {page.url}")
            print(f"👉 Tiêu đề trang: {await page.title()}")
            page_text = await page.evaluate("document.body.innerText")
            print(f"👉 Nội dung trang (đoạn đầu):\n{page_text[:500]}")
            
            await browser.close()
            return

        # --- BƯỚC 3: XỬ LÝ OTP (NẾU CÓ) ---
        if "identity/confirm" in page.url or "proofs" in page.url:
            print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                try:
                    await page.wait_for_selector('input[type="text"], input[name="otc"]', state="visible", timeout=10000)
                    otp_input = page.locator('input[type="text"], input[name="otc"]').first
                    await otp_input.fill(otp)
                    await asyncio.sleep(1)
                    await otp_input.press("Enter")
                    await page.wait_for_load_state("networkidle")
                    await asyncio.sleep(5)
                    print("✅ Đã nhập OTP thành công!")
                except Exception as e:
                    print(f"❌ Lỗi khi nhập OTP: {e}")
                    await browser.close()
                    return
            else:
                print("❌ Không lấy được OTP. Dừng bot.")
                await browser.close()
                return

        # --- BƯỚC 4: VÀO REWARDS VÀ CÀY ĐIỂM ---
        try:
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            if "rewards.bing.com" in page.url:
                print("🎯 Đã vào được Rewards. Bắt đầu cày điểm PC Search...")
                for i in range(30):
                    await page.goto("https://www.bing.com")
                    search_box = page.locator('input#sb_form_q')
                    if await search_box.is_visible():
                        await search_box.fill(random.choice(["tin tức", "thời tiết", "bóng đá", "giá vàng"]))
                        await search_box.press("Enter")
                    await asyncio.sleep(random.uniform(5, 10))
                print("✅ Đã cày xong PC Search.")
            else:
                print("❌ Không thể vào Rewards. Tài khoản có thể bị chặn.")
                print(f"👉 URL hiện tại: {page.url}")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
