import os, requests, google.generativeai as genai
from bs4 import BeautifulSoup

class GitHubHunter:
    def __init__(self):
        # Lấy 4 viên pin (key) từ kho bí mật
        self.keys = [os.getenv(f'KEY{i}') for i in range(1, 5)]
        self.tele_token = os.getenv('TELE_TOKEN')
        self.chat_id = os.getenv('MY_CHAT_ID')
        self.current_idx = 0
        self.setup_ai()

    def setup_ai(self):
        # Nạp acc hiện tại
        genai.configure(api_key=self.keys[self.current_idx])
        self.model = genai.GenerativeModel('gemini-2.0-flash')

    def hunt(self, url):
        try:
            res = requests.get(url, timeout=15)
            soup = BeautifulSoup(res.text, 'html.parser')
            # Nhờ AI thôi diễn dữ liệu
            prompt = f"Dữ liệu từ {url}: {soup.get_text()[:5000]}. Tìm kèo airdrop/kiếm tiền. Trả về: TÊN KÈO - LINK - ĐÁNH GIÁ. Giọng khịa mặn Nghệ An."
            response = self.model.generate_content(prompt)
            # Gửi báo cáo về Tele
            requests.post(f"https://api.telegram.org/bot{self.tele_token}/sendMessage", 
                          data={"chat_id": self.chat_id, "text": f"🎯 QUÉT {url}:\n{response.text}"})
        except Exception as e:
            # Nếu hết đạn (429) thì đổi sang acc tiếp theo
            if "429" in str(e) and self.current_idx < 3:
                self.current_idx += 1
                self.setup_ai()
                self.hunt(url)

if __name__ == "__main__":
    bot = GitHubHunter()
    # Danh sách địa bàn đi săn
    for site in ["https://moltbook.com/m", "https://moltbook.com/skill.md"]:
        bot.hunt(site)
