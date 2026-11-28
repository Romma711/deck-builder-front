/**
 * Interpretación de `error.details` de un VALIDATION_ERROR del backend Go.
 *
 * Contrato real (no el que sugiere el OpenAPI):
 * - Las CLAVES son nombres de campo de Go, no los del JSON: `Username`,
 *   `DeckSize`, `Leader`, y rutas como `cards[0].mana_value`,
 *   `leader.card_type` o `cards.Lightning Bolt` (reglas de copias por nombre).
 * - Los VALORES son códigos de validación, no mensajes: `required`, `min`,
 *   `email`, `max=4_copies`, `format_range=[60,60]`, `oneof=[Leader]`…
 *
 * Este módulo es el único lugar que conoce ese formato: si el backend pasa a
 * devolver claves JSON y mensajes legibles, solo cambia esto.
 */

/** Normaliza una clave para compararla: `DeckSize`, `deck_size` y `decksize` coinciden. */
export function normalizeDetailKey(key: string): string {
  return key.replace(/_/g, '').toLowerCase();
}

/** Nombres legibles de atributos de carta frecuentes en los GameSpec. */
const ATTRIBUTE_LABELS: Record<string, string> = {
  type: 'tipo',
  card_type: 'tipo de carta',
  kind: 'clase',
  colors: 'colores',
  mana_value: 'valor de maná',
  image: 'imagen',
  quantity: 'cantidad',
  hp: 'PS',
  extra_deck: 'Extra Deck',
  side_deck: 'Side Deck',
  zone: 'parte del mazo',
  types: 'tipos',
  life: 'vida',
  power: 'poder',
  atk: 'ATK',
  def: 'DEF',
};

export function attributeLabel(attribute: string): string {
  return ATTRIBUTE_LABELS[attribute] ?? attribute;
}

/** Traduce un código de validación del backend a un mensaje en castellano. */
export function describeReason(reason: string): string {
  const value = reason.trim();

  let match = /^max=(\d+)_copies$/.exec(value);
  if (match) return `Máximo ${match[1]} ${match[1] === '1' ? 'copia' : 'copias'} por carta`;

  match = /^mismatch_cards=(\d+)$/.exec(value);
  if (match) return `El tamaño declarado no coincide con las ${match[1]} cartas enviadas`;

  match = /^format_range=\[(\d+),(\d+)\]$/.exec(value);
  if (match) {
    const [, min, max] = match;
    if (max === '0') return `El formato exige al menos ${min} cartas`;
    return min === max ? `El formato exige ${min} cartas` : `El formato admite entre ${min} y ${max} cartas`;
  }

  match = /^max=(\d+)_cards$/.exec(value);
  if (match) return `Admite hasta ${match[1]} cartas`;

  match = /^leader_max_cost=(\d+)$/.exec(value);
  if (match) return `Tu líder no admite cartas de costo ${match[1]} o más`;

  match = /^leader_max_event_cost=(\d+)$/.exec(value);
  if (match) return `Tu líder no admite eventos de costo ${match[1]} o más`;

  match = /^leader_only_type=(.+)$/.exec(value);
  if (match) return `Tu líder solo admite cartas de tipo "${match[1]}"`;

  match = /^banned_pair=(.+)$/.exec(value);
  if (match) return `No puede estar en el mismo mazo que ${match[1]} (par prohibido)`;

  match = /^range=\[([\d.]+),([\d.]+)\]$/.exec(value);
  if (match) return `Debe estar entre ${match[1]} y ${match[2]}`;

  match = /^oneof=\[([^\]]*)\]/.exec(value);
  if (match) return `Debe ser uno de: ${match[1].split(/[\s,]+/).filter(Boolean).join(', ')}`;

  match = /^min=(\d+),max=(\d+)$/.exec(value);
  if (match) return `Debe tener entre ${match[1]} y ${match[2]} caracteres`;

  match = /^(min|max)=(\d+)$/.exec(value);
  if (match) return match[1] === 'min' ? `Mínimo ${match[2]} caracteres` : `Máximo ${match[2]} caracteres`;

  if (value.startsWith('required_for_')) return 'Obligatorio en este formato';

  switch (value) {
    case 'extra_deck_monster_in_main':
      return 'Es un monstruo del Extra Deck: no va en el Main Deck';
    case 'not_an_extra_deck_card':
      return 'En el Extra Deck solo van monstruos Fusión, Sincronía, Xyz y Link';
    case 'forbidden':
      return 'Prohibida (Forbidden) en este formato';
    case 'not_allowed_in_format':
      return 'Este formato no usa líder';
    case 'not_allowed_in_game':
      return 'Este juego no tiene segundo líder';
    case 'not_a_leader':
      return 'El líder tiene que ser una carta de tipo Leader';
    case 'leader_not_allowed_in_deck':
      return 'Un Leader va solo en el slot de líder, no en el mazo';
    case 'color_not_in_leader':
      return 'Su color no está en el líder';
    case 'banned':
      return 'Está prohibida en torneos oficiales';
    case 'not_legal_in_format':
      return 'No es legal en este formato';
    case 'banned_in_format':
      return 'Está prohibida en este formato';
    case 'v_union_mixed_groups':
      return 'Las piezas V-UNION tienen que ser de un mismo grupo de 4';
    case 'max_one_ace_spec':
      return 'Solo puede haber 1 carta ACE SPEC en el mazo';
    case 'max_one_radiant':
      return 'Solo puede haber 1 Pokémon Radiante en el mazo';
    case 'requires_basic_pokemon':
      return 'El mazo necesita al menos un Pokémon Básico';
    case 'gt=0':
      return 'Debe ser mayor que 0';
    case 'not_commander_eligible':
      return 'Esta carta no puede ser comandante en este formato';
    case 'invalid_pair':
      return 'Estas dos cartas no pueden ser comandantes juntas';
    case 'outside_color_identity':
      return 'Está fuera de la identidad de color del comandante';
    case 'is_commander':
      return 'Ya es tu comandante: no puede estar también en el mazo';
    case 'brawl_one_basic_type':
      return 'Con un comandante incoloro, Brawl admite básicas de un solo tipo';
    case 'required':
      return 'Es obligatorio';
    case 'min':
      return 'Es demasiado corto';
    case 'max':
      return 'Es demasiado largo';
    case 'email':
      return 'Ingresá un email válido';
    case 'url':
      return 'Debe ser una URL válida';
    case 'uuid':
      return 'Identificador inválido';
    case 'lowercase_slug_1_50':
      return 'Solo minúsculas, números y guiones (máx. 50)';
    case 'unknown':
      return 'No existe';
    case 'unsupported':
      return 'No está soportado';
    case 'unsupported_for_game':
      return 'Ese formato no existe para el juego elegido';
    default:
      return value;
  }
}
