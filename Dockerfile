FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-fund --no-audit
COPY server.js ./
COPY src ./src
COPY public ./public
COPY scripts/account.js scripts/smoke.js ./scripts/
COPY database/schema.sql ./database/
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["node", "server.js"]
