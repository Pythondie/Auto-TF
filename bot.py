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
        except Exception:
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

        # --- CÀY ĐIỂM TỔNG HỢP ---
        try:
            print("🎯 Đang vào trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            # Xử lý Cookie nếu có
            try:
                accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                if await accept_btn.is_visible():
                    await accept_btn.click()
            except: pass

            # 1. LÀM DAILY SET & MORE ACTIVITIES
            print("📅 Đang tìm và làm Daily Set / Activities...")
            # Tìm tất cả các thẻ link có chứa chữ daily, quiz, poll
            cards = await page.locator('a[href*="daily"], a[href*="quiz"], a[href*="poll"]').all()
            for card in cards:
                try:
                    if await card.is_visible():
                        await card.click()
                        await asyncio.sleep(random.uniform(5, 8)) # Đợi trang load
                        
                        # Nếu là Quiz, cố gắng click các đáp án
                        for _ in range(5):
                            ans_btns = await page.locator('button[class*="answer"], div[class*="choice"]').all()
                            if ans_btns:
                                await random.choice(ans_btns).click()
                                await asyncio.sleep(2)
                        
                        # Quay lại trang Rewards
                        await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
                        await asyncio.sleep(3)
                except: pass
            print("✅ Đã cố gắng hoàn thành Daily Set.")

            # 2. READ TO EARN (ĐỌC BÁO)
            print("📰 Đang tìm bài báo để đọc (Read to Earn)...")
            # Tìm các bài báo trên trang chủ Rewards (thường có class chứa chữ 'news' hoặc 'article')
            news_links = await page.locator('a[href*="msn.com"], a[href*="news"]').all()
            for link in news_links[:5]: # Chỉ đọc 5 bài
                try:
                    if await link.is_visible():
                        await link.click()
                        print("   -> Đang đọc bài báo...")
                        await asyncio.sleep(15) # Đợi 15s để tính điểm đọc báo
                        await page.go_back()
                        await asyncio.sleep(3)
                except: pass
            print("✅ Đã cố gắng đọc báo.")

            # 3. SEARCH (PC & MOBILE)
            print("🖥️ Bắt đầu tìm kiếm PC...")
            for i in range(30):
                await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                search_box = page.locator('textarea#sb_form_q, input#sb_form_q').first
                if await search_box.is_visible():
                    await search_box.click()
                    await page.keyboard.type(random.choice(["thời tiết hà nội", "tin tức công nghệ", "giá vàng hôm nay"]), delay=50)
                    await page.keyboard.press("Enter")
                await asyncio.sleep(random.uniform(6, 10))

            print("🏁 HOÀN THÀNH TẤT CẢ TÁC VỤ (Hy vọng có điểm).")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
