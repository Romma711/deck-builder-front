import { useEffect, useState } from 'react';
import { ApiError, orgsApi } from '../../lib/api';
import { describeError, type ErrorDescription } from '../../lib/forms/errors';
import { getMyOrgs, invalidateMyOrgs } from '../../lib/org/myOrgs';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/org/roles';
import { useSession } from '../../lib/session/useSession';
import type { InvitationPreview } from '../../types/api';
import { Alert } from '../ui/Alert';
import { Button } from '../ui/Button';
import { LocalDate } from '../ui/LocalDate';

const INVALID = {
  title: 'Esta invitación no es válida',
  message: 'Puede que ya se haya usado, la hayan revocado o haya vencido. Pedí un link nuevo.',
};

type State =
  | { status: 'loading' }
  | { status: 'ready'; invitation: InvitationPreview }
  | { status: 'error'; error: ErrorDescription };

/**
 * Página de una invitación (`/invite/[token]`): muestra a qué org invita y,
 * con sesión, permite aceptarla. Sin sesión ofrece entrar o registrarse y
 * volver acá (`?next=`).
 */
export function InviteAccept({ token }: { token: string }) {
  const { isAuthenticated } = useSession();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<ErrorDescription | null>(null);
  const [alreadyMember, setAlreadyMember] = useState(false);

  useEffect(() => {
    orgsApi
      .previewInvitation(token)
      .then((invitation) => setState({ status: 'ready', invitation }))
      .catch((error: unknown) =>
        setState({
          status: 'error',
          error: error instanceof ApiError && error.code === 'NOT_FOUND' ? INVALID : describeError(error),
        }),
      );
  }, [token]);

  // Con sesión, si ya es miembro se avisa de entrada en vez de ofrecer
  // "Aceptar" (el back igual lo rechaza con 409; esto ahorra el intento).
  const invitedOrgId = state.status === 'ready' ? state.invitation.org_id : undefined;
  useEffect(() => {
    if (!isAuthenticated || !invitedOrgId) return;
    let cancelled = false;
    getMyOrgs()
      .then((orgs) => {
        if (!cancelled && orgs.some((org) => org.id === invitedOrgId)) setAlreadyMember(true);
      })
      .catch(() => undefined); // sin la lista se sigue ofreciendo aceptar
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, invitedOrgId]);

  async function accept() {
    setAccepting(true);
    setAcceptError(null);
    try {
      const org = await orgsApi.acceptInvitation(token);
      invalidateMyOrgs();
      window.location.assign(`/orgs/${org.id}`);
    } catch (error) {
      setAccepting(false);
      if (error instanceof ApiError && error.code === 'CONFLICT') {
        setAlreadyMember(true);
        return;
      }
      setAcceptError(error instanceof ApiError && error.code === 'NOT_FOUND' ? INVALID : describeError(error));
    }
  }

  if (state.status === 'loading') {
    return (
      <p className="text-sm text-slate-400" role="status">
        Cargando invitación…
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <div className="flex flex-col items-start gap-3">
        <Alert title={state.error.title} message={state.error.message} />
        <a href="/" className="text-sm text-indigo-300 hover:underline">
          Ir al inicio
        </a>
      </div>
    );
  }

  const { invitation } = state;
  const next = encodeURIComponent(`/invite/${token}`);

  return (
    <div className="flex flex-col gap-6 rounded-xl border border-slate-800 bg-slate-900 p-6">
      <div className="flex flex-col gap-2">
        <p className="text-sm text-slate-400">
          {invitation.inviter_username ? `${invitation.inviter_username} te invita a` : 'Te invitaron a'}
        </p>
        <h1 className="text-2xl font-bold text-white">{invitation.org_name}</h1>
        {!alreadyMember && (
          <>
            <p className="text-sm text-slate-300">
              Vas a sumarte como <strong>{ROLE_LABELS[invitation.role]}</strong>:{' '}
              {ROLE_DESCRIPTIONS[invitation.role].toLowerCase()}.
            </p>
            <p className="text-xs text-slate-400">
              La invitación vence el <LocalDate value={invitation.expires_at} />.
            </p>
          </>
        )}
      </div>

      {acceptError && <Alert title={acceptError.title} message={acceptError.message} />}

      {alreadyMember ? (
        <div className="flex flex-col items-start gap-3">
          <Alert title={`Ya sos parte de ${invitation.org_name}`} variant="success" />
          <a
            href={`/orgs/${invitation.org_id}`}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
          >
            Ir a la organización
          </a>
        </div>
      ) : isAuthenticated ? (
        <div>
          <Button loading={accepting} onClick={() => void accept()}>
            Aceptar invitación
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-slate-300">Para aceptarla necesitás una cuenta.</p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`/login?next=${next}`}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500"
            >
              Iniciar sesión
            </a>
            <a
              href={`/register?next=${next}`}
              className="rounded-lg bg-slate-800 px-4 py-2 text-sm font-medium text-slate-100 hover:bg-slate-700"
            >
              Crear cuenta
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
