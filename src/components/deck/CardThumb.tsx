import { useState } from 'react';

/** Atributos que describen el tipo según el GameSpec de cada juego, en orden de preferencia. */
const TYPE_ATTRIBUTES = ['type_line', 'type', 'card_type', 'kind'];

/** Línea de tipo de la carta (MTG `type`, One Piece/Yu-Gi-Oh! `card_type`, Pokémon `kind`). */
export function cardTypeLine(card: { attributes?: Record<string, unknown> }): string | undefined {
  for (const key of TYPE_ATTRIBUTES) {
    const value = card.attributes?.[key];
    if (typeof value === 'string' && value) return value;
  }
  return undefined;
}

interface Props {
  /** Card del backend, CardInput del borrador o impresión de una búsqueda */
  card: { name: string; image?: string; attributes?: Record<string, unknown> };
  size?: 'sm' | 'lg';
  /**
   * Permite dar vuelta las cartas de dos caras. Desactivarlo cuando la
   * miniatura está dentro de otro control (p. ej. un enlace).
   */
  flippable?: boolean;
}

const SIZES = {
  sm: 'h-10 w-7 rounded',
  lg: 'h-56 w-40 rounded-xl',
};

interface Face {
  name: string;
  image: string;
}

/** Caras con imagen propia (dos caras, modales, reversibles), si las hay. */
function facesOf(card: Props['card']): Face[] {
  const faces = card.attributes?.faces;
  if (!Array.isArray(faces)) return [];
  return faces.flatMap((face) => {
    const { name, image } = (face ?? {}) as Partial<Face>;
    return typeof name === 'string' && typeof image === 'string' && image ? [{ name, image }] : [];
  });
}

/** Miniatura de carta con placeholder cuando no hay imagen; las de dos caras se pueden dar vuelta. */
export function CardThumb({ card, size = 'sm', flippable = true }: Props) {
  const [side, setSide] = useState(0);
  const faces = facesOf(card);
  const canFlip = flippable && faces.length > 1;

  if (!card.image) {
    return (
      <div
        aria-hidden="true"
        className={`${SIZES[size]} flex shrink-0 items-center justify-center bg-slate-800 text-[10px] text-slate-400`}
      >
        🃏
      </div>
    );
  }

  const shown = canFlip ? faces[side] : { name: card.name, image: card.image };
  const img = (
    <img
      src={shown.image}
      alt={size === 'lg' ? shown.name : ''}
      loading="lazy"
      decoding="async"
      className={`${SIZES[size]} shrink-0 bg-slate-800 object-contain`}
    />
  );
  if (!canFlip) return img;

  const next = faces[(side + 1) % faces.length];
  return (
    <button
      type="button"
      onClick={() => setSide((current) => (current + 1) % faces.length)}
      aria-label={`Dar vuelta ${card.name}: ver ${next.name}`}
      title={`Ver ${next.name}`}
      className="relative shrink-0 rounded focus-visible:outline-2 focus-visible:outline-indigo-500"
    >
      {img}
      <span
        aria-hidden="true"
        className="absolute -right-1 -bottom-1 rounded-full bg-indigo-600 px-1 text-[10px] leading-4 text-white shadow"
      >
        ↻
      </span>
    </button>
  );
}
