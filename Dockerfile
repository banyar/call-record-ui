# call-record-ui: build the static bundle, then serve it with nginx.
# nginx also proxies /api to call-record-api, so the pages and the API share
# one origin and no CORS is needed (README, "Deploy").

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# The official image runs envsubst on /etc/nginx/templates/*.template at
# start, filling API_UPSTREAM and RT_ORIGIN from the environment.
COPY deploy/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV API_UPSTREAM=http://call-record-api:8002 \
    RT_ORIGIN="'self'" \
    NGINX_ENVSUBST_FILTER="^(API_UPSTREAM|RT_ORIGIN)$"
EXPOSE 80
