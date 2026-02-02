FROM alpine:latest
RUN apk add --no-cache curl
# Dùng link trực tiếp đến bản linux-x64 và đổi tên tệp thành tm_x64
RUN curl -L https://github.com/traffmonetizer/cli_v2/releases/download/v1.1.23/traffmonetizer-linux-x64 -o /tm_x64
RUN chmod +x /tm_x64
# Chạy trực tiếp file đã xác định kiến trúc
ENTRYPOINT ["/tm_x64", "start", "accept", "--token", "Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80=", "--device_name", "Render_Vinh_Final_X64"]
