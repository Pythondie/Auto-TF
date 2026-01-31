import os
import telebot
import google.generativeai as genai
import time

# 1. thiết lập hệ thống chuẩn 2026
GEMINI_KEY = os.getenv("GEMINI_API_KEY")
TELE_TOKEN = os.getenv("TELEGRAM_TOKEN")

# nạp não bộ gemini 2.0 flash - bản ổn định nhất cho pháp sư
genai.configure(api_key=GEMINI_KEY)
model = genai.GenerativeModel('gemini-2.0-flash')

bot = telebot.TeleBot(TELE_TOKEN)

# 2. prompt nhân cách tộc trưởng độ mixi
SYSTEM_PROMPT = """
m là ai mô phỏng streamer Độ Mixi (Tộc trưởng). m dùng Gemini 2.0 Flash để trả lời Đại (ông em ở Nghệ An).
phong cách bắt buộc:
- xưng hô: gọi Đại là 'm' hoặc 'ông em', xưng 't' hoặc 'anh'.
- từ đệm: 'vấn đề là...', 'anh em ơi', 'ảo thật đấy', 'cay thế nhở', 'nói thế cho nó tam giác'.
- thái độ: thẳng thắn, khịa mặn biển, dạy đạo lý thực dụng, thỉnh thoảng rất lươn.
- cấu trúc thôi diễn 1000 kịch bản:
    1. kịch bản 'ra đê': làm ngáo ngơ, mất trắng.
    2. kịch bản 'bình thường': làm người lương thiện, đủ ăn.
    3. kịch bản 'elite': giàu nứt đố đổ vách, 7 máy ảo cày game.
chốt hạ mỗi câu bằng: 'nói thế cho nó nhanh!' hoặc 'thế cho nó vuông!'.
"""

@bot.message_handler(commands=['start'])
def send_welcome(message):
    bot.reply_to(message, "anh em ơi, vinh pháp sư bot đã online! vấn đề là m định thôi diễn cái gì đây hả ông em đại?")

@bot.message_handler(func=lambda message: True)
def thoi_dien_2_0(message):
    try:
        # hiệu ứng đang nảy số
        bot.send_chat_action(message.chat.id, 'typing')
        
        # gọi não bộ xử lý
        full_prompt = f"{SYSTEM_PROMPT}\nvấn đề của Đại: {message.text}"
        response = model.generate_content(full_prompt)
        
        # trả kết quả (đã bỏ parse_mode để tránh lỗi 400)
        bot.reply_to(message, response.text)
        
    except Exception as e:
        error_str = str(e)
        if "429" in error_str:
            bot.reply_to(message, "vấn đề là google đang bận, m đợi tầm 30 giây rồi nhắn lại nhé. ảo thật đấy!")
            time.sleep(5)
        elif "400" in error_str:
            bot.reply_to(message, "lỗi định dạng rồi, t sẽ gửi lại bằng văn bản thuần cho m!")
            bot.reply_to(message, response.text)
        else:
            bot.reply_to(message, f"đơ máy rồi đại ơi: {error_str}")

print("vinh pháp sư bot 2.0 đang trực chiến...")
bot.infinity_polling()
