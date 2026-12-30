'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormError } from '@/components/ui/form-error';
import { api } from '@/lib/api/client';
import { isApiError } from '@/lib/api/error';
import { messageFor } from '@/lib/api/error-messages';
import { useAuth } from '@/lib/auth/auth-provider';

const link = 'text-blue-600 underline';

export function AcceptInvite({ token }: { token: string }) {
  const { state } = useAuth();
  const router = useRouter();
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);

  if (state.status === 'loading') return <p className="text-gray-500">Loading…</p>;

  if (state.status === 'guest') {
    const next = encodeURIComponent(`/invite/${token}`);
    return (
      <p>
        <Link href={`/login?next=${next}`} className={link}>Log in to accept</Link>
        {' or '}
        <Link href={`/register?next=${next}`} className={link}>sign up</Link>
      </p>
    );
  }

  async function accept() {
    setAccepting(true);
    setErrorCode(null);
    try {
      await api(`/invitations/${encodeURIComponent(token)}/accept`, { method: 'POST' });
      router.replace('/workspaces');
    } catch (e) {
      setErrorCode(isApiError(e) ? e.code : 'NETWORK_ERROR');
      setAccepting(false);
    }
  }

  return (
    <div>
      <p className="mb-4">
        Join as <strong>{state.user.email}</strong>?
      </p>
      <FormError message={errorCode ? messageFor(errorCode) : undefined} />
      {errorCode === 'ALREADY_MEMBER' ? (
        <Link href="/workspaces" className={link}>Open workspaces</Link>
      ) : (
        <Button onClick={() => accept()} loading={accepting}>Accept</Button>
      )}
    </div>
  );
}
