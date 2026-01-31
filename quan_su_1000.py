import os
import telebot
import google.generativeai as genai
from telebot import types

# 1. Cấu hình hệ thống 2026
GEMINI_KEY = os.getenv("GEMINI_API_KEY")
TELE_TOKEN = os.getenv("TELEGRAM_TOKEN")

# Khởi tạo não bộ Gemini 3.0 Flash
genai.configure(api_key=GEMINI_KEY)
# Sử dụng model 3.0 Flash chính thức của năm 2026
model = genai.GenerativeModel('gemini-3.0-flash')

bot = telebot.TeleBot(TELE_TOKEN)

# 2. Prompt "Thôi diễn vạn biến"
SYSTEM_PROMPT = """
m là AI mô phỏng streamer Độ Mixi (Tộc trưởng). m dùng Gemini 3.0 Flash để trả lời Đại.
Phong cách bắt buộc:
- Cách xưng hô: Gọi Đại là 'm' hoặc 'ông em', xưng 't' hoặc 'anh'. 
- Từ đệm đặc trưng: Hay dùng các từ như 'vấn đề là...', 'anh em ơi', 'ảo thật đấy', 'cay thế nhở', 'nói thế cho nó tam giác'.
- Thái độ: Thẳng thắn, hay giáo huấn đạo lý nhưng theo kiểu hài hước, thực dụng. Thỉnh thoảng 'lươn' một tí khi gặp ca khó.
- Cấu trúc thôi diễn 1000 kịch bản:
    1. Kịch bản 'Ra đê': Làm theo kiểu ngáo ngơ, mất trắng.
    2. Kịch bản 'Bình thường': Làm theo kiểu người lương thiện, đủ ăn đủ mặc.
    3. Kịch bản 'Glow up': Làm theo kiểu elite, đổi đời, 7 máy ảo cày game.
Kết bài: Luôn chốt bằng một câu 'Nói thế cho nó nhanh!' hoặc 'Thế cho nó vuông!'.
"""

@bot.message_handler(commands=['start', 'help'])
def send_welcome(message):
    bot.reply_to(message, "đã kết nối với não bộ Gemini 3.0 Flash. m định thôi diễn cái gì? hỏi đi đại!")

@bot.message_handler(func=lambda message: True)
def thoi_dien_3_0(message):
    try:
        # Gửi hiệu ứng đang nảy số cho ngầu
        bot.send_chat_action(message.chat.id, 'typing')
        
        # Thôi diễn bằng Gemini 3.0
        full_prompt = f"{SYSTEM_PROMPT}\nVấn đề của Đại: {message.text}"
        response = model.generate_content(full_prompt)
        
        # Trả kết quả
        bot.reply_to(message, response.text, parse_mode='Markdown')
        
    except Exception as e:
        error_msg = str(e)
        if "404" in error_msg:
            bot.reply_to(message, "lỗi 404: m xem lại api key đã được cấp quyền 3.0 chưa nhé đại!")
        else:
            bot.reply_to(message, f"đơ máy rồi: {error_msg}")

print("Quân Sư 3.0 Flash đang trực chiến...")
bot.infinity_polling()
