'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { FullScreenSpinner } from '@/components/ui/full-screen-spinner';
import { useAuth } from '@/lib/auth/auth-provider';

/** Shows children only to a logged-in user; a guest is sent to /login and comes back here after it. */
export function RequireAuth({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (state.status === 'guest') {
      // replace, not push: "Back" after login must not return to a page that bounces to login again
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [state.status, router, pathname]);

  // While loading, and during the redirect of a guest, never show the app "for a moment".
  if (state.status !== 'authenticated') return <FullScreenSpinner />;
  return <>{children}</>;
}
