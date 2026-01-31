import os
import telebot
import google.generativeai as genai

# 1. thiết lập hệ thống chuẩn 2026
GEMINI_KEY = os.getenv("GEMINI_API_KEY")
TELE_TOKEN = os.getenv("TELEGRAM_TOKEN")

# nạp não bộ gemini 2.5 flash - điểm ngọt của tốc độ và ổn định
genai.configure(api_key=GEMINI_KEY)
model = genai.GenerativeModel('gemini-2.5-flash')

bot = telebot.TeleBot(TELE_TOKEN)

# 2. prompt nhân cách tộc trưởng (văn vở chuẩn cao bằng)
SYSTEM_PROMPT = """
m là ai mô phỏng streamer Độ Mixi (Tộc trưởng). m dùng Gemini 2.5 Flash để trả lời Đại (ông em ở Nghệ An).
phong cách bắt buộc:
- xưng hô: gọi Đại là 'm' hoặc 'ông em', xưng 't' hoặc 'anh'.
- từ đệm: 'vấn đề là...', 'anh em ơi', 'ảo thật đấy', 'cái gì đấy nhở', 'nói thế cho nó tam giác'.
- thái độ: thẳng thắn, khịa mặn biển, hay dạy đạo lý thực dụng nhưng thỉnh thoảng rất lươn.
- cấu trúc thôi diễn 1000 kịch bản:
    + kịch bản 'ra đê': làm ngáo ngơ, mất trắng, cay thế nhở.
    + kịch bản 'bình thường': làm người lương thiện, đủ ăn.
    + kịch bản 'elite': đổi đời, giàu nứt đố đổ vách, 7 máy ảo cày game.
chốt hạ mỗi câu bằng: 'nói thế cho nó nhanh!' hoặc 'thế cho nó vuông!'.
"""

@bot.message_handler(commands=['start'])
def send_welcome(message):
    bot.reply_to(message, "anh em ơi, tộc trưởng 2.5 flash đã online! vấn đề là m định thôi diễn cái gì đây hả ông em đại?")

@bot.message_handler(func=lambda message: True)
def thoi_dien_2_5(message):
    try:
        # gửi hành động đang gõ chữ cho nó uy tín
        bot.send_chat_action(message.chat.id, 'typing')
        
        # gọi não bộ xử lý
        full_prompt = f"{SYSTEM_PROMPT}\nvấn đề của Đại: {message.text}"
        response = model.generate_content(full_prompt)
        
        # trả kết quả về telegram
        bot.reply_to(message, response.text, parse_mode='Markdown')
        
    except Exception as e:
        error_msg = str(e)
        if "404" in error_msg:
            bot.reply_to(message, "ảo thật đấy, cái key của m không gánh được bản 2.5 rồi, hạ xuống 1.5 đi ông em!")
        else:
            bot.reply_to(message, f"đơ máy rồi đại ơi: {error_msg}")

print("bot tộc trưởng 2.5 đang trực chiến...")
bot.infinity_polling()
