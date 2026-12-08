# syntax=docker/dockerfile:1
# Front Astro (SSR con @astrojs/node, modo standalone).
#
# Build multi-stage: dependencias → build → runtime mínimo con solo las
# dependencias de producción y usuario no root.
#
# La imagen no depende del dominio: el navegador llama a la API en su mismo
# origen (/api/v3, servido por el reverse proxy) y el SSR la alcanza por la
# red interna con API_INTERNAL_URL. Solo PUBLIC_SITE_URL se fija en el build
# (canonical y sitemap).

ARG NODE_VERSION=24
ARG PNPM_VERSION=12

FROM node:${NODE_VERSION}-alpine AS base
ARG PNPM_VERSION
RUN npm install -g pnpm@${PNPM_VERSION}
WORKDIR /app

# Capa de dependencias: se cachea mientras no cambie el lockfile.
FROM base AS deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS prod-deps
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile --prod

FROM deps AS build
ARG PUBLIC_SITE_URL=""
ENV PUBLIC_SITE_URL=${PUBLIC_SITE_URL}
# "true" muestra el aviso de demo arriba de todas las páginas.
ARG PUBLIC_DEMO_MODE=""
ENV PUBLIC_DEMO_MODE=${PUBLIC_DEMO_MODE}
COPY . .
RUN pnpm build

FROM node:${NODE_VERSION}-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=4321
COPY --from=prod-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
USER node
EXPOSE 4321
HEALTHCHECK --interval=15s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:4321/ >/dev/null || exit 1
CMD ["node", "./dist/server/entry.mjs"]
