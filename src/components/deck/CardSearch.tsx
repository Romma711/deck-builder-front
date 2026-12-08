import { useEffect, useId, useState } from 'react';
import { catalogApi } from '../../lib/api';
import { cardToInput } from '../../lib/api/decks';
import { describeError, type ErrorDescription } from '../../lib/forms/errors';
import type { Card, CardGroup, CardInput, CatalogPrint } from '../../types/api';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { CardThumb, cardTypeLine } from './CardThumb';

const MIN_QUERY = 2;
const DEBOUNCE_MS = 300;

/** Rarezas conocidas (Magic); las de otros juegos se muestran tal cual. */
const RARITY_LABELS: Record<string, string> = {
  common: 'Común',
  uncommon: 'Infrecuente',
  rare: 'Rara',
  mythic: 'Mítica',
  special: 'Especial',
  bonus: 'Bonus',
};

type Action = 'add' | 'side' | 'leader' | 'partner';

interface Props {
  game: string;
  /** Si la impresión puede ir en el slot de líder (muestra la acción) */
  canLead: (card: CatalogPrint) => boolean;
  /** Si la impresión puede ir en el slot de partner (muestra la acción) */
  canPartner: (card: CatalogPrint) => boolean;
  /** Si la impresión puede ir en el mazo (por defecto, todas) */
  canAdd?: (card: CatalogPrint) => boolean;
  /** Nombre de la acción de líder: "Líder" o "Commander" */
  leaderLabel?: string;
  /** Aviso por carta (p. ej. fuera de la identidad de color del comandante) */
  warningFor?: (card: CatalogPrint) => string | undefined;
  onAdd: (card: CardInput) => void;
  /** Agrega al Side Deck (solo juegos con side; muestra la acción "+ Side") */
  onAddToSide?: (card: CardInput) => void;
  onSetLeader: (card: CardInput) => void;
  onSetPartner: (card: CardInput) => void;
}

type SearchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; query: string; groups: CardGroup[]; external: boolean; externalError: boolean }
  | { status: 'error'; error: ErrorDescription };

/** Identidad estable de una impresión: id del catálogo o, si no está, el del proveedor. */
function printKey(print: CatalogPrint): string {
  return print.id ?? `ext:${print.external_id}`;
}

function attr(print: CatalogPrint, key: string): string | undefined {
  const value = print.attributes?.[key];
  return typeof value === 'string' && value ? value : undefined;
}

/** "Secret Lair Countdown · SLC-114 · Rara · 2026" (y la variante: "Parallel") */
function printLabel(print: CatalogPrint): string {
  const rarity = attr(print, 'rarity');
  return [
    attr(print, 'set_name'),
    print.serial_set,
    print.variant,
    rarity ? (RARITY_LABELS[rarity] ?? rarity) : undefined,
    attr(print, 'released_at')?.slice(0, 4),
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Buscador de cartas del editor (`GET /cards/lookup`): resultados agrupados
 * por carta, cada una con todas sus impresiones para elegir la exacta.
 *
 * Si el catálogo propio no tiene la carta, el backend consulta al proveedor
 * del juego; esas impresiones se importan al catálogo al agregarlas.
 */
export function CardSearch({
  game,
  canLead,
  canPartner,
  canAdd = () => true,
  leaderLabel = 'Líder',
  warningFor,
  onAdd,
  onAddToSide,
  onSetLeader,
  onSetPartner,
}: Props) {
  const inputId = useId();
  const resultsId = useId();
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState<SearchState>({ status: 'idle' });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<ErrorDescription | null>(null);
  const trimmed = query.trim();

  // Búsqueda con debounce; cada búsqueda nueva cancela la anterior.
  useEffect(() => {
    setExpanded(null);
    setActionError(null);
    if (trimmed.length < MIN_QUERY || !game) {
      setSearch({ status: 'idle' });
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearch({ status: 'loading' });
      catalogApi
        .lookupCards(game, trimmed, controller.signal)
        .then(({ data, meta }) =>
          setSearch({
            status: 'ready',
            query: trimmed,
            groups: data,
            external: meta.source === 'external',
            externalError: meta.external_error,
          }),
        )
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          setSearch({ status: 'error', error: describeError(error) });
        });
    }, DEBOUNCE_MS);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [game, trimmed]);

  /** Aplica la acción; si la impresión no está en el catálogo, la importa antes. */
  async function apply(action: Action, print: CatalogPrint) {
    setActionError(null);
    let card: Card;
    if (print.id) {
      card = print as Card;
    } else {
      setBusy(printKey(print));
      try {
        card = await catalogApi.importCard(game, print.external_id ?? '');
      } catch (error) {
        setActionError(describeError(error, { NOT_FOUND: 'Esa impresión ya no está disponible en el proveedor' }));
        return;
      } finally {
        setBusy(null);
      }
    }
    const input = cardToInput(card);
    if (action === 'leader') onSetLeader(input);
    else if (action === 'partner') onSetPartner(input);
    else if (action === 'side') onAddToSide?.(input);
    else onAdd(input);
  }

  const groups = search.status === 'ready' ? search.groups : [];
  // Enter solo actúa sobre resultados de la consulta ACTUAL (no de una búsqueda vieja aún en pantalla).
  const enterTarget =
    search.status === 'ready' && search.query === trimmed
      ? groups.flatMap((group) => group.prints).find((print) => canAdd(print))
      : undefined;

  function renderActions(print: CatalogPrint, name: string) {
    const loading = busy === printKey(print);
    // Identifica la impresión exacta para lectores de pantalla (número y arte).
    const which = `${name} (${print.serial_set}${print.variant ? `, ${print.variant}` : ''})`;
    return (
      <div className="flex shrink-0 gap-1">
        {canLead(print) && (
          <Button
            variant="ghost"
            className="px-2 py-1"
            disabled={busy !== null}
            aria-label={`Elegir ${which} como ${leaderLabel.toLowerCase()}`}
            onClick={() => void apply('leader', print)}
          >
            {leaderLabel}
          </Button>
        )}
        {canPartner(print) && (
          <Button
            variant="ghost"
            className="px-2 py-1"
            disabled={busy !== null}
            aria-label={`Elegir ${which} como partner`}
            onClick={() => void apply('partner', print)}
          >
            Partner
          </Button>
        )}
        {onAddToSide && (
          <Button
            variant="ghost"
            className="px-2 py-1"
            disabled={busy !== null}
            aria-label={`Agregar ${which} al Side Deck`}
            onClick={() => void apply('side', print)}
          >
            + Side
          </Button>
        )}
        {canAdd(print) && (
          <Button
            variant="secondary"
            className="px-2 py-1"
            loading={loading}
            disabled={busy !== null && !loading}
            aria-label={`Agregar ${which} al mazo`}
            onClick={() => void apply('add', print)}
          >
            + Agregar
          </Button>
        )}
      </div>
    );
  }

  return (
    <section aria-labelledby={`${inputId}-title`} className="flex flex-col gap-3">
      <h2 id={`${inputId}-title`} className="text-base font-semibold text-slate-100">
        Buscar cartas
      </h2>
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="sr-only">
          Nombre de la carta
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          autoComplete="off"
          placeholder="Nombre de la carta… (Enter agrega la primera)"
          aria-controls={resultsId}
          aria-describedby={`${inputId}-hint`}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && enterTarget && busy === null) {
              event.preventDefault();
              void apply('add', enterTarget);
            }
          }}
          className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 placeholder-slate-400 focus-visible:outline-2 focus-visible:outline-indigo-500"
        />
        <p id={`${inputId}-hint`} className="text-xs text-slate-400">
          Escribí al menos {MIN_QUERY} letras. Abrí «impresiones» para elegir la edición exacta.
        </p>
      </div>

      <div id={resultsId} aria-live="polite" className="flex flex-col gap-2">
        {search.status === 'loading' && (
          <p className="text-sm text-slate-400" role="status">
            Buscando…
          </p>
        )}

        {search.status === 'error' && <Alert title={search.error.title} message={search.error.message} />}
        {actionError && <Alert title={actionError.title} message={actionError.message} />}

        {search.status === 'ready' && search.external && groups.length > 0 && (
          <p className="text-xs text-amber-300">
            Estas cartas todavía no están en el catálogo: se importan al agregarlas.
          </p>
        )}

        {search.status === 'ready' && groups.length > 0 && (
          <ul className="flex max-h-[32rem] flex-col divide-y divide-slate-800 overflow-y-auto rounded-xl border border-slate-800 bg-slate-900">
            {groups.map((group) => {
              const latest = group.prints[0];
              const warning = warningFor?.(latest);
              const isOpen = expanded === group.name;
              const listId = `${resultsId}-${group.name}`;
              return (
                <li key={group.name} className="flex flex-col">
                  <div className="flex items-center gap-3 p-2">
                    <CardThumb card={latest} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">{group.name}</p>
                      <p className="truncate text-xs text-slate-400">{cardTypeLine(latest)}</p>
                      {warning && <p className="text-xs text-amber-300">{warning}</p>}
                      {group.prints.length > 1 ? (
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-controls={listId}
                          onClick={() => setExpanded(isOpen ? null : group.name)}
                          className="inline-flex min-h-6 items-center text-xs text-indigo-300 hover:underline focus-visible:outline-2 focus-visible:outline-indigo-500"
                        >
                          {isOpen ? 'Ocultar' : 'Ver'} {group.prints.length} impresiones
                        </button>
                      ) : (
                        <p className="truncate text-xs text-slate-400">{printLabel(latest)}</p>
                      )}
                    </div>
                    {renderActions(latest, group.name)}
                  </div>

                  {isOpen && (
                    <ul
                      id={listId}
                      aria-label={`Impresiones de ${group.name}`}
                      className="flex max-h-80 flex-col divide-y divide-slate-800/60 overflow-y-auto border-t border-slate-800 bg-slate-950/60"
                    >
                      {group.prints.map((print) => (
                        <li key={printKey(print)} className="flex items-center gap-3 py-1.5 pr-2 pl-6">
                          <CardThumb card={print} />
                          <p className="min-w-0 flex-1 truncate text-xs text-slate-300">{printLabel(print)}</p>
                          {renderActions(print, group.name)}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {search.status === 'ready' && groups.length === 0 && (
          <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-300">
            {search.externalError
              ? `No hay cartas con «${trimmed}» en el catálogo y no se pudo consultar al proveedor externo. Probá de nuevo en un rato.`
              : `No encontramos cartas con «${trimmed}».`}
          </p>
        )}
      </div>
    </section>
  );
}
