FROM traffmonetizer/cli_v2:latest
# Cài đặt python3 để tạo một web server giả đánh lừa Render
USER root
RUN apt-get update && apt-get install -y python3
# Tạo script chạy song song: web server giả ở cổng 10000 và app đào lúa
ENTRYPOINT ["sh", "-c", "python3 -m http.server 10000 & ./traffmonetizer start accept --token Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80= --device_name Render_Vinh_Final"]
