# Local development image for the Express API. Production runs on Lambda (serverless deploy), not this.
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY scripts ./scripts

ENV PORT=4000
EXPOSE 4000

CMD ["node", "src/local.js"]
