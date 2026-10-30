import os
import time
import random
import re
import imaplib
import email
import requests
import json
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
from patchright.sync_api import sync_playwright

# ================= CẤU HÌNH =================
TG_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
TG_CHAT_ID = os.getenv("ADMIN_CHAT_ID")
GMAIL_APP_PASS = os.getenv("GMAIL_APP_PASS")

def send_telegram_msg(text):
    if not TG_TOKEN or not TG_CHAT_ID: return
    url = f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage"
    try:
        requests.post(url, json={"chat_id": TG_CHAT_ID, "text": text, "parse_mode": "Markdown"}, timeout=10)
        print("📨 [Telegram] Đã gửi báo cáo thành công.")
    except Exception as e:
        print(f"❌ [Telegram] Lỗi gửi tin nhắn: {e}")

def get_gmail_otp(recovery_gmail, gmail_app_pass):
    print(f"  ⏳ [Gmail] Đang quét {recovery_gmail} tìm OTP...")
    try:
        mail = imaplib.IMAP4_SSL("imap.gmail.com")
        mail.login(recovery_gmail, gmail_app_pass)
        mail.select("inbox")
        status, messages = mail.search(None, '(UNSEEN FROM "account-security-noreply@accountprotection.microsoft.com")')
        if status == "OK" and messages[0]:
            email_ids = messages[0].split()
            for num in reversed(email_ids):
                status, data = mail.fetch(num, "(RFC822)")
                if status == "OK":
                    msg = email.message_from_bytes(data[0][1])
                    try:
                        email_date = parsedate_to_datetime(msg["Date"])
                        now = datetime.now(email_date.tzinfo)
                        if (now - email_date) > timedelta(minutes=3): continue 
                    except: continue
                    
                    body = ""
                    if msg.is_multipart():
                        for part in msg.walk():
                            if part.get_content_type() == "text/plain":
                                body = part.get_payload(decode=True).decode()
                                break
                    else: body = msg.get_payload(decode=True).decode()
                    
                    match = re.search(r'\b\d{6}\b', body)
                    if match:
                        otp = match.group(0)
                        print(f"  ✅ [Gmail] Tìm thấy OTP: {otp}")
                        mail.store(num, '+FLAGS', '\\Seen') 
                        mail.logout()
                        return otp
        mail.logout()
    except Exception as e:
        print(f"  ❌ [Gmail] Lỗi: {e}")
    return None

def extract_points(page, email_acc):
    print("  💰 [Extractor] Bắt đầu cào điểm (5 Tầng)...")
    try:
        next_data = page.evaluate("""() => {
            const script = document.getElementById('__NEXT_DATA__');
            if (script) {
                const json = JSON.parse(script.textContent);
                if (json.props && json.props.pageProps && json.props.pageProps.balance) return json.props.pageProps.balance;
            }
            return null;
        }""")
        if next_data is not None and str(next_data).isdigit(): return str(next_data)
    except: pass

    try:
        api_res = page.evaluate("""async () => {
            try {
                const res = await fetch('https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest');
                const data = await res.json();
                if (data && data.dashboard && data.dashboard.userStatus) return data.dashboard.userStatus.availablePoints;
            } catch(e) {}
            return null;
        }""")
        if api_res is not None and str(api_res).isdigit(): return str(api_res)
    except: pass

    try:
        locator = page.locator("xpath=//*[contains(text(), 'Available points') or contains(text(), 'Điểm khả dụng')]").first
        if locator.is_visible(timeout=2000):
            parent_text = locator.locator("..").inner_text()
            match = re.search(r'([\d,]+)', parent_text)
            if match: return match.group(1).replace(",", "").replace(".", "")
    except: pass

    print(f"    ❌ [Extractor] Thất bại toàn tập. Đang chụp ảnh...")
    page.screenshot(path=f"debug_{email_acc.split('@')[0]}.png")
    return "Không xác định"

def process_account(account, browser):
    email_acc = account.get("email")
    password = account.get("password")
    recovery_gmail = account.get("recovery_gmail")

    print(f"\n=============================================")
    print(f"👤 [Account] ĐANG XỬ LÝ: {email_acc}")
    
    auth_file = f"auth_{email_acc.split('@')[0]}.json"
    storage_state = auth_file if os.path.exists(auth_file) else None

    context = browser.new_context(
        storage_state=storage_state, 
        viewport={"width": 1366, "height": 768}, 
        locale="vi-VN", 
        timezone_id="Asia/Ho_Chi_Minh",
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
    
    page = context.new_page()
    final_points = "Lỗi đăng nhập"

    try:
        timestamp = int(time.time())
        page.goto(f"https://rewards.bing.com/dashboard?t={timestamp}", timeout=60000)
        time.sleep(4)

        if "login.live.com" in page.url:
            print("  🔑 [Auth] Session hết hạn. Khởi động quy trình Đăng nhập Ép Xung...")
            page.goto("https://login.live.com/", timeout=60000)
            time.sleep(3)
            
            # --- NHẬP EMAIL ---
            page.wait_for_selector('input[type="email"], #i0116', state="visible", timeout=15000)
            page.locator('input[type="email"], #i0116').first.fill(email_acc)
            page.keyboard.press("Enter")
            time.sleep(4)

            # --- VƯỢT RÀO CẢN BẰNG VŨ LỰC (Ép click mọi nơi) ---
            print("  🛡️ [Auth] Đang đập phá trang 'Sign in another way'...")
            # Quét toàn bộ chữ trên trang
            page_text = page.locator("body").inner_text()
            
            if "Other ways to sign in" in page_text or "Các cách khác để đăng nhập" in page_text:
                try:
                    print("    👉 Thấy nút 'Other ways to sign in', đang click...")
                    page.locator('text="Other ways to sign in", text="Các cách khác để đăng nhập"').first.click(timeout=3000)
                    time.sleep(2)
                except: pass

            # Tìm nút "Sử dụng mật khẩu"
            try:
                print("    👉 Đang tìm nút 'Sử dụng mật khẩu'...")
                use_pass_btn = page.locator('text="Use your password", text="Sử dụng mật khẩu của bạn"').first
                use_pass_btn.wait_for(state="visible", timeout=5000)
                # Click bằng chuột thật của Playwright (Tốt hơn Javascript)
                use_pass_btn.click(force=True)
                time.sleep(3)
            except:
                print("    ⚠️ Không thấy nút 'Sử dụng mật khẩu', có thể form đã hiện sẵn.")

            # --- ĐIỀN MẬT KHẨU ---
            print("  🔑 [Auth] Đang chờ ô Mật khẩu...")
            try:
                # Đợi tối đa 15s
                page.wait_for_selector('input[type="password"], #i0118', state="visible", timeout=15000)
                page.locator('input[type="password"], #i0118').first.fill(password)
                page.keyboard.press("Enter")
                time.sleep(5)
            except Exception as e:
                print(f"  ❌ [Auth] BÓ TAY! Không tìm thấy ô mật khẩu. Có thể dính Captcha hoặc Passkey.")
                page.screenshot(path=f"debug_login_{email_acc.split('@')[0]}.png")
                raise Exception("Lỗi form đăng nhập")

            # --- XỬ LÝ OTP ---
            if "identity/confirm" in page.url or page.locator("#idTxtBx_SAOTCC_OTC").count() > 0:
                print("  ⚠️ [Auth] Dính OTP.")
                if recovery_gmail and GMAIL_APP_PASS:
                    time.sleep(8)
                    otp = get_gmail_otp(recovery_gmail, GMAIL_APP_PASS)
                    if otp:
                        page.fill("#idTxtBx_SAOTCC_OTC", otp)
                        page.keyboard.press("Enter")
                        time.sleep(5)
                    else: raise Exception("Không tìm thấy OTP.")
            
            context.storage_state(path=auth_file)
            print("  💾 [Auth] Đã lưu session thành công.")
            time.sleep(2)
        else:
            print("  ✅ [Auth] Session cũ OK!")

        final_points = extract_points(page, email_acc)

    except Exception as e:
        print(f"  ❌ [Error] Lỗi xử lý acc: {e}")
    finally:
        context.close()
    
    return {"email": email_acc, "points": final_points}

def run():
    print("🚀 [System] KHỞI ĐỘNG QUY TRÌNH CHECK ĐIỂM 7 ACC...")
    start_time = time.time()
    
    accounts_data_str = os.getenv("ACCOUNTS_DATA")
    if not accounts_data_str: return

    try:
        accounts = json.loads(accounts_data_str)
    except Exception as e:
        print(f"❌ [System] Lỗi JSON: {e}"); return

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True, 
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox", "--disable-dev-shm-usage"]
        )

        results = []
        for i, acc in enumerate(accounts):
            print(f"\n⏳ [System] Tiến độ: Acc {i+1}/{len(accounts)}")
            result = process_account(acc, browser)
            if result: results.append(result)
            time.sleep(2) 

        browser.close()

    total_points = 0
    report_msg = f"📊 **BÁO CÁO ĐIỂM DANH HÀNG NGÀY**\n"
    report_msg += f"━━━━━━━━━━━━━━━━━━━━━━\n"
    
    for res in results:
        try:
            pts = int(res['points'])
            total_points += pts
            pts_str = f"{pts:,} điểm"
        except:
            pts_str = f"❌ {res['points']}"
            
        report_msg += f"👤 `{res['email']}`\n"
        report_msg += f"└ 💰 **{pts_str}**\n"
    
    elapsed_time = round((time.time() - start_time) / 60, 1)
    report_msg += f"━━━━━━━━━━━━━━━━━━━━━━\n"
    report_msg += f"🏆 **TỔNG CỘNG:** `{total_points:,} điểm`\n"
    report_msg += f"⏱ **Thời gian:** {elapsed_time} phút\n"
    report_msg += f"📅 **Ngày:** {time.strftime('%d/%m/%Y - %H:%M:%S')}"

    send_telegram_msg(report_msg)
    print("\n🏁 [System] HOÀN THÀNH.")

if __name__ == "__main__":
    run()
