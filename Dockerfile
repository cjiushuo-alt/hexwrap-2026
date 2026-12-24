FROM node:24-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .

ENV PORT=3456
ENV HOST=0.0.0.0
EXPOSE 3456

CMD ["node", "server.mjs"]
