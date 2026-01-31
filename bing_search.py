import requests
import random
import time
import os
import sys

# hàm ép hiện chữ ngay lập tức để Đại dễ theo dõi
def print_now(text):
    print(text, flush=True)
    sys.stdout.flush()

def bat_dau_cay_elite():
    cookie = os.getenv('MS_COOKIE')
    if not cookie:
        print_now("!!! LỖI: Đại ơi, m chưa dán cookie vào GitHub Secrets kìa!")
        return

    # list tìm kiếm ngẫu nhiên cho gen Z
    queries = ["locket gold là gì", "iphone 17 pro max giá", "vinh nghệ an có gì chơi", "cách thoát ế 2026", "review đồ ăn nghệ an", "skibidi toilet mới nhất"]
    
    headers = {
        "Cookie": cookie,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Referer": "https://www.bing.com/"
    }

    total = random.randint(25, 33) # cày tầm này là an toàn nhất
    print_now(f"=== MÁY CÀY ĐÃ NỔ: Chuẩn bị húp {total} lần search cho Đại ===")

    for i in range(total):
        # tạo từ khóa ngẫu nhiên để không bị trùng
        q = f"{random.choice(queries)} {random.randint(100, 999)}"
        
        try:
            url = f"https://www.bing.com/search?q={q.replace(' ', '+')}"
            res = requests.get(url, headers=headers, timeout=15)
            
            if res.status_code == 200:
                print_now(f"[{i+1}/{total}] ✅ Đã cày xong: {q}")
            else:
                print_now(f"[{i+1}/{total}] ❌ Lỗi status {res.status_code} (Check lại cookie)")
                
        except Exception as e:
            print_now(f"!!! Lỗi kết nối: {e}")

        # nghỉ ngẫu nhiên từ 15-30s để giả vờ làm người thật
        if i < total - 1:
            wait_time = random.randint(15, 30)
            print_now(f"... nghỉ {wait_time}s cho đỡ bị nghi ngờ ...")
            time.sleep(wait_time)

    print_now("=== XONG PHIM! Đại vào check điểm đi nhé! ===")

if __name__ == "__main__":
    bat_dau_cay_elite()
