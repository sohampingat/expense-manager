FROM node:22-alpine AS base
WORKDIR /app
RUN corepack enable

FROM base AS deps
COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY backend/platform-api/package.json backend/platform-api/package.json
RUN pnpm install --frozen-lockfile=false

FROM deps AS build
COPY . .
RUN pnpm prisma:generate
RUN pnpm --filter @expense-manager/platform-api build

FROM node:22-alpine AS runtime
WORKDIR /app
RUN apk add --no-cache postgresql-client openssl libc6-compat
RUN addgroup -S app && adduser -S app -G app
RUN corepack enable

COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/package.json ./package.json
COPY --from=build /app/pnpm-workspace.yaml ./pnpm-workspace.yaml
COPY --from=build /app/backend/platform-api/dist ./backend/platform-api/dist
COPY --from=build /app/backend/platform-api/package.json ./backend/platform-api/package.json
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/scripts ./scripts

RUN chown -R app:app /app

USER app
EXPOSE 4010
CMD ["node", "backend/platform-api/dist/main.js"]
