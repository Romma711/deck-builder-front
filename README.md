# Deck Builder

Aplicación web para armar, validar y compartir mazos de **Magic: The Gathering**, **Pokémon**, **Yu-Gi-Oh!** y **One Piece**.

Este repo es el front-end, hecho con Astro y React. El back-end es una API REST en Go: [Romma711/deck-builder](https://github.com/Romma711/deck-builder).

## Qué hace

- Buscar cartas en un catálogo sincronizado con Scryfall, TCGdex, OPTCG API y YGOPRODeck.
- Armar mazos y validarlos según las reglas de cada juego y formato.
- Publicar mazos, buscar los de otros jugadores y copiarlos a tu cuenta.
- Trabajar en organizaciones, con roles e invitaciones.

## Levantarlo con Docker

Solo necesitás Git y Docker con Compose. La API se descarga y compila sola desde su repo: no hace falta clonarla.

```bash
git clone https://github.com/Romma711/deck-builder-front.git
cd deck-builder-front
```

**1. Levantar la app.** La primera vez tarda unos minutos, porque compila todo:

```bash
docker compose up -d --build --wait
```

**2. Cargar las cartas y cinco mazos de ejemplo.** Descarga los cuatro catálogos y tarda unos minutos. Hace falta una sola vez:

```bash
docker compose run --rm seed
```

**3. Abrir http://localhost:4321** y crear una cuenta, o mirar los mazos de ejemplo en http://localhost:4321/search.

| Servicio | Qué es |
|---|---|
| `proxy` | Caddy, el único con un puerto abierto (4321). Manda `/api` y `/media` a la API y el resto al front |
| `web` | Este repo: Astro con SSR en Node |
| `api` | La API en Go. Crea las tablas al arrancar |
| `db` | PostgreSQL 18 |

Para apagarla sin perder los datos:

```bash
docker compose down
```

Para apagarla y borrar también los datos:

```bash
docker compose down -v
```

Es un entorno local: solo se puede abrir desde tu máquina y usa claves de base fijas. Para publicar el sitio hay una [guía de deploy](https://github.com/Romma711/deck-builder/blob/master/deploy/README.md).

## Desarrollo

Necesitás Node 22.22 o superior, pnpm y la API corriendo. Copiá la configuración y ajustá `PUBLIC_API_URL` en `.env` con la dirección de tu API:

```bash
cp .env.example .env
```

```bash
pnpm install
pnpm dev
```

| Comando | Qué hace |
|---|---|
| `pnpm dev` | Servidor de desarrollo en http://localhost:4321 |
| `pnpm build` | Build de producción en `dist/` |
| `pnpm check` | Revisa los tipos |
| `pnpm lint` | Corre ESLint |
| `pnpm gen:api` | Regenera los tipos de la API desde `openapi.yaml` |

## Stack

Astro 7, React 19, TypeScript y Tailwind CSS 4 en el front. Go, Gin y PostgreSQL en el back.
