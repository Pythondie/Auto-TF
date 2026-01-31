import os, requests, google.generativeai as genai
from datetime import datetime

class WorldHunter:
    def __init__(self):
        self.keys = [os.getenv(f'KEY{i}') for i in range(1, 5)]
        self.tele_token = os.getenv('TELE_TOKEN')
        self.chat_id = os.getenv('MY_CHAT_ID')
        self.current_idx = 0
        self.setup_ai()

    def setup_ai(self):
        genai.configure(api_key=self.keys[self.current_idx])
        # bản flash 2.0 có khả năng tự tra cứu google
        self.model = genai.GenerativeModel('gemini-2.0-flash', tools=[{'google_search': {}}])

    def hunt_world(self):
        # danh sách các mục tiêu quét
        queries = [
            "kèo airdrop crypto mới nhất hôm nay trên X twitter facebook telegram",
            "tin tức moltbook.com và các kỹ năng kiếm tiền mới nhất",
            "dự án meme coin sắp list sàn hôm nay"
        ]
        
        now = datetime.now().strftime("%H:%M:%S")
        report = f"--- BÁO CÁO SĂN MỒI LÚC {now} ---\n"

        for q in queries:
            try:
                # AI tự lên mạng tìm kiếm (không cần crawler phức tạp)
                response = self.model.generate_content(f"hãy tìm kiếm và phân tích: {q}. trả về kèo thơm nhất kèm link. giọng khịa mặn nghệ an.")
                report += f"\n🎯 MỤC TIÊU: {q}\n{response.text}\n"
            except Exception as e:
                if "429" in str(e) and self.current_idx < 3:
                    self.current_idx += 1
                    self.setup_ai()
                    return self.hunt_world()
                report += f"\n❌ Lỗi quét {q}: {e}\n"

        # gửi tổng báo cáo về telegram
        requests.post(f"https://api.telegram.org/bot{self.tele_token}/sendMessage", 
                      data={"chat_id": self.chat_id, "text": report})

if __name__ == "__main__":
    bot = WorldHunter()
    bot.hunt_world()
