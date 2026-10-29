import asyncio
import imaplib
import email
import re
import os
import random
import time
import sys
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout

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
        # Sử dụng headless=True với các tham số chống phát hiện
        browser = await p.chromium.launch(
            headless=True,
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage"
            ]
        )
        context = await browser.new_context(
            user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            locale="vi-VN",
            viewport={"width": 1280, "height": 800}
        )
        page = await context.new_page()

        print("🚀 Bắt đầu đăng nhập...")
        await page.goto("https://login.live.com/", wait_until="domcontentloaded", timeout=60000)
        await page.wait_for_load_state("networkidle")
        await asyncio.sleep(4)

        # ============================================================
        # BƯỚC 1: NHẬP EMAIL
        # ============================================================
        try:
            print("📧 Đang nhập Email...")
            # Selector chính xác của Microsoft
            email_input = page.locator("#i0116")
            await email_input.wait_for(state="visible", timeout=20000)
            await email_input.fill(EMAIL_USER)
            await asyncio.sleep(1)
            # Dùng Enter thay vì click nút (theo khuyến nghị từ tài liệu)
            await email_input.press("Enter")
            await page.wait_for_load_state("networkidle")
            await asyncio.sleep(5)
            print("✅ Đã nhập Email")
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Email: {e}")
            await browser.close()
            return

        # ============================================================
        # BƯỚC 2: XỬ LÝ TRANG "ĐĂNG NHẬP THEO CÁCH KHÁC" (SỬ DỤNG PROMISE.ANY)
        # ============================================================
        print("🔍 Đang kiểm tra trang 'Đăng nhập theo cách khác'...")
        
        # Tạo locator cho nút "Sử dụng mật khẩu của bạn"
        use_pass_btn = page.get_by_role("button", name=re.compile(r"Sử dụng mật khẩu|Use your password", re.IGNORECASE))
        # Locator cho ô mật khẩu
        password_input = page.locator("#i0118")

        try:
            # Sử dụng Promise.any để chờ đồng thời 2 khả năng:
            # A) Nút "Sử dụng mật khẩu" xuất hiện -> Click -> Chờ form mật khẩu
            # B) Form mật khẩu xuất hiện sẵn -> Không cần click
            await asyncio.wait_for(
                asyncio.gather(
                    # Nhánh A: Click nút nếu có
                    (async () => {
                        try:
                            await use_pass_btn.wait_for(state="visible", timeout=8000)
                            print("👉 Tìm thấy nút 'Sử dụng mật khẩu', đang click...")
                            # Dùng dispatchEvent để kích hoạt sự kiện React
                            await use_pass_btn.dispatch_event("click")
                            await asyncio.sleep(1)
                            # Dự phòng: thử click bằng Playwright nếu dispatch không hiệu quả
                            try:
                                await use_pass_btn.click(timeout=3000)
                            except:
                                pass
                            print("👉 Đã click nút 'Sử dụng mật khẩu'")
                        except PlaywrightTimeout:
                            print("👉 Không thấy nút 'Sử dụng mật khẩu' (có thể form đã hiện sẵn)")
                    })(),
                    # Nhánh B: Chờ form mật khẩu xuất hiện (dù bằng cách nào)
                    (async () => {
                        await password_input.wait_for(state="visible", timeout=25000)
                        print("👉 Form mật khẩu đã hiển thị!")
                    })()
                ),
                timeout=30  # Tổng thời gian chờ tối đa 30 giây
            )
        except asyncio.TimeoutError:
            print("❌ Cả nút và form mật khẩu đều không xuất hiện trong 30 giây!")
            await page.screenshot(path="debug_step2.png")
            await browser.close()
            sys.exit(1)
        except Exception as e:
            print(f"⚠️ Lỗi trong quá trình chờ: {e}")

        # ============================================================
        # BƯỚC 3: NHẬP MẬT KHẨU (SỬ DỤNG ENTER THAY VÌ CLICK)
        # ============================================================
        try:
            print("🔑 Đang nhập Mật khẩu...")
            await password_input.wait_for(state="visible", timeout=15000)
            await password_input.fill(EMAIL_PASS)
            await asyncio.sleep(1)
            # Dùng Enter thay vì click nút submit (theo khuyến nghị từ tài liệu)
            await password_input.press("Enter")
            await page.wait_for_load_state("networkidle")
            await asyncio.sleep(5)
            print("✅ Đã nhập Mật khẩu")
        except Exception as e:
            print(f"❌ Lỗi ở bước nhập Mật khẩu: {e}")
            await page.screenshot(path="debug_step3.png")
            await browser.close()
            sys.exit(1)

        # ============================================================
        # BƯỚC 4: XỬ LÝ OTP
        # ============================================================
        if "identity/confirm" in page.url or "proofs" in page.url:
            print("⚠️ Bị chặn bởi xác minh danh tính. Đang lấy mã từ Gmail...")
            otp = get_otp_from_gmail()
            if otp:
                try:
                    print("👉 Đang tìm ô nhập OTP...")
                    # Tìm ô nhập OTP với nhiều selector dự phòng
                    otp_input = page.locator('input[type="text"], input[name="otc"], #idTxtBx_SAOTCC_OTC, input[type="tel"]').first
                    await otp_input.wait_for(state="visible", timeout=20000)
                    await otp_input.click()
                    await asyncio.sleep(0.5)
                    # Gõ từng ký tự để giống người thật
                    await page.keyboard.type(otp, delay=100)
                    await asyncio.sleep(1)
                    await otp_input.press("Enter")
                    await page.wait_for_load_state("networkidle")
                    await asyncio.sleep(5)
                    print("✅ Đã nhập OTP thành công!")
                except Exception as e:
                    print(f"❌ Lỗi nhập OTP: {e}")
                    await page.screenshot(path="debug_step4.png")
                    await browser.close()
                    sys.exit(1)
            else:
                print("❌ Không lấy được OTP.")
                await browser.close()
                sys.exit(1)

        # ============================================================
        # BƯỚC 5: CÀY ĐIỂM
        # ============================================================
        try:
            print("🎯 Đang vào trang Rewards...")
            await page.goto("https://rewards.bing.com/", wait_until="domcontentloaded")
            await page.wait_for_load_state("networkidle")
            await asyncio.sleep(5)
            
            if "rewards.bing.com" in page.url:
                print("✅ Đã vào Rewards. Bắt đầu cày điểm!")
                
                # Xử lý Cookie
                try:
                    accept_btn = page.locator('button:has-text("Accept"), button:has-text("Chấp nhận")').first
                    if await accept_btn.is_visible(timeout=3000):
                        await accept_btn.click()
                        await asyncio.sleep(2)
                except: pass

                print("🖥️ Bắt đầu tìm kiếm PC (30 lượt)...")
                for i in range(30):
                    try:
                        await page.goto("https://www.bing.com", wait_until="domcontentloaded")
                        search_box = page.locator('textarea#sb_form_q, input#sb_form_q').first
                        if await search_box.is_visible():
                            await search_box.click()
                            # Gõ từ khóa ngẫu nhiên
                            await page.keyboard.type(
                                random.choice(["tin tức mới nhất", "thời tiết hôm nay", "giá vàng", "bóng đá", "công nghệ ai"]),
                                delay=random.randint(50, 100)
                            )
                            await asyncio.sleep(0.5)
                            await page.keyboard.press("Enter")
                            print(f"  [{i+1}/30] Đã tìm kiếm PC")
                    except Exception as e:
                        print(f"  [{i+1}/30] Lỗi: {e}")
                    
                    # Delay ngẫu nhiên 8-15 giây giữa các lượt
                    await asyncio.sleep(random.uniform(8, 15))
                
                print("🏁 HOÀN THÀNH TÌM KIẾM PC!")
            else:
                print(f"❌ Không thể vào Rewards. URL hiện tại: {page.url}")
                await page.screenshot(path="debug_rewards.png")
        except Exception as e:
            print(f"❌ Lỗi khi cày điểm: {e}")

        await browser.close()

if __name__ == "__main__":
    asyncio.run(main())
