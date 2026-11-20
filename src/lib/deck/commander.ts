/**
 * Reglas de Commander y Brawl en vivo: espejo de
 * `internal/app/gamespec/mtg_commander.go` del backend (Comprehensive Rules
 * 903 y 702.124). El back es la autoridad y recalcula todo al guardar.
 *
 * La elegibilidad y las habilidades de partner vienen calculadas en los
 * atributos de las cartas del catálogo (`can_be_commander`,
 * `can_be_brawl_commander`, `partner`, `deck_limit`). Si una carta no las
 * tiene (hecha a mano), no se la bloquea: decide el backend.
 */

/** Formatos de Magic con comandante. */
export const COMMANDER_FORMATS = new Set(['commander', 'brawl']);

export function isCommanderFormat(game: string, format: string): boolean {
  return game === 'mtg' && COMMANDER_FORMATS.has(format);
}

/** Lo mínimo de una carta: sirve para CardInput, Card del back o impresiones del buscador. */
type Card = { name: string; attributes?: Record<string, unknown> };

const BASIC_LANDS = new Set(['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes']);
const BASIC_TYPES = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];

function strings(card: Card, key: string): string[] | undefined {
  const value = card.attributes?.[key];
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined;
}

function text(card: Card, key: string): string {
  const value = card.attributes?.[key];
  return typeof value === 'string' ? value : '';
}

/** Puede ser comandante en el formato (true si la carta no trae el dato). */
export function canBeCommander(card: Card, format: string): boolean {
  const flag = card.attributes?.[format === 'brawl' ? 'can_be_brawl_commander' : 'can_be_commander'];
  return typeof flag === 'boolean' ? flag : true;
}

function partnerAbilities(card: Card): string[] {
  return strings(card, 'partner') ?? [];
}

/** El líder tiene alguna habilidad que permite un segundo comandante. */
export function allowsPartner(card: Card): boolean {
  return partnerAbilities(card).some((ability) => ability !== 'background' && ability !== 'doctor');
}

/** Dos cartas pueden ser comandantes juntas (CR 702.124h-m; las variantes no se combinan). */
export function canPair(a: Card, b: Card): boolean {
  const pa = partnerAbilities(a);
  const pb = partnerAbilities(b);
  const either = (x: string, y: string) => (pa.includes(x) && pb.includes(y)) || (pb.includes(x) && pa.includes(y));

  if (pa.includes('partner') && pb.includes('partner')) return true;
  if (pa.some((ability) => ability.startsWith('partner—') && pb.includes(ability))) return true;
  if (pa.includes(`partner with ${b.name}`) && pb.includes(`partner with ${a.name}`)) return true;
  if (either('choose a background', 'background')) return true;
  return either("doctor's companion", 'doctor');
}

/** Un Background solo va como segundo comandante de una carta con "Choose a Background". */
function isPairedBackground(card: Card, other: Card | undefined): boolean {
  return (
    other !== undefined &&
    partnerAbilities(card).includes('background') &&
    partnerAbilities(other).includes('choose a background')
  );
}

/** Identidad de color (nombres: "White", "Blue"…); sin el dato, sus colores. */
export function colorIdentity(card: Card): string[] {
  return strings(card, 'color_identity') ?? (strings(card, 'colors') ?? []).filter((color) => color !== 'Colorless');
}

export function isBasicLand(card: Card): boolean {
  return (strings(card, 'supertypes') ?? []).includes('Basic') || BASIC_LANDS.has(card.name.trim());
}

function basicLandType(card: Card): string | undefined {
  const subtypes = strings(card, 'subtypes') ?? [];
  return BASIC_TYPES.find((type) => subtypes.includes(type) || card.name.trim() === type);
}

/** Copias permitidas por el texto de la carta: -1 = sin límite, undefined = sin regla propia. */
export function deckLimit(card: Card): number | undefined {
  const limit = card.attributes?.deck_limit;
  return typeof limit === 'number' && limit !== 0 ? limit : undefined;
}

/** El comandante cambia las reglas de construcción (Rulebreaker): no se valida la identidad. */
function isRulebreaker(card: Card): boolean {
  const front = text(card, 'oracle_text').split('\n//\n')[0];
  return front.split('\n').some((line) => /^rulebreaker/i.test(line.trim()));
}

const COLOR_LABELS: Record<string, string> = {
  White: 'blanco',
  Blue: 'azul',
  Black: 'negro',
  Red: 'rojo',
  Green: 'verde',
};

export function describeIdentity(colors: string[]): string {
  if (colors.length === 0) return 'incolora';
  return colors.map((color) => COLOR_LABELS[color] ?? color).join(', ');
}

export interface CommanderIssues {
  leader?: string;
  partner?: string;
  /** Por nombre de carta */
  cards: Map<string, string>;
  /** Identidad combinada de los comandantes (undefined si no se valida) */
  identity?: string[];
}

interface CommanderDeck {
  format: string;
  leader?: Card;
  partner?: Card;
  cards: { card: Card; quantity: number }[];
}

/** Reglas de comandante, partner, identidad de color y comandante repetido. */
export function commanderIssues({ format, leader, partner, cards }: CommanderDeck): CommanderIssues {
  const result: CommanderIssues = { cards: new Map() };
  if (!leader) return result;
  const brawl = format === 'brawl';
  const formatName = brawl ? 'Brawl' : 'Commander';

  if (!canBeCommander(leader, format) && !isPairedBackground(leader, partner)) {
    result.leader = `${leader.name} no puede ser comandante en ${formatName}`;
  }
  if (partner) {
    if (!canBeCommander(partner, format) && !isPairedBackground(partner, leader)) {
      result.partner = `${partner.name} no puede ser comandante en ${formatName}`;
    } else if (!canPair(leader, partner)) {
      result.partner = `${leader.name} y ${partner.name} no pueden ser comandantes juntos`;
    }
  }

  // El comandante no puede repetirse entre las otras cartas.
  for (const commander of [leader, partner]) {
    if (!commander) continue;
    const repeated = cards.find(({ card }) => card.name.trim() === commander.name.trim());
    if (repeated && !isBasicLand(repeated.card) && deckLimit(repeated.card) === undefined) {
      result.cards.set(repeated.card.name.trim(), 'Ya es tu comandante: no puede estar también en el mazo');
    }
  }

  // Identidad de color combinada de los comandantes.
  const commanders = partner ? [leader, partner] : [leader];
  if (commanders.some(isRulebreaker)) return result;
  const identity = [...new Set(commanders.flatMap(colorIdentity))];
  result.identity = identity;

  // Brawl con comandante incoloro: básicas de un solo tipo (CR 903.12e).
  const colorlessBrawl = brawl && identity.length === 0;
  const basicCopies = new Map<string, number>();

  for (const { card, quantity } of cards) {
    const type = basicLandType(card);
    if (colorlessBrawl && isBasicLand(card) && type) {
      basicCopies.set(type, (basicCopies.get(type) ?? 0) + quantity);
      continue;
    }
    const outside = colorIdentity(card).filter((color) => !identity.includes(color));
    if (outside.length > 0 && !result.cards.has(card.name.trim())) {
      result.cards.set(
        card.name.trim(),
        `Fuera de la identidad de color del comandante (${describeIdentity(identity)}): es ${describeIdentity(colorIdentity(card))}`,
      );
    }
  }
  if (basicCopies.size > 1) {
    const [chosen] = [...basicCopies.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    for (const { card } of cards) {
      const type = basicLandType(card);
      if (isBasicLand(card) && type && type !== chosen) {
        result.cards.set(
          card.name.trim(),
          `Con un comandante incoloro, Brawl admite básicas de un solo tipo (te quedan ${chosen})`,
        );
      }
    }
  }
  return result;
}
