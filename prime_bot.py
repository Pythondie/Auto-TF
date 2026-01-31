import os, requests, google.generativeai as genai

class UniversalHunter:
    def __init__(self):
        self.keys = [os.getenv(f'KEY{i}') for i in range(1, 5)]
        self.tele_token = os.getenv('TELE_TOKEN')
        self.chat_id = os.getenv('MY_CHAT_ID')
        self.current_idx = 0
        self.setup_ai()

    def setup_ai(self):
        try:
            genai.configure(api_key=self.keys[self.current_idx])
            # dùng gemini-2.0-flash-exp hoặc 1.5-flash để ổn định nhất
            self.model = genai.GenerativeModel(
                model_name='gemini-2.0-flash',
                tools=[{"google_search_retrieval": {}}] # sửa lại cú pháp tool chuẩn
            )
        except: self.next_key()

    def next_key(self):
        if self.current_idx < 3:
            self.current_idx += 1
            self.setup_ai()

    def hunt(self):
        # m muốn quét từ sáng đến tối mọi nền tảng thì t nạp prompt này
        target = "tìm các kèo airdrop, whitelist crypto mới nhất hôm nay trên X (twitter), telegram, reddit và facebook. liệt kê tên dự án và link. giọng khịa mặn nghệ an."
        try:
            response = self.model.generate_content(target)
            msg = f"🌍 QUÉT TOÀN CẦU:\n{response.text}"
            requests.post(f"https://api.telegram.org/bot{self.tele_token}/sendMessage", 
                          data={"chat_id": self.chat_id, "text": msg})
        except Exception as e:
            print(f"Lỗi: {e}")
            self.next_key()

if __name__ == "__main__":
    UniversalHunter().hunt()
