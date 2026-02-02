FROM alpine:latest
RUN apk add --no-cache curl
RUN curl -L https://github.com/traffmonetizer/cli_v2/releases/latest/download/traffmonetizer -o /tm
RUN chmod +x /tm
ENTRYPOINT ["/tm", "start", "accept", "--token", "Ca2DM+K+shkqzmnWpKeju7eCIC4ScmJFN0HEXcJyI80=", "--device_name", "Render_Vinh_Final"]
