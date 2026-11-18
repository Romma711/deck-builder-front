import { useCallback, useEffect, useId, useState } from 'react';
import { orgsApi } from '../../lib/api';
import { describeError, type ErrorDescription } from '../../lib/forms/errors';
import { assignableRoles, ROLE_LABELS } from '../../lib/org/roles';
import type { Invitation, Organization, Role } from '../../types/api';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { LocalDate } from '../ui/LocalDate';
import { Select } from '../ui/Select';
import { RoleBadge } from './RoleBadge';

const INVITE_ERRORS = { FORBIDDEN: 'Tu rol no permite invitar con ese rol' };

/** URL pública de una invitación (el token solo se conoce al crearla). */
function inviteUrl(token: string): string {
  return `${window.location.origin}/invite/${token}`;
}

/**
 * Invitaciones por link (admin+): crear, copiar el link (se muestra UNA vez:
 * el backend solo guarda su hash), ver las activas y revocarlas.
 */
export function InvitationsSection({ org }: { org: Organization }) {
  const linkId = useId();
  const roles = assignableRoles(org.role);
  const [role, setRole] = useState<Role>('member');
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [created, setCreated] = useState<{ url: string; role: Role } | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ErrorDescription | null>(null);

  const load = useCallback(async () => {
    try {
      const { data } = await orgsApi.listInvitations(org.id);
      setInvitations(data);
    } catch (err) {
      setError(describeError(err));
    }
  }, [org.id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    setBusy('create');
    setError(null);
    setCopied(false);
    try {
      const invitation = await orgsApi.createInvitation(org.id, role);
      if (invitation.token) setCreated({ url: inviteUrl(invitation.token), role: invitation.role });
      await load();
    } catch (err) {
      setError(describeError(err, INVITE_ERRORS));
    } finally {
      setBusy(null);
    }
  }

  async function revoke(id: string) {
    setBusy(id);
    setError(null);
    try {
      await orgsApi.revokeInvitation(org.id, id);
      await load();
    } catch (err) {
      setError(describeError(err, { NOT_FOUND: 'La invitación ya no estaba activa' }));
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Sin permiso de portapapeles: el link queda seleccionable en el campo.
      document.getElementById(linkId)?.focus();
    }
  }

  return (
    <section aria-labelledby="org-invites-title" className="flex flex-col gap-3">
      <div>
        <h2 id="org-invites-title" className="text-base font-semibold text-slate-100">
          Invitaciones
        </h2>
        <p className="text-sm text-slate-400">
          Generá un link para que alguien se sume. Sirve una sola vez y vence a los 7 días.
        </p>
      </div>
      {error && <Alert title={error.title} message={error.message} />}

      <div className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[12rem_auto] sm:items-end sm:justify-start">
          <Select
            label="Rol de quien se suma"
            value={role}
            disabled={roles.length <= 1}
            options={roles.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
            onChange={(event) => setRole(event.target.value as Role)}
          />
          <Button loading={busy === 'create'} onClick={() => void create()}>
            Generar link
          </Button>
        </div>

        {created && (
          <div className="flex flex-col gap-2 rounded-lg border border-emerald-800 bg-emerald-950/40 p-3">
            <label htmlFor={linkId} className="text-sm font-medium text-emerald-200">
              Link para sumarse como {ROLE_LABELS[created.role]}. Copialo ahora: no se vuelve a mostrar.
            </label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id={linkId}
                readOnly
                value={created.url}
                onFocus={(event) => event.target.select()}
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500"
              />
              <Button variant="secondary" onClick={() => void copy(created.url)}>
                {copied ? '¡Copiado!' : 'Copiar link'}
              </Button>
            </div>
          </div>
        )}
      </div>

      {invitations === null && !error && (
        <p className="text-sm text-slate-400" role="status">
          Cargando invitaciones…
        </p>
      )}
      {invitations && invitations.length > 0 && (
        <ul className="flex flex-col divide-y divide-slate-800 rounded-xl border border-slate-800 bg-slate-900">
          {invitations.map((invitation) => (
            <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <div className="flex flex-wrap items-center gap-2 text-sm text-slate-300">
                <RoleBadge role={invitation.role} />
                <span className="text-xs text-slate-400">
                  {invitation.inviter_username ? `de ${invitation.inviter_username} · ` : ''}vence el{' '}
                  <LocalDate value={invitation.expires_at} />
                </span>
              </div>
              <Button
                variant="ghost"
                className="px-2 py-1"
                loading={busy === invitation.id}
                aria-label="Revocar invitación"
                onClick={() => void revoke(invitation.id)}
              >
                Revocar
              </Button>
            </li>
          ))}
        </ul>
      )}
      {invitations?.length === 0 && <p className="text-sm text-slate-400">No hay invitaciones activas.</p>}
    </section>
  );
}
