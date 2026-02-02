FROM debian:stable-slim
RUN apt-get update && apt-get install -y curl && rm -rf /var/lib/apt/lists/*
# Tải bản linux-x64 chuẩn
RUN curl -L https://github.com/traffmonetizer/cli_v2/releases/latest/download/traffmonetizer-linux-x64 -o /tm
RUN chmod +x /tm
ENTRYPOINT ["/tm", "start", "accept", "--token", "Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80=", "--device_name", "Render_Vinh_Final"]
