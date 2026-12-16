FROM node:22-alpine

WORKDIR /app

COPY package.json server.mjs firebase-applet-config.json ./
COPY web ./web

ENV NODE_ENV=production
ENV PORT=8080

EXPOSE 8080

CMD ["node", "server.mjs"]
