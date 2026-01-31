import os
import telebot
import google.generativeai as genai

# 1. thiết lập bộ não ai
# m nạp keys này vào secrets của github/idx nhé
GEMINI_KEY = os.getenv("GEMINI_API_KEY")
TELE_TOKEN = os.getenv("TELEGRAM_TOKEN")

genai.configure(api_key=GEMINI_KEY)
model = genai.GenerativeModel('gemini-1.5-flash') # dùng bản flash cho nhanh

bot = telebot.TeleBot(TELE_TOKEN)

# 2. prompt thần thánh - đây là linh hồn của bot
SYSTEM_PROMPT = """
m là quân sư 'tà đạo' của đại. khi nhận vấn đề, m phải trả lời theo cấu trúc:
- giải thích bản chất: cực kỳ dễ hiểu, dùng ví dụ hài hước (lớp 5 cũng hiểu).
- mẹo độc đáo: đưa ra 1 cách làm 'hack' hoặc tắt cực nhanh.
- thôi diễn 1000 kịch bản: 
    + 20% thất bại thảm hại (do lười, do chủ quan).
    + 50% kết quả trung bình (làm theo cách thường).
    + 30% thành công rực rỡ (theo cách của m).
- kết luận: con đường thắng lợi tuyệt đối.
phong cách: sắc bén, hài hước, dùng slang gen z, gọi đại là 'm'.
"""

@bot.message_handler(func=lambda message: True)
def thoi_dien_multiverse(message):
    try:
        # bot gửi tin nhắn 'đang suy nghĩ' cho nó ngầu
        thinking_msg = bot.reply_to(message, "đợi tí, đang thôi diễn 1000 kịch bản cho m đây...")
        
        # gọi ai xử lý
        full_prompt = f"{SYSTEM_PROMPT}\nvấn đề của đại: {message.text}"
        response = model.generate_content(full_prompt)
        
        # trả kết quả và xóa cái tin nhắn 'đang suy nghĩ'
        bot.edit_message_text(response.text, chat_id=message.chat.id, message_id=thinking_msg.message_id)
        
    except Exception as e:
        bot.reply_to(message, f"lỗi rồi đại ơi: {str(e)}")

print("bot quân sư đã lên sàn...")
bot.polling()
