FROM alpine:3.20 AS build

WORKDIR /app

COPY index.html styles.css app.js ./

RUN mkdir -p dist && cp index.html styles.css app.js dist/

FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
