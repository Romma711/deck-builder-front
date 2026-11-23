/**
 * Servicios del catálogo: juegos, formatos y cartas (tag `catálogo`).
 * Juegos y listado de cartas son públicos; la búsqueda agrupada del editor
 * (lookup, prints, import) requiere sesión.
 */

import type { Card, CardGroup, Game, LookupMeta, Paged } from '../../types/api';
import { request, type CallOptions } from './client';

export type CardsQuery = {
  /** Código de juego (p. ej. mtg) */
  game?: string;
  /** Búsqueda por nombre (ILIKE) */
  q?: string;
  limit?: number;
  offset?: number;
};

/** GET /games — juegos activos con sus formatos */
export function listGames(options: CallOptions = {}): Promise<Paged<Game>> {
  return request<Paged<Game>>('/games', { auth: 'none', ...options });
}

/** GET /games/{code} — un juego por código */
export function getGame(code: string): Promise<Game> {
  return request<Game>(`/games/${encodeURIComponent(code)}`, { auth: 'none' });
}

/** GET /cards — catálogo de cartas (filtros combinables, paginado). `signal` permite cancelar búsquedas viejas. */
export function listCards(query: CardsQuery = {}, signal?: AbortSignal): Promise<Paged<Card>> {
  return request<Paged<Card>>('/cards', { auth: 'none', signal }, query);
}

/** GET /cards/{id} — una carta por ID */
export function getCard(id: string): Promise<Card> {
  return request<Card>(`/cards/${encodeURIComponent(id)}`, { auth: 'none' });
}

/**
 * GET /cards/lookup — cartas que coinciden con `q`, cada una con todas sus
 * impresiones. Si el catálogo no tiene nada, el backend consulta al
 * proveedor del juego (`meta.source = 'external'`).
 */
export function lookupCards(game: string, q: string, signal?: AbortSignal): Promise<{ data: CardGroup[]; meta: LookupMeta }> {
  return request<{ data: CardGroup[]; meta: LookupMeta }>('/cards/lookup', { signal }, { game, q });
}

/** POST /cards/import — guarda en el catálogo una impresión del respaldo en vivo */
export function importCard(game: string, externalId: string): Promise<Card> {
  return request<Card>('/cards/import', { method: 'POST', body: { game, external_id: externalId } });
}
