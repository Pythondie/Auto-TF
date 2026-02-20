import os
import telebot
import google.generativeai as genai

# cấu hình gemini 2.0 flash - tích hợp google search
def ask_gemini_prime(key, role_prompt, user_content):
    try:
        genai.configure(api_key=key)
        # kích hoạt chế độ tự cập nhật thông tin mạng (google_search)
        model = genai.GenerativeModel(
            model_name='gemini-2.0-flash-exp',
            tools=[{'google_search': {}}] 
        )
        response = model.generate_content(f"{role_prompt}\n\nYêu cầu: {user_content}")
        return response.text
    except Exception as e:
        return f"Sập nguồn rồi đại ơi: {str(e)}"

keys = [os.getenv(f'KEY{i}') for i in range(1, 5)]
bot = telebot.TeleBot(os.getenv('TELEGRAM_TOKEN'))
chat_id = os.getenv('TELEGRAM_CHAT_ID')

@bot.message_handler(func=lambda message: True)
def handle_message(message):
    input_text = message.text
    bot.send_message(chat_id, "📡 4 bộ não 2.0 đang kết nối internet để check thông tin cho đại...")

    # hội đồng 4 nhân cách - mỗi đứa đều có quyền tra cứu web
    p1 = ask_gemini_prime(keys[0], "m là thợ săn tin tức hacker, hãy tìm các trick/code mới nhất về:", input_text)
    p2 = ask_gemini_prime(keys[1], "m là chuyên gia bảo mật, hãy phản biện và chỉ ra rủi ro của thông tin này:", p1)
    p3 = ask_gemini_prime(keys[2], f"tối ưu hóa bản thảo {p1} dựa trên phản biện {p2} thành bản code chuẩn nhất.", "")
    p4 = ask_gemini_prime(keys[3], "viết lại bằng giọng dân nghệ an, mặn mòi, chốt bằng 'nói thế cho nó tam giác!':", p3)

    bot.send_message(chat_id, p4)

bot.polling(none_stop=True)
