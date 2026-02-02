FROM traffmonetizer/cli_v2:latest
# Sử dụng tail -f để duy trì sự sống mà không cần root hay cài thêm gì
ENTRYPOINT ["sh", "-c", "./traffmonetizer start accept --token Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80= --device_name Render_Vinh_Final & tail -f /dev/null"]
