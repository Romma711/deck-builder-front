import { useId, useState } from 'react';
import { describeSize, sizeRequirement } from '../../lib/deck/rules';
import type { Game } from '../../types/api';
import { Button } from '../ui/Button';

/** Lo particular de armar un mazo en cada juego (claves = códigos del backend). */
const GAME_NOTES: Record<string, string> = {
  mtg: 'Commander y Brawl con comandante e identidad de color; Standard, Modern y otros formatos de 60.',
  pokemon: '60 cartas, legalidad Standard o Expanded y una sola ACE SPEC.',
  onepiece: 'Un Líder y 50 cartas de sus colores.',
  yugioh: 'Main Deck de 40 a 60, más Extra Deck y Side Deck.',
};

export interface GameChoice {
  game: string;
  format: string;
}

interface Props {
  games: Game[];
  /** Selección inicial (p. ej. al volver del editor) */
  initial?: GameChoice;
  onStart: (choice: GameChoice) => void;
  cancelHref: string;
}

/**
 * Primer paso de un mazo nuevo: elegir el juego y el formato. El editor
 * después queda fijo en ese juego (sus cartas son de ese catálogo).
 *
 * Son radios nativos con apariencia de tarjeta: se recorren con las flechas
 * y el lector de pantalla anuncia "1 de 4", sin ARIA a mano.
 */
export function GamePicker({ games, initial, onStart, cancelHref }: Props) {
  const id = useId();
  const [game, setGame] = useState(initial?.game ?? '');
  const [format, setFormat] = useState(initial?.format ?? '');
  const selectedGame = games.find((g) => g.code === game);
  const formats = selectedGame?.formats ?? [];

  function chooseGame(code: string) {
    setGame(code);
    // Cada juego tiene sus formatos: se preselecciona Standard si existe (el
    // más jugado) y si no, el primero.
    const options = games.find((g) => g.code === code)?.formats ?? [];
    setFormat((options.find((f) => f.code === 'standard') ?? options[0])?.code ?? '');
  }

  const cardClass =
    'flex cursor-pointer flex-col gap-1 rounded-xl border p-4 transition-colors has-[:checked]:border-indigo-500 has-[:checked]:bg-indigo-950/40 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-indigo-500 border-slate-800 bg-slate-900 hover:border-slate-600';

  return (
    <form
      className="flex flex-col gap-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (game && format) onStart({ game, format });
      }}
    >
      <h1 className="text-2xl font-bold text-white">Nuevo mazo</h1>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 text-base font-semibold text-slate-100">¿De qué juego es el mazo?</legend>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {games.map((g) => (
            <label key={g.code} className={cardClass}>
              <span className="flex items-center gap-2">
                <input
                  type="radio"
                  name={`${id}-game`}
                  value={g.code}
                  checked={game === g.code}
                  onChange={() => chooseGame(g.code)}
                  aria-labelledby={`${id}-${g.code}-name`}
                  aria-describedby={GAME_NOTES[g.code] ? `${id}-${g.code}-note` : undefined}
                  className="size-4 accent-indigo-500 focus-visible:outline-none"
                />
                <span id={`${id}-${g.code}-name`} className="font-medium text-slate-100">
                  {g.name}
                </span>
              </span>
              {GAME_NOTES[g.code] && (
                <span id={`${id}-${g.code}-note`} className="pl-6 text-sm text-slate-400">
                  {GAME_NOTES[g.code]}
                </span>
              )}
            </label>
          ))}
        </div>
      </fieldset>

      {selectedGame && formats.length > 0 && (
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-3 text-base font-semibold text-slate-100">Formato de {selectedGame.name}</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {formats.map((f) => {
              const size = describeSize(sizeRequirement(f));
              return (
                <label key={f.code} className={cardClass}>
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name={`${id}-format`}
                      value={f.code}
                      checked={format === f.code}
                      onChange={() => setFormat(f.code)}
                      aria-labelledby={`${id}-f-${f.code}-name`}
                      aria-describedby={`${id}-f-${f.code}-note`}
                      className="size-4 accent-indigo-500 focus-visible:outline-none"
                    />
                    <span id={`${id}-f-${f.code}-name`} className="font-medium text-slate-100">
                      {f.name}
                    </span>
                  </span>
                  <span id={`${id}-f-${f.code}-note`} className="pl-6 text-xs text-slate-400">
                    {[size, f.requires_leader ? (selectedGame.code === 'mtg' ? 'con comandante' : 'con líder') : undefined]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!game || !format}>
          Empezar a armar
        </Button>
        <a href={cancelHref} className="rounded-lg px-4 py-2 text-sm text-slate-300 hover:bg-slate-800">
          Cancelar
        </a>
        {!game && <p className="text-sm text-slate-400">Elegí un juego para ver sus formatos.</p>}
      </div>
    </form>
  );
}
