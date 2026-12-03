# Build from the repository root: docker build -f apps/api/Dockerfile -t interviewly-api .
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/contracts/package.json packages/contracts/
COPY apps/api/package.json apps/api/
RUN npm ci --workspaces --include-workspace-root
COPY prisma prisma
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN npx prisma generate --schema prisma/schema.prisma \
 && npm run build -w @interviewly/contracts \
 && npm run build -w @interviewly/api \
 && npm prune --omit=dev --workspaces --include-workspace-root

FROM node:22-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/contracts packages/contracts
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/package.json apps/api/
COPY --from=build /app/prisma prisma
USER node
EXPOSE 3000
CMD ["node", "apps/api/dist/main.js"]
