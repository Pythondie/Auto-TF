import requests, random, time, os, sys

def print_now(text):
    print(text, flush=True)

class BingFarmer:
    def __init__(self, cookie):
        self.cookie = cookie
        # user-agent sạch chuẩn 2026 né bot detector
        self.pc_ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 Edg/124.0.0.0"
        self.mb_ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1"
        self.referers = [
            "https://www.google.com/", 
            "https://www.facebook.com/", 
            "https://t.co/", 
            "https://www.youtube.com/",
            "https://news.google.com/"
        ]

    def action(self, mode):
        ua = self.pc_ua if mode == "PC" else self.mb_ua
        
        # tối ưu số lần cày: pc cần 18 lần (90 điểm), mobile cần 12 lần (60 điểm)
        # đặt khoảng random dư ra một chút đề phòng request bị lỗi mạng giữa chừng
        count = random.randint(19, 22) if mode == "PC" else random.randint(13, 15)
        
        # kho từ khóa xu hướng mới nhất 2026, cực kỳ tự nhiên
        queries = [
            "locket gold premium", "iphone 17 pro max leaks", "thời tiết vinh nghệ an", 
            "stewart platform 6 dof", "giải tích 1 đại học vinh", "giá vàng hôm nay", 
            "cheat engine hướng dẫn", "docker compose cơ bản", "mẹo fix lag liên quân",
            "pc hardware build 2026", "gpt-4o vs claud 3.5", "tin tức 24h mới nhất",
            "github actions workflow tutorial", "áp mã giảm giá shopee", "trend tiktok hôm nay"
        ]
        
        print_now(f"=== Chế độ {mode} MODE: Bắt đầu cày ({count} lần) ===")
        
        for i in range(count):
            # trộn từ khóa với một chuỗi số ngẫu nhiên để không lượt search nào trùng nhau
            q = f"{random.choice(queries)} {random.getrandbits(16)}"
            headers = {
                "Cookie": self.cookie, 
                "User-Agent": ua,
                "Referer": random.choice(self.referers)
            }
            try:
                # gửi request search thực tế lên hệ thống bing
                url = f"https://www.bing.com/search?q={q.replace(' ', '+')}"
                requests.get(url, headers=headers, timeout=10)
                print_now(f"[{mode}][{i+1}/{count}] ✅ {q}")
                
                # khoảng nghỉ ngẫu nhiên từ 30 đến 50 giây cực kỳ quan trọng để né thuật toán quét spam của bing
                time.sleep(random.randint(30, 50))
            except Exception as e:
                print_now(f"[{mode}][Lỗi hệ thống]: {e}")
                time.sleep(5)
                pass

if __name__ == "__main__":
    ck = os.getenv('MS_COOKIE')
    if not ck:
        print_now("Đại ơi, cookie đâu? Cài lại trong mục Secrets đi m!")
    else:
        bot = BingFarmer(ck)
        # chạy hiệp 1: máy tính
        bot.action("PC")
        
        # nghỉ giải lao giữa 2 hiệp để đổi ip/session giống như người đổi thiết bị thật
        print_now("Nghỉ giải lao giữa 2 hiệp, đang chuyển đổi thiết bị...")
        time.sleep(random.randint(60, 120))
        
        # chạy hiệp 2: điện thoại
        bot.action("MOBILE")
        print_now("=== ĐÃ HÚP TRỌN ĐIỂM NGÀY HÔM NAY ===")
