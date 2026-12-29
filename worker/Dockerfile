# NOT YET BUILT OR TESTED: no Docker was available during development.
FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY tsconfig.json ./
COPY packages packages
COPY src src
COPY worker worker
ENV NODE_ENV=production CHROME_PATH=/usr/bin/chromium
USER node
CMD ["node", "--import", "tsx", "worker/main.ts"]
