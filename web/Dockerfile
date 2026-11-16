# 빌드 컨텍스트는 web 폴더다.
#   docker build -t medilens-demo-web:local web
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
ARG VITE_LIVE_SEARCH_ENABLED=false
ENV VITE_LIVE_SEARCH_ENABLED=$VITE_LIVE_SEARCH_ENABLED
RUN npm run build

FROM nginxinc/nginx-unprivileged:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html/medilens-demo
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
