import asyncio
import imaplib
import email
import re
import os
import random
import time
import sys
import requests
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

# ================= LẤY CẤU HÌNH =================
EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

def get_dynamic_keywords(count=50):
    print("🔍 Đang lấy từ khóa...")
    keywords = []
    try:
        trends_url = "https://trends.google.com/trending/rss?geo=VN"
        res = requests.get(trends_url, timeout=10)
        soup = BeautifulSoup(res.text, 'xml')
        for item in soup.find_all('title')[:count//2]:
            if item.text and item.text != "Daily Search Trends":
                keywords.append(item.text.strip())
    except Exception as e:
        print(f"⚠️ Lỗi Google Trends: {e}")

    try:
        wiki_url = f"https://vi.wikipedia.org/w/api.php?action=query&list=random&rnnamespace=0&rnlimit={count//2}&format=json"
        res = requests.get(wiki_url, timeout=10).json()
        for item in res['query']['random']:
            keywords.append(item['title'])
    except Exception as e:
        print(f"⚠️ Lỗi Wikipedia: {e}")

    if len(keywords) < 10:
        keywords.extend(["thời tiết hôm nay", "tin tức mới nhất", "giá vàng", "bóng đá"])
    random.shuffle(keywords)
    return keywords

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

async def human_typing(page, selector, text):
    await page.click(selector)
    await asyncio.sleep(random.uniform(0.5, 1.0))
    await page.keyboard.press("Control+A")
    await page.keyboard.press("Backspace")
    for char in text:
        await page.keyboard.type(char, delay=random.randint(60, 150))
    await asyncio.sleep(random.uniform(0.5, 1.5))
    await page.keyboard.press("Enter")

async def main():
    keywords = get_dynamic_keywords(50)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True, args=["--disable-blink-features=AutomationControlled"])
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            viewport={"width": 1280, "height": 800},
            locale="vi-VN"
        )
        page = await context.new_page()

        print("🚀 Bắt đầu đăng nhập...")
        await page.goto("https://login.live.com/", wait_until="domcontentloaded", timeout=60000)
        await asyncio.sleep(4)

        # --- ĐĂNG NHẬP ---
        try:
            print("📧 Đang nhập Email...")
            await page.wait_for_selector('input[type="email"]', state="visible", timeout=15000)
            await page.locator('input[type="email"]').first.fill(EMAIL_USER)
            await page.keyboard.press("Enter")
            await asyncio.sleep(4)
            
            # SỬA LỖI TẠI ĐÂY: Tìm nút cả tiếng Anh và tiếng Việt
            print("🔍 Đang kiểm tra trang 'Đăng nhập theo cách khác'...")
            try:
                # Tìm thẻ div hoặc thẻ a có chứa chữ "Sử dụng mật khẩu" hoặc "Use your password"
                use_pass_btn = page.locator('text="Sử dụng mật khẩu của bạn", text="Use your password"').first
                if await use_pass_btn.is_visible(timeout=5000):
                    print("👉 Đã tìm thấy nút 'Sử dụng mật khẩu', đang click...")
                    await use_pass_btn.click()
                    await asyncio.sleep(3)
            except Exception:
                print("👉 Không thấy nút phụ, có thể form mật khẩu đã hiện sẵn.")
                
            print("🔑 Đang nhập Mật khẩu...")
            await page.wait_for_selector('input[type="password"], #i0118', state="visible", timeout=15000)
            await page.locator('input[type="password"], #i0118').first.fill(EMAIL_PASS)
            await page.keyboard.press("Enter")
            await asyncio.sleep(5)
        except Exception as e:
            print(f"❌ Lỗi đăng nhập: {e}")
            print(f"👉 URL hiện tại: {page.url}")
            await page.screenshot(path="debug.png")
            await browser.close()
            sys.exit(1)

        # --- XỬ LÝ OTP ---
        if "identity/confirm" in page.url or "proofs" in page.url:
            print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                try:
                    print("👉 Đang tìm ô nhập OTP...")
                    otp_input = page.locator('input[type="text"], input[type="tel"], input[name="otc"], #idTxtBx_SAOTCC_OTC').first
                    await otp_input.wait_for(state="visible", timeout=20000)
                    
                    await otp_input.click()
                    await asyncio.sleep(0.5)
                    await page.keyboard.type(otp, delay=100)
                    await asyncio.sleep(1)
                    await page.keyboard.press("Enter")
                    await asyncio.sleep(5)
                    print("✅ Đã nhập OTP thành công!")
                except Exception as e:
                    print(f"❌ Lỗi nhập OTP: {e}")
                    await page.screenshot(path="debug.png")
                    await browser.close()
                    sys.exit(1)
            else:
                print("❌ Không lấy được OTP.")
                await browser.close()
                sys.exit(1)

        # --- CÀY ĐIỂM ---
        try:
            print("🎯 Đang vào trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            try:
                accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                if await accept_btn.is_visible():
                    await accept_btn.click()
            except: pass

            print("🖥️ Bắt đầu tìm kiếm PC (30 lượt)...")
            for i in range(30):
                await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                search_box = page.locator('textarea#sb_form_q, input#sb_form_q').first
                if await search_box.is_visible():
                    await human_typing(page, 'textarea#sb_form_q, input#sb_form_q', random.choice(keywords))
                    print(f"  [{i+1}/30] Đã tìm PC")
                await asyncio.sleep(random.uniform(8, 15))
            
            print("🏁 HOÀN THÀNH TÌM KIẾM PC!")
            
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
