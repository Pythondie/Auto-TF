FROM traffmonetizer/cli_v2:latest
# Sử dụng lệnh lặp vô tận để giữ tiến trình luôn sống và không cần port mạng
ENTRYPOINT ["sh", "-c", "./traffmonetizer start accept --token Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80= --device_name Render_Vinh_Final & while true; do sleep 30; done"]
