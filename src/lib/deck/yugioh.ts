/**
 * Reglas de mazo de Yu-Gi-Oh! en vivo: espejo de
 * `internal/app/gamespec/yugioh.go` del backend (Official Rulebook y la lista
 * Forbidden & Limited del TCG). El back es la autoridad.
 *
 * Partes del mazo: Main (40–60, lo cubre el tamaño del formato), Extra (0–15,
 * solo Fusión/Sincronía/Xyz/Link) y Side (0–15). Las copias se cuentan por
 * nombre sumando las tres partes.
 */

import type { DeckZone } from '../../types/api';

type Card = { name: string; attributes?: Record<string, unknown> };

export const MAX_EXTRA = 15;
export const MAX_SIDE = 15;

/** Formato donde rige la lista Forbidden & Limited (Advanced). */
const BANLIST_FORMAT = 'standard';

export const ZONE_LABELS: Record<DeckZone, string> = {
  main: 'Main Deck',
  extra: 'Extra Deck',
  side: 'Side Deck',
};

function attr(card: Card, key: string): unknown {
  return card.attributes?.[key];
}

/** Monstruo de Fusión, Sincronía, Xyz o Link: va en el Extra Deck. */
export function isExtraDeckMonster(card: Card): boolean {
  const extra = attr(card, 'extra_deck');
  if (typeof extra === 'boolean') return extra;
  return ['fusion', 'synchro', 'xyz', 'link'].includes(String(attr(card, 'monster_kind')));
}

/** Parte del mazo donde va una carta al agregarla. */
export function defaultZone(card: Card): DeckZone {
  return isExtraDeckMonster(card) ? 'extra' : 'main';
}

type BanStatus = 'Forbidden' | 'Limited' | 'Semi-Limited';

function banStatus(card: Card, format: string): BanStatus | undefined {
  if (format !== BANLIST_FORMAT) return undefined;
  const status = attr(card, 'ban_tcg');
  return status === 'Forbidden' || status === 'Limited' || status === 'Semi-Limited' ? status : undefined;
}

/** Copias permitidas por la lista (undefined = las 3 de siempre). */
export function banlistLimit(card: Card, format: string): number | undefined {
  const status = banStatus(card, format);
  if (status === 'Limited') return 1;
  if (status === 'Semi-Limited') return 2;
  return undefined;
}

/** Aviso para el buscador. */
export function banlistNotice(card: Card, format: string): string | undefined {
  switch (banStatus(card, format)) {
    case 'Forbidden':
      return 'Prohibida (Forbidden) en Advanced';
    case 'Limited':
      return 'Limitada: 1 copia';
    case 'Semi-Limited':
      return 'Semilimitada: 2 copias';
    default:
      return undefined;
  }
}

export interface YugiohIssues {
  /** Por clave de entrada del borrador */
  entries: Map<string, string>;
  /** Problemas de una parte entera */
  zones: string[];
}

/** Partes del mazo, tamaños de Extra y Side, y cartas prohibidas. */
export function yugiohIssues(
  format: string,
  entries: { key: string; card: Card; quantity: number; zone: DeckZone }[],
): YugiohIssues {
  const result: YugiohIssues = { entries: new Map(), zones: [] };
  const totals: Record<DeckZone, number> = { main: 0, extra: 0, side: 0 };

  for (const entry of entries) {
    totals[entry.zone] += entry.quantity;
    if (banStatus(entry.card, format) === 'Forbidden') {
      result.entries.set(entry.key, 'Prohibida (Forbidden) en Advanced');
    } else if (entry.zone === 'main' && isExtraDeckMonster(entry.card)) {
      result.entries.set(entry.key, 'Es un monstruo del Extra Deck: no va en el Main Deck');
    } else if (entry.zone === 'extra' && !isExtraDeckMonster(entry.card)) {
      result.entries.set(entry.key, 'En el Extra Deck solo van monstruos Fusión, Sincronía, Xyz y Link');
    }
  }
  if (totals.extra > MAX_EXTRA) result.zones.push(`El Extra Deck admite hasta ${MAX_EXTRA} cartas (tiene ${totals.extra})`);
  if (totals.side > MAX_SIDE) result.zones.push(`El Side Deck admite hasta ${MAX_SIDE} cartas (tiene ${totals.side})`);
  return result;
}
