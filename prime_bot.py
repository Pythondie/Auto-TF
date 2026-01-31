import os, requests, google.generativeai as genai

class EliteHunter:
    def __init__(self):
        self.keys = [os.getenv(f'KEY{i}') for i in range(1, 5)]
        self.tele_token = os.getenv('TELE_TOKEN')
        self.chat_id = os.getenv('MY_CHAT_ID')
        self.current_idx = 0
        self.setup_ai()

    def setup_ai(self):
        genai.configure(api_key=self.keys[self.current_idx])
        self.model = genai.GenerativeModel('gemini-2.0-flash', tools=[{"google_search_retrieval": {}}])

    def get_market_data(self):
        # Lấy xu hướng thị trường để AI có dữ liệu nền
        try: return requests.get("https://api.coingecko.com/api/v3/search/trending").json()
        except: return "No data"

    def hunt(self):
        market = self.get_market_data()
        # Prompt cực gắt: Bắt AI phải check token, vốn hóa và độ uy tín
        prompt = f"""
        Dữ liệu thị trường: {market}
        Nhiệm vụ: Tìm 3 kèo airdrop/crypto thơm nhất trên X, Telegram, Reddit.
        Yêu cầu: 
        1. Check xem dự án có Backer xịn không? 
        2. Ước tính giá trị nếu húp được.
        3. Cảnh báo nếu có dấu hiệu Scam/Rugpull.
        4. Trình bày dạng bảng: Tên - Link - Đánh giá (1-10) - Tiềm năng ($).
        Giọng khịa mặn Nghệ An, nói thẳng nói thật.
        """
        try:
            res = self.model.generate_content(prompt)
            requests.post(f"https://api.telegram.org/bot{self.tele_token}/sendMessage", 
                          data={"chat_id": self.chat_id, "text": f"🚀 BÁO CÁO CHIẾN THUẬT:\n{res.text}", "parse_mode": "Markdown"})
        except:
            if self.current_idx < 3:
                self.current_idx += 1
                self.setup_ai()
                self.hunt()

if __name__ == "__main__":
    EliteHunter().hunt()
