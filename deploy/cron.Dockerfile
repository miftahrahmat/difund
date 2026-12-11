# Build context = akar repo.
FROM alpine:3.20
RUN apk add --no-cache curl tzdata
ENV TZ=Asia/Jakarta
COPY deploy/crontab /etc/difund/crontab
COPY deploy/cron-entrypoint.sh /usr/local/bin/cron-entrypoint.sh
RUN chmod +x /usr/local/bin/cron-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/cron-entrypoint.sh"]
