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

# ================= HÀM GỬI TELEGRAM =================
def send_telegram_msg(text):
    if not TG_TOKEN or not TG_CHAT_ID: return
    url = f"https://api.telegram.org/bot{TG_TOKEN}/sendMessage"
    try:
        requests.post(url, json={"chat_id": TG_CHAT_ID, "text": text, "parse_mode": "Markdown"}, timeout=10)
        print("📨 [Telegram] Đã gửi báo cáo thành công.")
    except Exception as e:
        print(f"❌ [Telegram] Lỗi gửi tin nhắn: {e}")

# ================= HÀM ĐỌC OTP GMAIL (CHỐNG NHẦM LẪN) =================
def get_gmail_otp(recovery_gmail, gmail_app_pass):
    print(f"  ⏳ [Gmail] Đang quét hộp thư {recovery_gmail} tìm OTP mới...")
    try:
        mail = imaplib.IMAP4_SSL("imap.gmail.com")
        mail.login(recovery_gmail, gmail_app_pass)
        mail.select("inbox")
        # Chỉ tìm email CHƯA ĐỌC từ Microsoft
        status, messages = mail.search(None, '(UNSEEN FROM "account-security-noreply@accountprotection.microsoft.com")')
        
        if status == "OK" and messages[0]:
            email_ids = messages[0].split()
            # Đảo ngược mảng để đọc từ email MỚI NHẤT trở về trước
            for num in reversed(email_ids):
                status, data = mail.fetch(num, "(RFC822)")
                if status == "OK":
                    msg = email.message_from_bytes(data[0][1])
                    
                    # Bộ lọc thời gian: Chỉ lấy email trong vòng 3 phút gần đây (Tránh OTP cũ của acc khác)
                    try:
                        email_date = parsedate_to_datetime(msg["Date"])
                        now = datetime.now(email_date.tzinfo)
                        if (now - email_date) > timedelta(minutes=3):
                            print(f"    ⚠️ Bỏ qua email cũ ({email_date.strftime('%H:%M:%S')})")
                            continue 
                    except: continue
                    
                    # Bóc tách nội dung
                    body = ""
                    if msg.is_multipart():
                        for part in msg.walk():
                            if part.get_content_type() == "text/plain":
                                body = part.get_payload(decode=True).decode()
                                break
                    else: 
                        body = msg.get_payload(decode=True).decode()
                    
                    # Regex tìm mã 6 số
                    match = re.search(r'\b\d{6}\b', body)
                    if match:
                        otp = match.group(0)
                        print(f"  ✅ [Gmail] Đã tìm thấy OTP: {otp}")
                        # ĐÁNH DẤU ĐÃ ĐỌC (Quan trọng: Để acc sau không lấy nhầm)
                        mail.store(num, '+FLAGS', '\\Seen') 
                        mail.logout()
                        return otp
        mail.logout()
    except Exception as e:
        print(f"  ❌ [Gmail] Lỗi IMAP: {e}")
    return None

# ================= CƠ CHẾ CÀO ĐIỂM 5 TẦNG (TÀ ĐẠO) =================
def extract_points(page, email_acc):
    print("  💰 [Extractor] Bắt đầu quét điểm (5 Tầng)...")
    
    # TẦNG 1: Đọc từ Next.js Data (Giao diện mới của Microsoft)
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
            print(f"    ✅ Tầng 1 (Next.js): {next_data}")
            return str(next_data)
    except: pass

    # TẦNG 2: Gọi API ngầm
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
            print(f"    ✅ Tầng 2 (API): {api_res}")
            return str(api_res)
    except: pass

    # TẦNG 3: XPath (Tìm chữ rồi lấy thẻ cha)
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

    # TẦNG 4: Tailwind Class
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

    # TẦNG 5: Regex vét cạn text (Đề phòng các tầng trên bị Microsoft bịt)
    try:
        body_text = page.locator("body").inner_text()
        match = re.search(r'(?:Available points|Điểm khả dụng)\s*[\n\r]*\s*([\d,]+)', body_text, re.IGNORECASE)
        if match:
            pts = match.group(1).replace(",", "").replace(".", "")
            print(f"    ✅ Tầng 5 (Regex Text): {pts}")
            return pts
    except: pass

    # NẾU TẤT CẢ THẤT BẠI -> CHỤP ẢNH LÀM BẰNG CHỨNG
    print(f"    ❌ [Extractor] Bó tay! Tất cả 5 tầng thất bại. Đang chụp ảnh...")
    try:
        screenshot_path = f"debug_{email_acc.split('@')[0]}.png"
        page.screenshot(path=screenshot_path)
        print(f"    📸 Đã lưu ảnh debug: {screenshot_path}")
    except: pass

    return "Không xác định"

# ================= HÀM XỬ LÝ TỪNG ACC =================
def process_account(account, browser):
    email_acc = account.get("email")
    password = account.get("password")
    recovery_gmail = account.get("recovery_gmail")

    if not email_acc or not password: return None

    print(f"\n=============================================")
    print(f"👤 [Account] ĐANG XỬ LÝ: {email_acc}")
    
    # Đường dẫn file session riêng cho từng acc
    auth_file = f"auth_{email_acc.split('@')[0]}.json"
    storage_state = auth_file if os.path.exists(auth_file) else None

    # Khởi tạo Context (Tàng hình)
    context = browser.new_context(
        storage_state=storage_state, 
        viewport={"width": 1366, "height": 768}, # Kích thước màn hình phổ biến
        locale="vi-VN", 
        timezone_id="Asia/Ho_Chi_Minh",
        user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
    )
    
    page = context.new_page()
    final_points = "Lỗi kết nối"

    try:
        # Dùng timestamp để phá Cache, ép lấy dữ liệu mới nhất
        timestamp = int(time.time())
        page.goto(f"https://rewards.bing.com/dashboard?t={timestamp}", timeout=60000)
        time.sleep(4)

        # Kiểm tra xem có bị đá ra trang Login không
        if "login.live.com" in page.url or "login.microsoftonline.com" in page.url:
            print("  🔑 [Auth] Session không tồn tại hoặc đã hết hạn. Đăng nhập lại...")
            page.goto("https://login.live.com/", timeout=60000)
            time.sleep(3)
            
            # --- BƯỚC 1: ĐIỀN EMAIL ---
            page.wait_for_selector('input[type="email"], #i0116', state="visible", timeout=15000)
            page.locator('input[type="email"], #i0116').first.fill(email_acc)
            page.keyboard.press("Enter")
            time.sleep(4)

            # --- BƯỚC 2: VƯỢT RÀO CẢN "SIGN IN ANOTHER WAY" (TÀ ĐẠO) ---
            print("  🛡️ [Auth] Đang kiểm tra trang 'Sign in another way'...")
            try:
                # Dùng JS quét mọi ngóc ngách của trang để tìm nút
                page.evaluate("""() => {
                    const els = Array.from(document.querySelectorAll('*'));
                    for (const el of els) {
                        if (el.innerText && (el.innerText.includes('Use your password') || el.innerText.includes('Sử dụng mật khẩu của bạn'))) {
                            el.click(); // Click vào thẻ chứa chữ
                            if (el.parentElement) el.parentElement.click(); // Click thẻ cha
                            if (el.parentElement && el.parentElement.parentElement) el.parentElement.parentElement.click(); // Click ông nội
                            break;
                        }
                    }
                }""")
            except: pass
            time.sleep(3) # Chờ form password hiện ra

            # --- BƯỚC 3: ĐIỀN PASSWORD ---
            try:
                print("  🔑 [Auth] Đang chờ ô Mật khẩu...")
                page.wait_for_selector('input[type="password"], #i0118', state="visible", timeout=15000)
                page.locator('input[type="password"], #i0118').first.fill(password)
                page.keyboard.press("Enter")
                time.sleep(5)
            except Exception as e:
                print(f"  ❌ [Auth] Bó tay! Không tìm thấy ô mật khẩu. Có thể dính Captcha.")
                page.screenshot(path=f"debug_login_{email_acc.split('@')[0]}.png")
                raise Exception("Lỗi form đăng nhập")

            # --- BƯỚC 4: XỬ LÝ OTP ---
            if "identity/confirm" in page.url or page.locator("#idTxtBx_SAOTCC_OTC").count() > 0:
                print("  ⚠️ [Auth] Bị chặn bởi xác minh danh tính (OTP).")
                if recovery_gmail and GMAIL_APP_PASS:
                    time.sleep(8) # Đợi 8s cho email bay về
                    otp = get_gmail_otp(recovery_gmail, GMAIL_APP_PASS)
                    if otp:
                        page.fill("#idTxtBx_SAOTCC_OTC", otp)
                        page.keyboard.press("Enter")
                        time.sleep(5)
                    else:
                        raise Exception("Không tìm thấy OTP trong Gmail.")
                else:
                    raise Exception("Thiếu Gmail khôi phục hoặc App Pass.")
            
            # Đăng nhập thành công -> Lưu Session cho ngày mai
            context.storage_state(path=auth_file)
            print("  💾 [Auth] Đã lưu session mới.")
            time.sleep(2)
        else:
            print("  ✅ [Auth] Session cũ vẫn còn sống. Đi thẳng vào lấy điểm!")

        # Gọi hàm cào điểm 5 tầng
        final_points = extract_points(page, email_acc)

    except Exception as e:
        print(f"  ❌ [Error] Lỗi xử lý acc: {e}")
        final_points = "Lỗi đăng nhập"
    finally:
        context.close()
    
    return {"email": email_acc, "points": final_points}

# ================= HÀM CHẠY CHÍNH =================
def run():
    print("🚀 [System] KHỞI ĐỘNG QUY TRÌNH CHECK ĐIỂM 7 ACC...")
    start_time = time.time()
    
    accounts_data_str = os.getenv("ACCOUNTS_DATA")
    if not accounts_data_str:
        print("❌ [System] Lỗi: Không tìm thấy biến môi trường ACCOUNTS_DATA.")
        return

    try:
        accounts = json.loads(accounts_data_str)
        print(f"✅ [System] Đã tải cấu hình cho {len(accounts)} tài khoản.")
    except Exception as e:
        print(f"❌ [System] Lỗi parse JSON ACCOUNTS_DATA: {e}")
        return

    # Khởi chạy Patchright (Bản nâng cấp của Playwright chống bot)
    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True, 
            args=[
                "--disable-blink-features=AutomationControlled",
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--disable-extensions"
            ]
        )

        results = []
        for i, acc in enumerate(accounts):
            print(f"\n⏳ [System] Tiến độ: Acc {i+1}/{len(accounts)}")
            result = process_account(acc, browser)
            if result: results.append(result)
            # Nghỉ 2 giây để đổi ngữ cảnh (tránh bị nhận diện là spam liên tục)
            time.sleep(2) 

        browser.close()

    # ================= TỔNG HỢP VÀ GỬI TELEGRAM =================
    print("\n📊 [Report] Đang tổng hợp báo cáo...")
    total_points = 0
    report_msg = f"📊 **BÁO CÁO ĐIỂM DANH HÀNG NGÀY**\n"
    report_msg += f"━━━━━━━━━━━━━━━━━━━━━━\n"
    
    for res in results:
        try:
            # Chuyển điểm sang int để cộng dồn
            pts = int(res['points'])
            total_points += pts
            pts_str = f"{pts:,} điểm" # Định dạng 1,000
        except:
            # Nếu điểm là chữ (Lỗi...), in ra chữ đó
            pts_str = f"❌ {res['points']}"
            
        report_msg += f"👤 `{res['email']}`\n"
        report_msg += f"└ 💰 **{pts_str}**\n"
    
    elapsed_time = round((time.time() - start_time) / 60, 1)
    report_msg += f"━━━━━━━━━━━━━━━━━━━━━━\n"
    report_msg += f"🏆 **TỔNG CỘNG:** `{total_points:,} điểm`\n"
    report_msg += f"⏱ **Thời gian:** {elapsed_time} phút\n"
    report_msg += f"📅 **Ngày:** {time.strftime('%d/%m/%Y - %H:%M:%S')}"

    send_telegram_msg(report_msg)
    print("\n🏁 [System] HOÀN THÀNH TOÀN BỘ QUÁ TRÌNH.")

if __name__ == "__main__":
    run()
