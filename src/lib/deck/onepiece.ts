/**
 * Reglas de mazo de One Piece en vivo: espejo de
 * `internal/app/gamespec/onepiece.go` del backend (Comprehensive Rules v1.2.1,
 * 5-1-2, y la lista oficial de prohibidas). El back es la autoridad.
 *
 * Datos de optcgapi en los atributos: `card_type`, `colors`, `cost`, `text`,
 * `types_text`; el back agrega `banned`, `banned_with` y `deck_limit`.
 */

type Card = { name: string; serial_set?: string; attributes?: Record<string, unknown> };

/** Formato de torneo donde rige la lista de prohibidas. */
const BANNED_FORMAT = 'standard';

function attr(card: Card, key: string): unknown {
  return card.attributes?.[key];
}

function strings(card: Card, key: string): string[] {
  const value = attr(card, key);
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

export function isLeader(card: Card): boolean {
  return attr(card, 'card_type') === 'Leader';
}

const COLOR_LABELS: Record<string, string> = {
  Red: 'rojo',
  Green: 'verde',
  Blue: 'azul',
  Purple: 'violeta',
  Black: 'negro',
  Yellow: 'amarillo',
};

export function describeColors(colors: string[]): string {
  return colors.map((color) => COLOR_LABELS[color] ?? color).join('/');
}

/** Restricciones del texto del líder ("Under the rules of this game…"). */
interface LeaderRules {
  maxCost?: number;
  maxEventCost?: number;
  onlyType?: string;
}

function leaderRules(leader: Card): LeaderRules {
  const text = typeof attr(leader, 'text') === 'string' ? (attr(leader, 'text') as string) : '';
  const maxCost = /you cannot include cards with a cost of (\d+) or more in your deck/i.exec(text);
  const maxEventCost = /you cannot include Events with a cost of (\d+) or more in your deck/i.exec(text);
  const onlyType = /you can only include "([^"]+)" type cards in your deck/i.exec(text);
  return {
    maxCost: maxCost ? Number(maxCost[1]) : undefined,
    maxEventCost: maxEventCost ? Number(maxEventCost[1]) : undefined,
    onlyType: onlyType?.[1],
  };
}

/**
 * Problema de una carta del mazo con el líder elegido (o undefined). Sirve
 * también para avisar en el buscador antes de agregarla.
 */
export function cardIssue(card: Card, leader: Card | undefined, format: string): string | undefined {
  if (format === BANNED_FORMAT && attr(card, 'banned') === true) return 'Prohibida en torneos oficiales';
  if (isLeader(card)) return 'Un Leader va solo en el slot de líder, no en el mazo';
  if (!leader) return undefined;

  const leaderColors = strings(leader, 'colors');
  const colors = strings(card, 'colors');
  if (leaderColors.length > 0 && colors.some((color) => !leaderColors.includes(color))) {
    return `Es ${describeColors(colors)}: tu líder es ${describeColors(leaderColors)}`;
  }

  const rules = leaderRules(leader);
  const cost = attr(card, 'cost');
  if (typeof cost === 'number') {
    if (rules.maxCost !== undefined && cost >= rules.maxCost) {
      return `Tu líder no admite cartas de costo ${rules.maxCost} o más`;
    }
    if (rules.maxEventCost !== undefined && attr(card, 'card_type') === 'Event' && cost >= rules.maxEventCost) {
      return `Tu líder no admite eventos de costo ${rules.maxEventCost} o más`;
    }
  }
  if (rules.onlyType) {
    const types = attr(card, 'types_text');
    if (typeof types !== 'string' || !types.includes(rules.onlyType)) {
      return `Tu líder solo admite cartas de tipo "${rules.onlyType}"`;
    }
  }
  return undefined;
}

export interface OnePieceIssues {
  leader?: string;
  /** Por número de carta */
  cards: Map<string, string>;
}

/** Reglas del mazo completo: cartas contra el líder y pares prohibidos. */
export function onePieceIssues(
  format: string,
  leader: Card | undefined,
  cards: { card: Card & { serial_set: string } }[],
): OnePieceIssues {
  const result: OnePieceIssues = { cards: new Map() };
  if (leader && format === BANNED_FORMAT && attr(leader, 'banned') === true) {
    result.leader = 'Este líder está prohibido en torneos oficiales';
  }

  for (const { card } of cards) {
    const issue = cardIssue(card, leader, format);
    if (issue) result.cards.set(card.serial_set.trim(), issue);
  }

  if (format === BANNED_FORMAT) {
    const present = new Set(cards.map(({ card }) => card.serial_set.trim()));
    if (leader?.serial_set) present.add(leader.serial_set.trim());
    const pairIssue = (card: Card) => {
      const partner = strings(card, 'banned_with').find((other) => present.has(other));
      return partner ? `No puede estar en el mismo mazo que ${partner} (par prohibido)` : undefined;
    };
    if (leader) result.leader ??= pairIssue(leader);
    for (const { card } of cards) {
      const number = card.serial_set.trim();
      const issue = pairIssue(card);
      if (issue && !result.cards.has(number)) result.cards.set(number, issue);
    }
  }
  return result;
}
