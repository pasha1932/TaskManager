'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { FullScreenSpinner } from '@/components/ui/full-screen-spinner';
import { useAuth } from '@/lib/auth/auth-provider';

export function RedirectIfAuthenticated({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();
  const next = useSearchParams().get('next');

  useEffect(() => {
    if (state.status === 'authenticated') router.replace(safeNext(next));
  }, [state.status, router, next]);

  if (state.status === 'authenticated') return <FullScreenSpinner />;
  return <>{children}</>;
}

export function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/workspaces';
}
