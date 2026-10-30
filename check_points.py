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
        print("📨 Đã gửi báo cáo Telegram.")
    except Exception as e:
        print(f"Lỗi gửi Telegram: {e}")

def get_gmail_otp(recovery_gmail, gmail_app_pass):
    print(f"  ⏳ Đang quét Gmail ({recovery_gmail}) tìm OTP...")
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
                        print(f"  ✅ Tìm thấy OTP: {otp}")
                        mail.store(num, '+FLAGS', '\\Seen') 
                        mail.logout()
                        return otp
        mail.logout()
    except Exception as e:
        print(f"  ⚠️ Lỗi đọc Gmail: {e}")
    return None

# ================= HÀM LẤY ĐIỂM "BẮT BỆNH" =================
def get_current_points(page, email_acc):
    print("  💰 Đang lấy số điểm...")
    
    # Ép trình duyệt chuyển hướng thẳng đến trang Dashboard (không qua trang chủ)
    try:
        page.goto("https://rewards.bing.com/dashboard", wait_until="networkidle", timeout=60000)
    except Exception as e:
        print(f"    ⚠️ Lỗi load trang Dashboard: {e}")

    time.sleep(3) # Đợi React render

    # Kiểm tra xem có bị đá văng ra trang đăng nhập không
    if "login.live.com" in page.url:
        print("    ❌ Bị đá văng ra trang đăng nhập (Session hỏng).")
        return "Lỗi Session"

    # --- BẮT ĐẦU CÁC TẦNG CÀO ĐIỂM ---
    # 1. Đọc từ thẻ Script của Next.js (Giao diện mới thường giấu data ở đây)
    try:
        next_data = page.evaluate("""() => {
            const script = document.getElementById('__NEXT_DATA__');
            if (script) {
                const json = JSON.parse(script.textContent);
                if (json.props && json.props.pageProps && json.props.pageProps.balance) {
                    return json.props.pageProps.balance;
                }
            }
            return null;
        }""")
        if next_data is not None and str(next_data).isdigit():
            print(f"    ✅ Tầng 1 (Next.js Data): {next_data}")
            return str(next_data)
    except: pass

    # 2. Gọi API JSON
    try:
        api_res = page.evaluate("""async () => {
            try {
                const res = await fetch('https://rewards.bing.com/api/getuserinfo?type=1&X-Requested-With=XMLHttpRequest');
                const data = await res.json();
                if (data && data.dashboard && data.dashboard.userStatus) {
                    return data.dashboard.userStatus.availablePoints;
                }
            } catch(e) {}
            return null;
        }""")
        if api_res is not None and str(api_res).isdigit():
            print(f"    ✅ Tầng 2 (API JSON): {api_res}")
            return str(api_res)
    except: pass

    # 3. XPath Quét chữ
    try:
        locator = page.locator("xpath=//*[contains(text(), 'Available points') or contains(text(), 'Điểm khả dụng')]").first
        if locator.is_visible(timeout=2000):
            parent_text = locator.locator("..").inner_text()
            match = re.search(r'([\d,]+)', parent_text)
            if match:
                pts = match.group(1).replace(",", "").replace(".", "")
                print(f"    ✅ Tầng 3 (XPath): {pts}")
                return pts
    except: pass

    # 4. Quét Class Tailwind
    try:
        class_res = page.evaluate("""() => {
            const els = document.querySelectorAll('p.text-title1.font-semibold, div.text-title1.font-semibold');
            for (let el of els) {
                if (el.innerText && /^[\\d,]+$/.test(el.innerText.trim())) {
                    return el.innerText.trim().replace(/,/g, '').replace(/\\./g, '');
                }
            }
            return null;
        }""")
        if class_res:
            print(f"    ✅ Tầng 4 (Class): {class_res}")
            return class_res
    except: pass

    # --- NẾU TẤT CẢ ĐỀU THẤT BẠI, CHỤP ẢNH LẠI ĐỂ DEBUG ---
    print(f"    ❌ TẤT CẢ CÁC TẦNG ĐỀU THẤT BẠI. Đang chụp ảnh màn hình...")
    try:
        screenshot_path = f"debug_{email_acc.split('@')[0]}.png"
        page.screenshot(path=screenshot_path)
        print(f"    📸 Đã lưu ảnh: {screenshot_path}")
    except: pass

    return "Không xác định"

def process_account(account, browser):
    email_acc = account.get("email")
    password = account.get("password")
    recovery_gmail = account.get("recovery_gmail")

    if not email_acc or not password: return None

    print(f"\n=============================================")
    print(f"👤 ĐANG CHECK ACC: {email_acc}")
    
    auth_file = f"auth_{email_acc.split('@')[0]}.json"
    storage_state = auth_file if os.path.exists(auth_file) else None

    context = browser.new_context(
        storage_state=storage_state, 
        viewport={"width": 1280, "height": 800}, 
        locale="vi-VN", 
        timezone_id="Asia/Ho_Chi_Minh",
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
    
    page = context.new_page()
    final_points = "Lỗi kết nối"

    try:
        # Đi thẳng vào Dashboard luôn để tiết kiệm thời gian
        page.goto("https://rewards.bing.com/dashboard", timeout=45000)
        time.sleep(4)

        if "login.live.com" in page.url:
            print("  🔑 Session hết hạn, tiến hành đăng nhập...")
            page.goto("https://login.live.com/", timeout=45000)
            time.sleep(2)
            
            page.fill("input[type='email']", email_acc)
            page.press("input[type='email']", "Enter")
            time.sleep(3)

            try:
                alt_btn = page.get_by_text("Use your password", exact=False).first
                if not alt_btn.is_visible(): alt_btn = page.get_by_text("Sử dụng mật khẩu của bạn", exact=False).first
                if alt_btn.is_visible(timeout=3000):
                    alt_btn.click()
                    time.sleep(2)
            except: pass

            page.fill("input[type='password']", password)
            page.press("input[type='password']", "Enter")
            time.sleep(5)

            if "identity/confirm" in page.url or page.locator("#idTxtBx_SAOTCC_OTC").count() > 0:
                print("  ⚠️ Phát hiện yêu cầu OTP, đang chờ Gmail...")
                if recovery_gmail and GMAIL_APP_PASS:
                    time.sleep(8)
                    otp = get_gmail_otp(recovery_gmail, GMAIL_APP_PASS)
                    if otp:
                        page.fill("#idTxtBx_SAOTCC_OTC", otp)
                        page.press("#idTxtBx_SAOTCC_OTC", "Enter")
                        time.sleep(5)
                    else:
                        raise Exception("Không tìm thấy OTP trong Gmail!")
                else:
                    raise Exception("Bị kẹt OTP nhưng thiếu Gmail!")
            
            context.storage_state(path=auth_file)
            # Sau khi login lại, đợi 2s rồi mới cào điểm
            time.sleep(2)
        else:
            print("  ✅ Đăng nhập bằng session cũ thành công!")

        final_points = get_current_points(page, email_acc)

    except Exception as e:
        print(f"  ❌ Lỗi: {e}")
        final_points = "Lỗi đăng nhập"
    finally:
        context.close()
    
    return {"email": email_acc, "points": final_points}

def run():
    print("🚀 BẮT ĐẦU CHECK ĐIỂM 7 ACC...")
    
    accounts_data_str = os.getenv("ACCOUNTS_DATA")
    if not accounts_data_str: return

    try:
        accounts = json.loads(accounts_data_str)
    except Exception as e:
        print(f"❌ Lỗi JSON: {e}"); return

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True, 
            args=["--disable-blink-features=AutomationControlled", "--no-sandbox", "--disable-dev-shm-usage"]
        )

        results = []
        for i, acc in enumerate(accounts):
            print(f"⏳ Progress: {i+1}/{len(accounts)}")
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
    
    report_msg += f"━━━━━━━━━━━━━━━━━━━━━━\n"
    report_msg += f"🏆 **TỔNG CỘNG:** `{total_points:,} điểm`\n"
    report_msg += f"📅 **Ngày:** {time.strftime('%d/%m/%Y - %H:%M:%S')}"

    send_telegram_msg(report_msg)
    print("\n" + report_msg)

if __name__ == "__main__":
    run()
