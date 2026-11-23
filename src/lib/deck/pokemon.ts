/**
 * Reglas de mazo de Pokémon en vivo: espejo de
 * `internal/app/gamespec/pokemon.go` del backend (TCG Tournament Handbook,
 * revisión del 1/9/2026). El back es la autoridad.
 *
 * Los datos vienen de TCGdex en los atributos de cada carta: `energy_kind`,
 * `stage`, `ace_spec`, `radiant`, `prism_star`, `legal_<formato>` y
 * `banned_<formato>` (lista oficial de prohibidas, que agrega el back). Si una
 * carta no los trae (hecha a mano), no se la bloquea. Los grupos V-UNION solo
 * los valida el back.
 */

type Card = { name: string; attributes?: Record<string, unknown> };

const BASIC_ENERGIES = new Set([
  'Grass Energy',
  'Fire Energy',
  'Water Energy',
  'Lightning Energy',
  'Psychic Energy',
  'Fighting Energy',
  'Darkness Energy',
  'Metal Energy',
  'Fairy Energy',
]);

/** Nombres con el personaje entre paréntesis cuentan como la misma carta. */
const CHARACTER_VARIANTS = ["Professor's Research", "Boss's Orders"];

const FORMAT_LABELS: Record<string, string> = { standard: 'Standard', expanded: 'Expanded' };

function attr(card: Card, key: string): unknown {
  return card.attributes?.[key];
}

/**
 * Nombre con el que se cuentan las copias: el personaje entre paréntesis no
 * cuenta, "Shaymin EX" = "Shaymin-EX" (también GX), y las LV.X y δ cuentan
 * junto con la carta normal. Los "ex" en minúscula son otro nombre.
 */
export function pokemonCopyName(name: string): string {
  const normalized = name.trim().replace(/’/g, "'");
  const base = CHARACTER_VARIANTS.find((variant) => normalized.startsWith(`${variant} (`));
  if (base) return base;
  return normalized.replace(/ (LV\.X|δ)$/, '').replace(/[ -](EX|GX)$/, '-$1');
}

/** Energía básica: la única sin límite de copias. */
export function isBasicEnergy(card: Card): boolean {
  if (attr(card, 'kind') !== 'energy') return false;
  const kind = attr(card, 'energy_kind');
  return typeof kind === 'string' ? kind === 'basic' : BASIC_ENERGIES.has(card.name.trim());
}

/** Prism Star (◇): una copia por nombre. */
export function isPrismStar(card: Card): boolean {
  return attr(card, 'prism_star') === true;
}

/** Pokémon Básico; si no se sabe la etapa, se lo da por posible. */
function isBasicPokemon(card: Card): boolean {
  if (attr(card, 'kind') !== 'pokemon') return false;
  const stage = attr(card, 'stage');
  return typeof stage !== 'string' || stage === 'Basic' || stage === 'Baby';
}

/** Mensaje si la carta no es legal en el formato (undefined si lo es o no se sabe). */
export function legalityIssue(card: Card, format: string): string | undefined {
  const label = FORMAT_LABELS[format] ?? format;
  if (attr(card, `banned_${format}`) === true) return `Prohibida en ${label}`;
  return attr(card, `legal_${format}`) === false ? `No es legal en ${label}` : undefined;
}

export interface PokemonIssues {
  /** Por nombre de carta (tal como está en el mazo) */
  cards: Map<string, string>;
  /** Problemas del mazo en general */
  deck: string[];
}

/** Legalidad, una ACE SPEC, un Radiante y al menos un Pokémon Básico. */
export function pokemonIssues(format: string, cards: { card: Card; quantity: number }[]): PokemonIssues {
  const result: PokemonIssues = { cards: new Map(), deck: [] };
  let aceSpecs = 0;
  let radiants = 0;

  for (const { card, quantity } of cards) {
    const legality = legalityIssue(card, format);
    if (legality) result.cards.set(card.name.trim(), legality);
    if (attr(card, 'ace_spec') === true) aceSpecs += quantity;
    if (attr(card, 'radiant') === true) radiants += quantity;
  }

  for (const { card } of cards) {
    const name = card.name.trim();
    if (result.cards.has(name)) continue;
    if (aceSpecs > 1 && attr(card, 'ace_spec') === true) {
      result.cards.set(name, `Solo puede haber 1 carta ACE SPEC en el mazo (hay ${aceSpecs})`);
    } else if (radiants > 1 && attr(card, 'radiant') === true) {
      result.cards.set(name, `Solo puede haber 1 Pokémon Radiante en el mazo (hay ${radiants})`);
    }
  }

  if (cards.length > 0 && !cards.some(({ card }) => isBasicPokemon(card))) {
    result.deck.push('El mazo necesita al menos un Pokémon Básico');
  }
  return result;
}
