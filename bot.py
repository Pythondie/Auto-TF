import asyncio
import imaplib
import email
import re
import os
import random
import time
from playwright.async_api import async_playwright

# Lấy thông tin từ Github Secrets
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
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
        )
        page = await context.new_page()

        print("🚀 Bắt đầu đăng nhập...")
        await page.goto("https://login.live.com/", wait_until="domcontentloaded", timeout=60000)
        await asyncio.sleep(4)

        # --- BƯỚC 1: NHẬP EMAIL ---
        try:
            print("📧 Đang nhập Email...")
            await page.wait_for_selector('input[type="email"], input[name="loginfmt"]', state="visible", timeout=15000)
            email_input = page.locator('input[type="email"], input[name="loginfmt"]').first
            await email_input.fill(EMAIL_USER)
            await asyncio.sleep(1)
            await email_input.press("Enter")
            await asyncio.sleep(4)
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Email: {e}")
            await browser.close()
            return

        # --- BƯỚC 2: XỬ LÝ TRANG "SIGN IN ANOTHER WAY" ---
        try:
            use_pass_btn = page.locator('text="Use your password"').first
            if await use_pass_btn.is_visible(timeout=5000):
                print("👉 Tìm thấy nút 'Use your password', đang click...")
                await use_pass_btn.click()
                await asyncio.sleep(3)
        except Exception:
            pass

        # --- BƯỚC 3: NHẬP PASSWORD ---
        try:
            print("🔑 Đang nhập Mật khẩu...")
            await page.wait_for_selector('input[type="password"], input[name="passwd"], #i0118', state="visible", timeout=15000)
            pass_input = page.locator('input[type="password"], input[name="passwd"], #i0118').first
            await pass_input.fill(EMAIL_PASS)
            await asyncio.sleep(1)
            await pass_input.press("Enter")
            await asyncio.sleep(5)
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Mật khẩu: {e}")
            await browser.close()
            return

        # --- BƯỚC 4: XỬ LÝ OTP (ĐÃ NÂNG CẤP) ---
        if "identity/confirm" in page.url or "proofs" in page.url:
            print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                try:
                    print("👉 Đang tìm ô nhập OTP...")
                    # Thêm ID #idTxtBx_SAOTCC_OTC (ID chuẩn của Microsoft) và tăng thời gian chờ
                    otp_input = page.locator('input[type="text"], input[name="otc"], #idTxtBx_SAOTCC_OTC, input[type="tel"]').first
                    await otp_input.wait_for(state="visible", timeout=20000)
                    
                    # Dùng click và gõ phím thay vì fill() để giống người thật
                    await otp_input.click()
                    await asyncio.sleep(0.5)
                    await page.keyboard.type(otp, delay=100)
                    await asyncio.sleep(1)
                    await page.keyboard.press("Enter")
                    await asyncio.sleep(5)
                    print("✅ Đã nhập OTP thành công!")
                except Exception as e:
                    print(f"❌ Lỗi nhập OTP: {e}")
                    # IN RA NỘI DUNG TRANG NẾU VẪN LỖI
                    print("\n--- NỘI DUNG TRANG LÚC NÀY ---")
                    try: print((await page.evaluate("document.body.innerText"))[:500])
                    except: pass
                    print("------------------------------\n")
                    await browser.close()
                    return
            else:
                await browser.close()
                return

        # --- BƯỚC 5: CÀY ĐIỂM ---
        try:
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            if "rewards.bing.com" in page.url:
                print("🎯 Đã vào được Rewards. Bắt đầu cày điểm...")
                for i in range(30):
                    await page.goto("https://www.bing.com")
                    search_box = page.locator('input#sb_form_q')
                    if await search_box.is_visible():
                        await search_box.fill(random.choice(["tin tức", "thời tiết", "bóng đá", "giá vàng"]))
                        await search_box.press("Enter")
                    await asyncio.sleep(random.uniform(5, 10))
                print("✅ Đã cày xong PC Search.")
            else:
                print(f"❌ Không thể vào Rewards. URL hiện tại: {page.url}")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
