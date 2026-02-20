import os
import telebot
import google.generativeai as genai

# kỹ thuật ánh xạ chuẩn: lấy từ KEY1 đến KEY4
keys = [os.getenv(f'KEY{i}') for i in range(1, 5)] 
# lúc này: keys[0] sẽ lấy KEY1, keys[1] lấy KEY2... chuẩn bài!

bot = telebot.TeleBot(os.getenv('TELEGRAM_TOKEN'))
chat_id = os.getenv('TELEGRAM_CHAT_ID')

def ghost_ask(key, task, context=""):
    if not key:
        return "đại ơi, chìa khóa này bị rỉ rồi (key is None)"
    try:
        genai.configure(api_key=key)
        # dùng bản 2.0 flash exp để tra cứu internet
        model = genai.GenerativeModel('gemini-2.0-flash-exp', tools=[{'google_search': {}}])
        return model.generate_content(f"{task}\nBối cảnh: {context}").text
    except Exception as e:
        return f"não bộ bị nhiễu: {str(e)}"

@bot.message_handler(func=lambda m: True)
def handle(m):
    bot.send_message(m.chat.id, "💀 hội đồng quỷ dị 2.0 (KEY 1-4) đang thẩm...")
    
    # thực thi vòng lặp phản biện
    r1 = ghost_ask(keys[0], f"phác thảo giải pháp tà đạo cho: {m.text}")
    r2 = ghost_ask(keys[1], f"tìm lỗi và lỗ hổng của: {r1}")
    r3 = ghost_ask(keys[2], f"tối ưu bản thảo {r1} dựa trên lỗi {r2} thành bản chuẩn nhất")
    r4 = ghost_ask(keys[3], f"chuyển sang giọng đại ca nghệ an, mặn biển, chốt bằng 'nói thế cho nó tam giác!': {r3}")

    bot.send_message(m.chat.id, r4)

bot.polling(none_stop=True)
