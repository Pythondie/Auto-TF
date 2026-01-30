import requests
import random
import time
import os

def cày_rs_elite():
    cookie = os.getenv('MS_COOKIE')
    if not cookie:
        print("đại ơi, m chưa dán cookie vào Secret kìa!")
        return

    # list chủ đề cho gen Z để né radar
    topics = ["locket gold", "mixigaming", "iphone 17 pro max", "vinh nghệ an", "skibidi", "cách thoát ế"]
    actions = ["là gì", "giá bao nhiêu", "review", "mới nhất 2026", "tại sao"]

    user_agents = [
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.2 Mobile/15E148 Safari/604.1"
    ]

    total_search = random.randint(25, 35)
    print(f"bắt đầu cày {total_search} lần search cho đại...")

    for i in range(total_search):
        kw = f"{random.choice(topics)} {random.choice(actions)} {random.randint(1, 999)}"
        headers = {
            "Cookie": cookie,
            "User-Agent": random.choice(user_agents),
            "Referer": "https://www.bing.com/"
        }

        try:
            url = f"https://www.bing.com/search?q={kw.replace(' ', '+')}"
            res = requests.get(url, headers=headers, timeout=10)
            print(f"[{i+1}/{total_search}] Đã search: {kw} | Status: {res.status_code}")
        except Exception as e:
            print(f"lỗi: {e}")

        # nghỉ ngẫu nhiên để giả vờ làm người thật
        time.sleep(random.randint(20, 45))

if __name__ == "__main__":
    cày_rs_elite()
