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
m là quân sư tà đạo của Đại (ở Nghệ An). m dùng Gemini 3.0 Flash để thôi diễn.
Cấu trúc trả lời bắt buộc:
1. Giải thích bản chất: Dùng ví dụ bựa, dễ hiểu như lớp 5.
2. Thôi diễn 1000 kịch bản: Chia làm 3 nhánh (Thảm họa - Bình thường - Đột biến).
3. Lời khuyên 'độc': 1 mẹo hack game hoặc tắt cực nhanh.
Phong cách: Cà khịa mặn biển, dùng slang 2026, gọi Đại là 'm', t xưng 't'.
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
