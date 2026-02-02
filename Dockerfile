FROM alpine:latest
RUN apk add --no-cache curl gcompat
# Tải bản x64 chuẩn
RUN curl -L https://github.com/traffmonetizer/cli_v2/releases/latest/download/traffmonetizer-linux-x64 -o /tm
RUN chmod +x /tm
# Mở cổng 10000 bằng nc và chạy app song song
ENTRYPOINT ["sh", "-c", "nc -lk -p 10000 -e echo 'hi' & ./tm start accept --token Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80= --device_name Render_Vinh_Final"]
