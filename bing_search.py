import requests, random, time, os, sys

def print_now(text):
    print(text, flush=True)

class BingFarmer:
    def __init__(self, cookie):
        self.cookie = cookie
        self.pc_ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36"
        self.mb_ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.3 Mobile/15E148 Safari/604.1"
        self.referers = ["https://www.google.com/", "https://www.facebook.com/", "https://t.co/"]

    def action(self, mode):
        ua = self.pc_ua if mode == "PC" else self.mb_ua
        count = random.randint(30, 35) if mode == "PC" else random.randint(20, 25)
        queries = ["locket gold", "iphone 17 pro", "vinh nghệ an", "thời tiết", "giá vàng", "skibidi", "tin tức 24h"]
        
        print_now(f"=== {mode} MODE: Bắt đầu cày ===")
        for i in range(count):
            q = f"{random.choice(queries)} {random.getrandbits(16)}"
            headers = {"Cookie": self.cookie, "User-Agent": ua, "Referer": random.choice(self.referers)}
            try:
                requests.get(f"https://www.bing.com/search?q={q.replace(' ', '+')}", headers=headers, timeout=10)
                print_now(f"[{mode}][{i+1}/{count}] ✅ {q}")
                time.sleep(random.randint(15, 35)) # delay ngẫu nhiên cực mạnh
            except: pass

if __name__ == "__main__":
    ck = os.getenv('MS_COOKIE')
    if not ck: print_now("Đại ơi, cookie đâu?")
    else:
        bot = BingFarmer(ck)
        bot.action("PC")
        time.sleep(random.randint(60, 120))
        bot.action("MOBILE")
        print_now("=== ĐÃ HÚP TRỌN ĐIỂM NGÀY HÔM NAY ===")
