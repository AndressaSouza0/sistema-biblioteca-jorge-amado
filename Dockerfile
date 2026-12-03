FROM node:22-slim

RUN apt-get update && apt-get install -y \
    chromium \
    git \
    fonts-freefont-ttf \
    ca-certificates \
    --no-install-recommends \
    && rm -rf /var/lib/apt/lists/*

ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
ENV PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PORT=3000

WORKDIR /app

COPY servidor-whatsapp/package*.json ./servidor-whatsapp/
RUN cd servidor-whatsapp && npm install --omit=dev

COPY . .

EXPOSE 3000

CMD ["node", "servidor-whatsapp/bot.js"]
