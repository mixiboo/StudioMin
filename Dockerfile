FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json .npmrc ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY dist ./dist
COPY public ./public
COPY assets ./assets
COPY scripts/start.cjs ./scripts/start.cjs
ENV NODE_ENV=production
CMD ["node", "scripts/start.cjs"]
