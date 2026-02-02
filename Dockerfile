FROM traffmonetizer/cli_v2:latest
# Dùng nodejs có sẵn để mở cổng mạng đánh lừa Render
ENTRYPOINT ["sh", "-c", "node -e \"require('http').createServer((req, res) => res.end('live')).listen(process.env.PORT || 10000)\" & ./traffmonetizer start accept --token Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80= --device_name Render_Vinh_Final"]
