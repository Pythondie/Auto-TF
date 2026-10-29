import asyncio
import imaplib
import email
import re
import os
import random
import time
import sys
from playwright.async_api import async_playwright

# ================= LẤY CẤU HÌNH =================
EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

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

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox"]
        )
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            locale="vi-VN",
            viewport={"width": 1280, "height": 800}
        )
        page = await context.new_page()

        print("🚀 Bắt đầu đăng nhập...")
        await page.goto("https://login.live.com/", wait_until="domcontentloaded", timeout=60000)
        await asyncio.sleep(4)

        # --- BƯỚC 1: NHẬP EMAIL (SỬA LỖI SELECTOR) ---
        try:
            print("📧 Đang nhập Email...")
            # Quét cả 3 loại selector để chắc chắn tìm thấy
            email_input = page.locator('input[type="email"], input[name="loginfmt"], #i0116').first
            await email_input.wait_for(state="visible", timeout=20000)
            await email_input.fill(EMAIL_USER)
            await asyncio.sleep(1)
            await email_input.press("Enter")
            await asyncio.sleep(5)
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Email: {e}")
            await page.screenshot(path="debug_email.png")
            print("📸 Đã chụp ảnh lỗi vào debug_email.png")
            print(f"👉 URL hiện tại: {page.url}")
            try:
                print(f"👉 Tiêu đề trang: {await page.title()}")
                body_text = await page.evaluate("document.body.innerText")
                print(f"👉 Nội dung trang (đoạn đầu):\n{body_text[:500]}")
            except: pass
            await browser.close()
            sys.exit(1)

        # --- BƯỚC 2: XỬ LÝ TRANG "ĐĂNG NHẬP THEO CÁCH KHÁC" ---
        print("🔍 Đang kiểm tra trang 'Đăng nhập theo cách khác'...")
        try:
            await asyncio.sleep(2)
            btn_locator = page.locator('div[role="button"]:has-text("Sử dụng mật khẩu của bạn"), div[role="button"]:has-text("Use your password")').first
            
            if await btn_locator.is_visible(timeout=5000):
                print("👉 Tìm thấy nút 'Sử dụng mật khẩu', đang click...")
                await btn_locator.dispatch_event("click")
                await asyncio.sleep(1)
                try:
                    await btn_locator.click(force=True, timeout=3000)
                except:
                    pass
                await asyncio.sleep(4)
            else:
                print("👉 Form mật khẩu đã hiện sẵn, không cần click.")
        except Exception as e:
            print(f"👉 Không tìm thấy nút (có thể form mật khẩu đã hiện sẵn): {e}")

        # --- BƯỚC 3: NHẬP PASSWORD ---
        try:
            print("🔑 Đang nhập Mật khẩu...")
            password_input = page.locator('input[type="password"], #i0118').first
            await password_input.wait_for(state="visible", timeout=20000)
            await password_input.fill(EMAIL_PASS)
            await asyncio.sleep(1)
            await password_input.press("Enter")
            await asyncio.sleep(5)
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Mật khẩu: {e}")
            await page.screenshot(path="debug_password.png")
            print("📸 Đã chụp ảnh lỗi vào debug_password.png")
            await browser.close()
            sys.exit(1)

        # --- BƯỚC 4: XỬ LÝ OTP ---
        if "identity/confirm" in page.url or "proofs" in page.url:
            print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                try:
                    print("👉 Đang tìm ô nhập OTP...")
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
                    await page.screenshot(path="debug_otp.png")
                    await browser.close()
                    sys.exit(1)
            else:
                print("❌ Không lấy được OTP.")
                await browser.close()
                sys.exit(1)

        # --- BƯỚC 5: CÀY ĐIỂM ---
        try:
            print("🎯 Đang vào trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            if "rewards.bing.com" in page.url:
                print("✅ Đã vào Rewards. Bắt đầu cày điểm!")
                for i in range(30):
                    await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                    search_box = page.locator('textarea#sb_form_q, input#sb_form_q').first
                    if await search_box.is_visible():
                        await search_box.click()
                        await page.keyboard.type(
                            random.choice(["tin tức mới nhất", "thời tiết hôm nay", "giá vàng", "bóng đá", "công nghệ ai"]),
                            delay=random.randint(50, 100)
                        )
                        await page.keyboard.press("Enter")
                        print(f"  [{i+1}/30] Đã tìm PC")
                    await asyncio.sleep(random.uniform(8, 15))
                print("🏁 HOÀN THÀNH TÌM KIẾM PC!")
            else:
                print(f"❌ Không thể vào Rewards. URL hiện tại: {page.url}")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
