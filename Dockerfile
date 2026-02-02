FROM ubuntu:22.04

# thiết lập môi trường không tương tác để tránh treo khi build
ENV DEBIAN_FRONTEND=noninteractive

# cài đặt các thư viện lõi cho việc thực thi binary và giả lập mạng
RUN apt-get update && apt-get install -y \
    curl \
    ca-certificates \
    netcat \
    && rm -rf /var/lib/apt/lists/*

# tải và thiết lập đặc quyền thực thi cho traffmonetizer (bản x64 chuẩn cho render)
RUN curl -L https://github.com/traffmonetizer/cli_v2/releases/latest/download/traffmonetizer-linux-x64 -o /tm \
    && chmod +x /tm

# tạo script khởi động để quản lý 2 tiến trình: web server giả và máy đào lúa
RUN echo '#!/bin/bash\n\
# mở cổng mạng phản hồi liên tục cho render (cổng $PORT do render cấp hoặc 10000)\n\
while true; do (echo -e "HTTP/1.1 200 OK\n\n live") | nc -lp ${PORT:-10000}; done &\n\
# khởi động máy đào lúa\n\
./tm start accept --token "Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80=" --device_name "Render_Vinh_Prime"\n\
# giữ container không bao giờ thoát\n\
tail -f /dev/null' > /start.sh && chmod +x /start.sh

# render yêu cầu cổng này để xác nhận ứng dụng sống
EXPOSE 10000

ENTRYPOINT ["/bin/bash", "/start.sh"]
