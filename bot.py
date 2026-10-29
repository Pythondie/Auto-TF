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

        # ============================================================
        # PHẦN 1: ĐĂNG NHẬP (GIỮ NGUYÊN BẢN ĐÃ CHẠY THÀNH CÔNG)
        # ============================================================
        print("🚀 Bắt đầu đăng nhập...")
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
            await browser.close()
            sys.exit(1)

        print("🔍 Đang xử lý trang 'Đăng nhập theo cách khác'...")
        try:
            await asyncio.sleep(2)
            btn = page.get_by_text("Sử dụng mật khẩu của bạn", exact=False).first
            await btn.wait_for(state="visible", timeout=10000)
            print("👉 Đã tìm thấy nút 'Sử dụng mật khẩu', đang click...")
            await btn.click()
            await asyncio.sleep(3)
        except Exception:
            pass # Có thể form đã hiện sẵn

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
            await page.screenshot(path="debug.png") 
            await browser.close()
            sys.exit(1)

        # Xử lý OTP nếu bị chặn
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
                    await browser.close()
                    sys.exit(1)
            else:
                await browser.close()
                sys.exit(1)

        # ============================================================
        # PHẦN 2: CÀY ĐIỂM TỔNG HỢP
        # ============================================================
        try:
            print("\n🎯 Đã đăng nhập thành công! Chuyển đến trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)

            # Chấp nhận Cookie nếu có
            try:
                accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                if await accept_btn.is_visible(timeout=3000):
                    await accept_btn.click()
                    await asyncio.sleep(2)
            except: pass

            # --------------------------------------------------------
            # 2.1. ĐIỂM DANH & DAILY SET (Nhiệm vụ hàng ngày)
            # --------------------------------------------------------
            print("\n📅 [1/4] Đang tìm và làm Daily Set / Quiz / Điểm danh...")
            # Tìm các thẻ link chứa từ khóa nhiệm vụ
            cards = await page.locator('a[href*="daily"], a[href*="quiz"], a[href*="poll"], div[class*="dailySet"] a').all()
            for card in cards:
                try:
                    if await card.is_visible():
                        await card.click()
                        await asyncio.sleep(random.uniform(4, 7))
                        
                        # Cố gắng click các đáp án trắc nghiệm (nếu có)
                        for _ in range(5):
                            ans_btns = await page.locator('button[class*="answer"], div[class*="choice"], input[type="radio"]').all()
                            if ans_btns:
                                await random.choice(ans_btns).click()
                                await asyncio.sleep(2)
                        
                        # Quay lại trang chủ
                        await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
                        await asyncio.sleep(3)
                except Exception:
                    pass
            print("✅ Đã hoàn thành Daily Set (nếu có).")

            # --------------------------------------------------------
            # 2.2. ĐỌC BÁO (Read to Earn)
            # --------------------------------------------------------
            print("\n📰 [2/4] Đang tìm bài báo để đọc (Read to Earn)...")
            news_links = await page.locator('a[href*="msn.com"], a[href*="news"]').all()
            for link in news_links[:6]: # Thường tối đa được 5-6 bài
                try:
                    if await link.is_visible():
                        await link.click()
                        print("   -> Đang đọc bài báo trong 15 giây...")
                        await asyncio.sleep(15)
                        await page.go_back()
                        await asyncio.sleep(3)
                except Exception:
                    pass
            print("✅ Đã hoàn thành đọc báo.")

            # --------------------------------------------------------
            # 2.3. TÌM KIẾM TRÊN PC (PC Search)
            # --------------------------------------------------------
            print("\n🖥️ [3/4] Bắt đầu tìm kiếm PC (30 lượt - Chế độ an toàn)...")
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
                
                # Nghỉ ngơi
                if (i + 1) % 10 == 0 and (i + 1) < 30:
                    break_time = random.randint(60, 120)
                    print(f"  ☕ Đã tìm 10 lượt. Nghỉ ngơi {break_time}s...")
                    await asyncio.sleep(break_time)
                else:
                    await asyncio.sleep(random.uniform(20, 35))
            print("✅ Đã cày xong PC Search.")

            # --------------------------------------------------------
            # 2.4. TÌM KIẾM TRÊN MOBILE (Mobile Search)
            # --------------------------------------------------------
            print("\n📱 [4/4] Chuyển sang giả lập Mobile để cày 20 lượt...")
            # Tạo context mới giả lập iPhone
            mobile_context = await browser.new_context(
                user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
                viewport={"width": 390, "height": 844},
                is_mobile=True,
                has_touch=True,
                locale="vi-VN"
            )
            mobile_page = await mobile_context.new_page()
            
            # Copy cookies từ PC sang Mobile để không phải đăng nhập lại
            cookies = await context.cookies()
            await mobile_context.add_cookies(cookies)
            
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

            print("\n🏁🏁🏁 HOÀN THÀNH TOÀN BỘ QUÁ TRÌNH CÀY ĐIỂM! 🏁🏁🏁")

        except Exception as e:
            print(f"\n❌ Có lỗi xảy ra trong quá trình cày điểm: {e}")
            await page.screenshot(path="debug_rewards.png")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
