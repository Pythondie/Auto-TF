import asyncio
import imaplib
import email
import re
import os
import random
import time
import requests
from bs4 import BeautifulSoup
from playwright.async_api import async_playwright

# ================= LẤY THÔNG TIN TỪ GITHUB SECRETS =================
EMAIL_USER = os.getenv("ACCOUNT_1_EMAIL")
EMAIL_PASS = os.getenv("ACCOUNT_1_PASSWORD")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

# ================= HÀM TẠO TỪ KHÓA ĐỘNG (AI) =================
def get_dynamic_keywords(count=50):
    print("🔍 Đang lấy từ khóa động từ Google Trends & Wikipedia...")
    keywords = []
    headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
    
    try:
        trends_url = "https://trends.google.com/trending/rss?geo=VN"
        res = requests.get(trends_url, timeout=10, headers=headers)
        soup = BeautifulSoup(res.text, 'xml')
        for item in soup.find_all('title')[:count//2]:
            if item.text and item.text != "Daily Search Trends":
                keywords.append(item.text.strip())
    except Exception: pass

    try:
        wiki_url = f"https://vi.wikipedia.org/w/api.php?action=query&list=random&rnnamespace=0&rnlimit={count//2}&format=json"
        res = requests.get(wiki_url, timeout=10, headers=headers).json()
        for item in res['query']['random']:
            keywords.append(item['title'])
    except Exception: pass

    if len(keywords) < 10:
        keywords.extend(["thời tiết hôm nay", "tin tức mới nhất", "giá vàng", "bóng đá", "công nghệ ai"])
    
    random.shuffle(keywords)
    return keywords

# ================= HÀM ĐỌC OTP TỪ GMAIL =================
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

# ================= HÀM GÕ PHÍM GIỐNG NGƯỜI THẬT =================
async def human_typing(page, selector, text):
    await page.click(selector)
    await asyncio.sleep(random.uniform(0.5, 1.0))
    await page.keyboard.press("Control+A")
    await page.keyboard.press("Backspace")
    for char in text:
        await page.keyboard.type(char, delay=random.randint(60, 150))
    await asyncio.sleep(random.uniform(0.5, 1.5))
    await page.keyboard.press("Enter")

# ================= HÀM CHÍNH =================
async def main():
    keywords = get_dynamic_keywords(50)

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            locale="vi-VN"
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
                    await page.keyboard.press("Enter")
                    await asyncio.sleep(5)
                    print("✅ Đã nhập OTP thành công!")
                except Exception as e:
                    print(f"❌ Lỗi nhập OTP: {e}")
                    await browser.close()
                    return
            else:
                await browser.close()
                return

        # --- BƯỚC 5: CÀY ĐIỂM TỔNG HỢP (NÂNG CẤP) ---
        try:
            print("🎯 Đang vào trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await asyncio.sleep(5)
            
            if "rewards.bing.com" in page.url:
                print("✅ Đã vào Rewards. Bắt đầu cày điểm!")
                
                # Xử lý Cookie
                try:
                    accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                    if await accept_btn.is_visible():
                        await accept_btn.click()
                except: pass

                # 1. LÀM DAILY SET & QUIZ
                print("📅 Đang làm Daily Set / Activities...")
                cards = await page.locator('a[href*="daily"], a[href*="quiz"], a[href*="poll"]').all()
                for card in cards:
                    try:
                        if await card.is_visible():
                            await card.click()
                            await asyncio.sleep(random.uniform(5, 8))
                            # Click đáp án
                            for _ in range(5):
                                ans_btns = await page.locator('button[class*="answer"], div[class*="choice"]').all()
                                if ans_btns:
                                    await random.choice(ans_btns).click()
                                    await asyncio.sleep(2)
                            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
                            await asyncio.sleep(3)
                    except: pass
                print("✅ Đã xong Daily Set.")

                # 2. READ TO EARN
                print("📰 Đang đọc báo (Read to Earn)...")
                news_links = await page.locator('a[href*="msn.com"], a[href*="news"]').all()
                for link in news_links[:5]:
                    try:
                        if await link.is_visible():
                            await link.click()
                            await asyncio.sleep(15)
                            await page.go_back()
                            await asyncio.sleep(3)
                    except: pass
                print("✅ Đã đọc báo xong.")

                # 3. SEARCH PC
                print("🖥️ Bắt đầu tìm kiếm PC (30 lượt)...")
                for i in range(30):
                    await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                    search_box = page.locator('input#sb_form_q').first
                    if await search_box.is_visible():
                        await human_typing(page, 'input#sb_form_q', random.choice(keywords))
                        print(f"  [{i+1}/30] Đã tìm PC")
                    await asyncio.sleep(random.uniform(8, 15))

                # 4. SEARCH MOBILE
                print("📱 Bắt đầu tìm kiếm Mobile (20 lượt)...")
                mobile_context = await browser.new_context(
                    user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1",
                    viewport={"width": 390, "height": 844},
                    is_mobile=True,
                    has_touch=True,
                    locale="vi-VN"
                )
                mobile_page = await mobile_context.new_page()
                cookies = await context.cookies()
                await mobile_context.add_cookies(cookies)
                
                await mobile_page.goto("https://www.bing.com", wait_until="domcontentloaded")
                for i in range(20):
                    search_box_mb = mobile_page.locator('input#sb_form_q').first
                    if await search_box_mb.is_visible():
                        await human_typing(mobile_page, 'input#sb_form_q', random.choice(keywords))
                        print(f"  [{i+1}/20] Đã tìm Mobile")
                    await asyncio.sleep(random.uniform(8, 15))
                
                await mobile_context.close()
                print("🏁 HOÀN THÀNH TOÀN BỘ QUÁ TRÌNH!")
                
            else:
                print(f"❌ Không thể vào Rewards. URL hiện tại: {page.url}")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
