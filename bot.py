import asyncio
import imaplib
import email
import re
import os
import random
import time
from playwright.async_api import async_playwright

EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

def get_otp_from_gmail():
    print("⏳ Đang chờ email chứa mã OTP từ Microsoft...")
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
            pass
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
        await page.goto("https://login.live.com/", wait_until="domcontentloaded", timeout=60000)
        await asyncio.sleep(4)

        # --- ĐĂNG NHẬP ---
        try:
            await page.wait_for_selector('input[type="email"]', state="visible", timeout=15000)
            await page.locator('input[type="email"]').first.fill(EMAIL_USER)
            await page.keyboard.press("Enter")
            await asyncio.sleep(4)
            
            use_pass_btn = page.locator('text="Use your password"').first
            if await use_pass_btn.is_visible(timeout=5000):
                await use_pass_btn.click()
                await asyncio.sleep(3)
                
            await page.wait_for_selector('input[type="password"]', state="visible", timeout=15000)
            await page.locator('input[type="password"]').first.fill(EMAIL_PASS)
            await page.keyboard.press("Enter")
            await asyncio.sleep(5)
        except Exception as e:
            print(f"❌ Lỗi đăng nhập: {e}")
            await browser.close()
            return

        # --- XỬ LÝ OTP ---
        if "identity/confirm" in page.url or "proofs" in page.url:
            print("⚠️ Đang lấy OTP từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                try:
                    otp_input = page.locator('input[type="text"], #idTxtBx_SAOTCC_OTC').first
                    await otp_input.wait_for(state="visible", timeout=15000)
                    await page.keyboard.type(otp, delay=100)
                    await page.keyboard.press("Enter")
                    await asyncio.sleep(5)
                except Exception:
                    await browser.close()
                    return
            else:
                await browser.close()
                return

        # --- CÀY ĐIỂM (FIX LỖI COOKIE) ---
        try:
            print("🎯 Đang vào Bing để cày điểm...")
            # 1. Chấp nhận Cookie trước khi tìm kiếm
            await page.goto("https://www.bing.com", wait_until="domcontentloaded")
            await asyncio.sleep(3)
            try:
                # Tìm và bấm nút Accept/Chấp nhận cookie
                accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                if await accept_btn.is_visible():
                    await accept_btn.click()
                    print("🍪 Đã xử lý bảng Cookie.")
            except:
                pass

            # 2. Cày PC Search
            print("🖥️ Bắt đầu tìm kiếm PC...")
            for i in range(30):
                await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                search_box = page.locator('textarea#sb_form_q, input#sb_form_q').first
                if await search_box.is_visible():
                    await search_box.click()
                    # Dùng từ khóa dài hơn chút
                    keyword = random.choice(["thời tiết hà nội hôm nay", "tin tức công nghệ mới nhất", "giá vàng hôm nay bao nhiêu"])
                    await page.keyboard.type(keyword, delay=random.randint(50, 100))
                    await asyncio.sleep(1)
                    await page.keyboard.press("Enter")
                    print(f"  [{i+1}/30] Đã tìm: {keyword}")
                
                # Chờ lâu hơn (10-15s) để Microsoft kịp xác nhận
                await asyncio.sleep(random.uniform(10, 15))
                
            print("✅ Đã chạy xong PC Search (Hy vọng được cộng điểm).")

        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
