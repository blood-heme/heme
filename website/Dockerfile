FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS site
WORKDIR /site
COPY generate.mjs home.html demo.html night-ferry.html stillwater.html ./
COPY docs docs
COPY public public
RUN node generate.mjs && chmod -R a+rX dist

FROM nginx:alpine@sha256:25a0ee122bb000ec1286aa01f6dd34c8e01fb1a2c730e723398c513093cdc2c8
COPY nginx.conf /etc/nginx/nginx.conf
COPY --from=site /site/dist/ /srv/site/
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1
ENTRYPOINT ["nginx","-g","daemon off;"]
